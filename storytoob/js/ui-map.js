/* 근처 매장 지도 — 현재 지도 경계(bounds) 전수 집계 + Hex Map(육각형 그리드)
 *
 * 집계 원칙
 *  - 현재 지도 경계 안 + 현재 필터 일치 + 유효 좌표 보유 매장만 집계한다.
 *  - 매장 ID당 정확히 1회 센다(같은 좌표·같은 건물에 다른 ID가 있으면 각각 센다).
 *  - 경계 안 전체를 화면 픽셀 기준 정육각형(한 변 반지름 HEX_R) 그리드에 한 번씩 배정한다.
 *      1곳뿐인 칸 → 개별 매장 핀(팝업 카드)
 *      2곳 이상인 칸 → 밀집도 색 + 안쪽 숫자가 적힌 육각형 타일(누르면 그 칸의 매장 목록)
 *  - 화면에 그리는 육각형 숫자의 합 + 단독 핀 수 === 현재 범위 전체 건수 (항상 100% 일치).
 *    → 마커를 잘라내지 않고, 경계 안 매장을 육각형 한 칸에 정확히 한 번씩 배정하기 때문에 구조적으로 일치한다.
 *  - 비동기 렌더는 renderSeq 로 최신 요청만 반영한다.
 */
import { state, subscribe, toggleVisited, setArea } from './store.js';
import {
  $, escapeHtml, fmt, toast, copyText, naverUrl, kakaoUrl, googleUrl, roadviewUrl,
} from './util.js';
import { VERIFY_SHORT, VERIFY_LABEL, COORD_LABEL } from './dataset.js';

const DEFAULT_CENTER = [35.1796, 129.0756]; // 부산 시청
const SQ3 = Math.sqrt(3);
const HEX_R_WIDE = 40;      // 육각형 외접원 반지름(px) — 데스크톱
const HEX_R_NARROW = 30;    // 육각형 외접원 반지름(px) — 좁은 화면(아이폰)
const DISSOLVE_ZOOM = 17;   // 이 줌 이상에서 한산한 칸은 개별 매장 핀으로 풀린다
const DISSOLVE_MAX = 8;     // 풀리는 칸의 최대 매장 수
const MEMBER_PREVIEW = 50;
const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

const V_COLOR = {
  match: '#15803d',
  review: '#d97706',
  closed: '#dc2626',
  nomatch: '#64748b',
  none: '#c3ced9',
};

/* 육각형 밀집도 색 단계(적을수록 옅은 하늘색 → 많을수록 짙은 남색) */
const HEX_SCALE = [
  { min: 1000, fill: '#0a2444', ink: '#ffffff' },
  { min: 500, fill: '#0f3b6b', ink: '#ffffff' },
  { min: 250, fill: '#155490', ink: '#ffffff' },
  { min: 100, fill: '#1e6fae', ink: '#ffffff' },
  { min: 50, fill: '#3392d2', ink: '#ffffff' },
  { min: 25, fill: '#66b6e6', ink: '#082a43' },
  { min: 10, fill: '#99d3f0', ink: '#0b2f49' },
  { min: 5, fill: '#c6e6f8', ink: '#0d3450' },
  { min: 2, fill: '#e6f4fc', ink: '#0f3a58' },
];

function hexTone(n) {
  for (let i = 0; i < HEX_SCALE.length; i++) {
    if (n >= HEX_SCALE[i].min) return HEX_SCALE[i];
  }
  return HEX_SCALE[HEX_SCALE.length - 1];
}

function hexRadius() {
  const w = window.innerWidth || document.documentElement.clientWidth || 1024;
  return w < 560 ? HEX_R_NARROW : HEX_R_WIDE;
}

function hexFontSize(n, R) {
  const digits = fmt(n).length;
  const base = R * 0.36;
  if (digits <= 3) return base;
  if (digits <= 4) return base * 0.9;
  if (digits <= 5) return base * 0.78;
  return base * 0.66;
}

/* 한산한 칸은 옅게 그려 배경 지도가 비친다(밀집 칸은 진하게) */
function hexFillOpacity(n) {
  if (n >= 100) return 0.92;
  if (n >= 25) return 0.87;
  if (n >= 10) return 0.8;
  if (n >= 5) return 0.72;
  return 0.62;
}

/** 충분히 확대했을 때 한산한 칸은 개별 핀으로 푼다 */
function shouldDissolve(n, zoom) {
  return zoom >= DISSOLVE_ZOOM && n > 1 && n <= DISSOLVE_MAX;
}

let map = null;
let layer = null;
let markerClusterOf = new Map(); // 육각형 키 -> {n, list, lat, lng, bounds, key, ...}
let renderSeq = 0;
let renderTimer = 0;
let tileFails = 0;
let bound = false;
let pendingCenter = null;
let lastStats = null;
let openClusterKey = null;
let openStoreIndex = null;   // 팝업이 열린 매장 — 다시 그려질 때 같은 팝업을 되살린다
let repainting = false;

function status(html) {
  const el = $('#map-status');
  if (el) el.innerHTML = html;
}

/* ---------- 상태 판정 ---------- */
export function verifyPass(ds, i, mode) {
  const n = ds.naverState[i], g = ds.googleState[i];
  switch (mode) {
    case 'naver': return n === 1;
    case 'google': return g === 1;
    case 'both': return n === 1 && g === 1;
    case 'all': return true;
    default: return n === 1 || g === 1;
  }
}

export function verifyKey(ds, i) {
  const n = ds.naverState[i], g = ds.googleState[i];
  if (n === 1 || g === 1) return 'match';
  if (n === 3 || g === 3) return 'closed';
  if (n === 4 || g === 4) return 'review';
  if (n === 2 || g === 2) return 'nomatch';
  return 'none';
}

/* ---------- 아이콘 ---------- */
const iconCache = new Map();
function dotIcon(key, visited) {
  const ck = `${key}|${visited ? 1 : 0}`;
  let ic = iconCache.get(ck);
  if (!ic) {
    ic = L.divIcon({
      className: 'mm-wrap',
      html: `<span class="mm-dot mm-${key}${visited ? ' is-visited' : ''}" style="--dot:${V_COLOR[key] || V_COLOR.none}"></span>`,
      iconSize: [14, 14],
      iconAnchor: [7, 7],
      popupAnchor: [0, -8],
    });
    iconCache.set(ck, ic);
  }
  return ic;
}

function hexLabelIcon(cell, R) {
  const tone = hexTone(cell.n);
  const size = hexFontSize(cell.n, R);
  const shadow = tone.ink === '#ffffff' ? 'text-shadow:0 1px 3px rgba(4,20,38,.55)' : 'text-shadow:0 1px 0 rgba(255,255,255,.35)';
  const w = Math.round(R * 1.7);
  const h = Math.round(R * 1.0);
  return L.divIcon({
    className: 'hex-num-wrap',
    html: `<span class="hex-num" data-cluster-count="${cell.n}" data-hex-key="${cell.key}"`
      + ` style="color:${tone.ink};font-size:${size.toFixed(1)}px;${shadow}"`
      + ` title="이 육각형 ${fmt(cell.n)}곳 · 눌러서 목록 보기">${fmt(cell.n)}</span>`,
    iconSize: [w, h],
    iconAnchor: [w / 2, h / 2],
  });
}

/* ---------- 팝업 ---------- */
function badgeHtml(label, st) {
  const cls = ['none', 'match', 'nomatch', 'closed', 'review'][st] || 'none';
  return `<span class="vbadge v-${cls}">${escapeHtml(label)} ${escapeHtml(VERIFY_SHORT[st] || '미조회')}</span>`;
}

function popupHtml(i) {
  const ds = state.ds;
  const name = ds.nameOf(i);
  const addr = ds.addrOf(i);
  const lat = ds.lat[i], lng = ds.lng[i];
  const visited = ds.isVisited(i);
  const vm = ds.verifyMeta(i) || {};
  const basis = [vm.naverBasis, vm.googleBasis].filter(Boolean).join(' · ');
  return `<div class="pop" data-i="${i}">
    <div class="pop-name">${escapeHtml(name)}</div>
    <div class="pop-addr">${escapeHtml(addr || '주소 정보 없음')}</div>
    <div class="pop-meta">#${escapeHtml(String(ds.ids[i]))} · ${escapeHtml(ds.guOf(i))} ${escapeHtml(ds.dongOf(i))} · ${escapeHtml(ds.catOf(i))}</div>
    <div class="pop-verify">
      ${badgeHtml('네이버', ds.naverOf(i))}
      ${badgeHtml('구글', ds.googleOf(i))}
      <span class="vbadge v-coord">${escapeHtml(COORD_LABEL[ds.coordKindOf(i)] || '원본 좌표')}</span>
    </div>
    ${basis ? `<div class="pop-basis">기준: ${escapeHtml(basis)}</div>` : ''}
    <div class="pop-actions">
      <button class="abtn" data-act="copy-name">이름 복사</button>
      <button class="abtn" data-act="copy-addr">주소 복사</button>
      <a class="abtn" href="${escapeHtml(naverUrl(name, addr, lat, lng))}" target="_blank" rel="noopener">네이버지도</a>
      <a class="abtn" href="${escapeHtml(googleUrl(name, addr, lat, lng))}" target="_blank" rel="noopener">구글맵</a>
      <a class="abtn" href="${escapeHtml(kakaoUrl(name, addr, lat, lng))}" target="_blank" rel="noopener">카카오 길찾기</a>
      <a class="abtn" href="${escapeHtml(roadviewUrl(name, addr, lat, lng))}" target="_blank" rel="noopener">로드뷰</a>
      <button class="abtn abtn-primary" data-act="verify">업체 확인</button>
    </div>
    <label class="pop-check"><input type="checkbox" data-act="visit" ${visited ? 'checked' : ''}> 방문완료</label>
  </div>`;
}

function bindPopup(ev) {
  const pop = ev.popup.getElement();
  if (!pop) return;
  const box = pop.querySelector('.pop');
  if (!box) return;
  const i = Number(box.dataset.i);
  openStoreIndex = i;
  pop.querySelectorAll('[data-act="copy-name"]').forEach((b) => b.addEventListener('click', async () => {
    const ok = await copyText(state.ds.nameOf(i));
    toast(ok ? `매장명을 복사했습니다: ${state.ds.nameOf(i)}` : '복사하지 못했습니다');
  }));
  pop.querySelectorAll('[data-act="copy-addr"]').forEach((b) => b.addEventListener('click', async () => {
    const ok = await copyText(state.ds.addrOf(i));
    toast(ok ? `주소를 복사했습니다: ${state.ds.addrOf(i)}` : '복사하지 못했습니다');
  }));
  const vb = pop.querySelector('[data-act="verify"]');
  if (vb) vb.addEventListener('click', () => document.dispatchEvent(new CustomEvent('storytoob:verify', { detail: { i } })));
  const cb = pop.querySelector('[data-act="visit"]');
  if (cb) {
    cb.addEventListener('change', () => {
      const now = toggleVisited(i);
      toast(now ? '방문완료로 표시했습니다 · 자동 저장됨' : '미방문으로 되돌렸습니다');
      scheduleRender(30);
    });
  }
}

/* ---------- 지도 준비 ---------- */
function ensureMap() {
  if (map) return map;
  const canvas = document.getElementById('map');
  map = L.map(canvas, {
    center: DEFAULT_CENTER,
    zoom: 15,
    zoomControl: false,
    preferCanvas: false,
    attributionControl: true,
    zoomSnap: 0.5,
  });
  const tiles = L.tileLayer(TILE_URL, {
    maxZoom: 19,
    minZoom: 6,
    attribution: '&copy; OpenStreetMap 기여자',
    crossOrigin: true,
  });
  tiles.on('tileerror', () => {
    tileFails++;
    if (tileFails === 3) {
      const hint = $('#map-hint');
      if (hint) {
        hint.hidden = false;
        hint.textContent = '지도 배경(타일)을 불러오지 못했습니다. 매장 위치·육각형 타일·집계는 그대로 사용할 수 있습니다.';
      }
    }
  });
  tiles.addTo(map);

  layer = L.layerGroup().addTo(map);
  map.on('popupopen', bindPopup);
  map.on('popupclose', () => { if (!repainting) openStoreIndex = null; });
  map.on('moveend zoomend', () => scheduleRender(120));
  buildRegionSelect();
  // 검증용 핸들(앱 화면에는 영향 없음)
  window.__storytoob = { get map() { return map; }, state };
  return map;
}

function buildRegionSelect() {
  const sel = $('#map-region');
  if (!sel) return;
  const ds = state.ds;
  const prev = sel.value;
  const parts = ['<option value="default">기본 위치 (부산 시청)</option>', '<option value="geo">내 위치 (GPS)</option>'];
  for (let g = 0; g < ds.gus.length; g++) {
    parts.push(`<optgroup label="${escapeHtml(ds.gus[g])}">`);
    parts.push(`<option value="gu:${g}">${escapeHtml(ds.gus[g])} 전체 (${fmt(ds.guTotal[g] || 0)})</option>`);
    for (let d = 0; d < ds.dongs.length; d++) {
      if (ds.dongs[d].guIdx !== g || !ds.dongTotal[d]) continue;
      parts.push(`<option value="dong:${d}">${escapeHtml(ds.dongs[d].name)} (${fmt(ds.dongTotal[d])})</option>`);
    }
    parts.push('</optgroup>');
  }
  sel.innerHTML = parts.join('');
  sel.value = prev && sel.querySelector(`option[value="${prev}"]`) ? prev : 'default';
}

function centroidOf(predicate) {
  const ds = state.ds;
  let lat = 0, lng = 0, n = 0;
  for (let i = 0; i < ds.count; i++) {
    if (!(ds.flags[i] & 8)) continue;
    if (!predicate(i)) continue;
    lat += ds.lat[i]; lng += ds.lng[i]; n++;
  }
  if (!n) return null;
  return { lat: lat / n, lng: lng / n, n };
}

function labelFor(value) {
  const ds = state.ds;
  if (value === 'default') return '부산 시청 일대';
  if (value === 'geo') return '내 위치';
  if (value.startsWith('gu:')) return `${ds.gus[Number(value.slice(3))]} 중심`;
  if (value.startsWith('dong:')) {
    const d = ds.dongs[Number(value.slice(5))];
    return d ? `${ds.gus[d.guIdx]} · ${d.name} 중심` : '선택 지역';
  }
  return '지도';
}

export function setRegion(value) {
  const ds = state.ds;
  const sel = $('#map-region');
  if (sel && sel.value !== value) sel.value = value;
  if (value === 'geo') { useGeolocation(); return; }
  let center = null;
  if (value === 'default') center = { lat: DEFAULT_CENTER[0], lng: DEFAULT_CENTER[1] };
  else if (value.startsWith('gu:')) center = centroidOf((i) => ds.guIdx[i] === Number(value.slice(3)));
  else if (value.startsWith('dong:')) center = centroidOf((i) => ds.dongIdx[i] === Number(value.slice(5)));
  if (!center) return;
  const note = $('#map-center-note');
  if (note) note.textContent = `기준: ${labelFor(value)} · 지도 경계 안 매장을 집계합니다`;
  if (map) map.setView([center.lat, center.lng], value === 'default' ? 15 : 16);
  scheduleRender(20);
}

function useGeolocation() {
  const note = $('#map-center-note');
  if (!navigator.geolocation) {
    if (note) note.textContent = '이 브라우저에서는 위치를 가져올 수 없습니다. 구·동을 직접 골라 주세요.';
    return;
  }
  if (note) note.textContent = '현재 위치를 확인하는 중…';
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const { latitude, longitude } = pos.coords;
      if (note) note.textContent = `기준: 내 위치 (${latitude.toFixed(5)}, ${longitude.toFixed(5)}) · 지도 경계 안 매장을 집계합니다`;
      if (map) map.setView([latitude, longitude], 16);
      const sel = $('#map-region');
      if (sel) sel.value = 'geo';
      scheduleRender(20);
    },
    () => {
      if (note) note.textContent = '위치 권한을 받지 못했습니다. 기본 위치(부산 시청)로 표시합니다.';
      const sel = $('#map-region');
      if (sel) sel.value = 'default';
      setRegion('default');
    },
    { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
  );
}

/* ---------- 집계 (정육각형 그리드) ---------- */
function projectPoint(lat, lng) {
  const s = Math.sin((lat * Math.PI) / 180);
  return {
    x: (lng + 180) / 360,
    y: 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI),
  };
}

/** 화면 픽셀 → 육각형 axial 좌표(외접원 반지름 R, 꼭짓점이 위아래인 pointy-top) */
function hexAxial(X, Y, R) {
  const fq = (SQ3 / 3) * X / R - Y / (3 * R);
  const fr = (2 / 3) * Y / R;
  const fs = -fq - fr;
  let q = Math.round(fq), r = Math.round(fr), s = Math.round(fs);
  const dq = Math.abs(q - fq), dr = Math.abs(r - fr), dsv = Math.abs(s - fs);
  if (dq > dr && dq > dsv) q = -r - s;
  else if (dr > dsv) r = -q - s;
  return [q, r];
}

function hexKey(q, r) {
  // q ≤ 약 195만, |r| ≤ 약 224만 (줌 19) → 정수 1e7 간격으로 충돌 없이 묶인다
  return q * 1e7 + r;
}

function hexCenterPx(q, r, R) {
  return { x: R * SQ3 * (q + r / 2), y: R * 1.5 * r };
}

function computeCells() {
  const ds = state.ds;
  ds.ensureProjection();
  const t0 = performance.now();
  const z = map.getZoom();
  const scale = 256 * Math.pow(2, z);
  const b = map.getBounds();
  const nw = projectPoint(b.getNorth(), b.getWest());
  const se = projectPoint(b.getSouth(), b.getEast());
  const x0 = nw.x * scale, y0 = nw.y * scale, x1 = se.x * scale, y1 = se.y * scale;

  const R = hexRadius();
  const mode = state.mapVerify;
  const N = state.matchCount;
  const M = state.matches;
  const latArr = ds.lat, lngArr = ds.lng, flags = ds.flags, px = ds.px, py = ds.py;

  const cells = new Map();
  let total = 0, excluded = 0, noCoordInScope = 0;

  for (let k = 0; k < N; k++) {
    const i = M[k];
    if (!(flags[i] & 8)) { noCoordInScope++; continue; }
    const X = px[i] * scale, Y = py[i] * scale;
    if (X < x0 || X > x1 || Y < y0 || Y > y1) continue;
    if (!verifyPass(ds, i, mode)) { excluded++; continue; }
    total++;
    const [q, r] = hexAxial(X, Y, R);
    const key = hexKey(q, r);
    const la = latArr[i], ln = lngArr[i];
    const c = cells.get(key);
    if (!c) {
      cells.set(key, {
        n: 1, first: i, key, q, r, list: [i],
        lat: la, lng: ln,
        minLat: la, maxLat: la, minLng: ln, maxLng: ln,
      });
    } else {
      c.n++;
      if (c.list.length < MEMBER_PREVIEW) c.list.push(i);
      if (la < c.minLat) c.minLat = la;
      if (la > c.maxLat) c.maxLat = la;
      if (ln < c.minLng) c.minLng = ln;
      if (ln > c.maxLng) c.maxLng = ln;
    }
  }

  let clusterSum = 0, singles = 0, clusters = 0, maxCluster = 0;
  for (const c of cells.values()) {
    if (c.n === 1 || shouldDissolve(c.n, z)) { singles += c.n; c.pinAll = c.n > 1; continue; }
    clusters++;
    clusterSum += c.n;
    if (c.n > maxCluster) maxCluster = c.n;
    // 육각형 중심을 지도에 붙일 좌표(칸 중심 픽셀 → 위경도)
    const ctr = hexCenterPx(c.q, c.r, R);
    const ll = map.unproject(L.point(ctr.x, ctr.y), z);
    c.lat = ll.lat;
    c.lng = ll.lng;
  }
  const sum = clusterSum + singles;
  const ms = performance.now() - t0;

  return {
    cells, total, clusterSum, singles, clusters, maxCluster,
    excluded, noCoordInScope, sum, ms, zoom: z, R,
    balanced: sum === total,
  };
}

/* ---------- 그리기 ---------- */
function paint(data) {
  const ds = state.ds;
  const t0 = performance.now();
  const restorePopup = openStoreIndex;
  const pinMarkers = new Map();
  repainting = true;
  layer.clearLayers();
  repainting = false;
  markerClusterOf.clear();
  const R = data.R;
  const z = data.zoom;
  const ms = [];
  const hexEls = [];
  const deg = Math.PI / 180;

  for (const c of data.cells.values()) {
    if (c.n === 1 || c.pinAll) {
      const members = c.pinAll ? c.list : [c.first];
      for (const i of members) {
        const mk = L.marker([ds.lat[i], ds.lng[i]], {
          icon: dotIcon(verifyKey(ds, i), ds.isVisited(i)),
          title: ds.nameOf(i),
          keyboard: false,
          riseOnHover: true,
        });
        mk.bindPopup(() => popupHtml(i), { maxWidth: 300, closeButton: true, autoPanPadding: [24, 24] });
        pinMarkers.set(i, mk);
        ms.push(mk);
      }
      continue;
    }

    markerClusterOf.set(c.key, c);
    const ctr = hexCenterPx(c.q, c.r, R);
    const corners = [];
    for (let a = 0; a < 6; a++) {
      const ang = (60 * a - 30) * deg;
      corners.push(map.unproject(
        L.point(ctr.x + R * Math.cos(ang), ctr.y + R * Math.sin(ang)), z,
      ));
    }
    const tone = hexTone(c.n);
    const baseOp = hexFillOpacity(c.n);
    const poly = L.polygon(corners, {
      className: 'hex-cell',
      color: '#ffffff',
      weight: 1.4,
      opacity: 0.92,
      fillColor: tone.fill,
      fillOpacity: baseOp,
      interactive: true,
    });
    poly.on('click', () => openCluster(c.key));
    poly.on('mouseover', () => poly.setStyle({ fillOpacity: Math.min(1, baseOp + 0.15), weight: 2.6, color: '#0b2a45' }));
    poly.on('mouseout', () => poly.setStyle({ fillOpacity: baseOp, weight: 1.4, color: '#ffffff' }));
    c.fill = tone.fill;
    ms.push(poly);
    hexEls.push([poly, c]);

    const mk = L.marker([c.lat, c.lng], {
      icon: hexLabelIcon(c, R),
      keyboard: false,
      interactive: true,
      zIndexOffset: 500,
    });
    mk.on('click', () => openCluster(c.key));
    ms.push(mk);
  }
  layer.addLayers ? layer.addLayers(ms) : ms.forEach((m) => layer.addLayer(m));
  for (const [poly, c] of hexEls) {
    const el = poly.getElement && poly.getElement();
    if (!el) continue;
    el.setAttribute('data-hex-count', String(c.n));
    el.setAttribute('data-hex-key', String(c.key));
  }
  if (restorePopup != null) {
    const mk = pinMarkers.get(restorePopup);
    if (mk) {
      openStoreIndex = restorePopup;
      mk.openPopup();
    }
  }
  const paintMs = performance.now() - t0;

  lastStats = { ...data, paintMs };
  updateStatus(data, paintMs);
}

function updateStatus(d, paintMs) {
  const ds = state.ds;
  const badge = $('#map-badge-n');
  if (badge) badge.textContent = fmt(d.total);
  const exact = $('#map-exact');
  if (exact) {
    exact.textContent = d.total
      ? `육각형 ${fmt(d.clusters)}개 합 ${fmt(d.clusterSum)} + 단독 ${fmt(d.singles)} = ${fmt(d.sum)} ${d.balanced ? '✓' : '⚠'}`
      : '표시할 매장이 없습니다';
  }
  const wrap = $('#map-exact');
  if (wrap) wrap.dataset.balanced = d.balanced ? '1' : '0';
  const host = $('#map-stats');
  if (host) {
    host.dataset.total = String(d.total);
    host.dataset.clusterSum = String(d.clusterSum);
    host.dataset.singles = String(d.singles);
    host.dataset.clusters = String(d.clusters);
    host.dataset.sum = String(d.sum);
    host.dataset.balanced = d.balanced ? '1' : '0';
    host.dataset.hexR = String(d.R);
    host.dataset.hexMax = String(d.maxCluster);
  }

  const modeLabel = {
    confirmed: '확인된 매장(네이버 또는 구글 일치)',
    naver: '네이버 확인',
    google: '구글 확인',
    both: '양쪽 확인',
    all: '확인 전 매장 포함',
  }[state.mapVerify] || '확인된 매장';

  status(
    `현재 지도 범위 <b>${fmt(d.total)}</b>곳 · 조건 <b>${escapeHtml(modeLabel)}</b><br>` +
    `육각형 <b>${fmt(d.clusters)}</b>개 합 <b>${fmt(d.clusterSum)}</b> + 단독 <b>${fmt(d.singles)}</b> = <b>${fmt(d.sum)}</b>` +
    `${d.balanced ? ' ✓ 일치' : ' ⚠ 불일치'}<br>` +
    `좌표 없는 매장 <b>${fmt(ds.noCoordCount)}</b>곳 제외` +
    (d.noCoordInScope ? ` (현재 조건 ${fmt(d.noCoordInScope)}곳)` : '') +
    (d.excluded ? ` · 업체 확인 필터 제외 <b>${fmt(d.excluded)}</b>곳` : '') +
    `<br><span style="opacity:.7">육각형 R ${d.R}px · 렌더 ${Math.round(d.ms + paintMs)}ms · 줌 ${d.zoom}</span>`,
  );

  const rampMax = $('#hex-ramp-max');
  if (rampMax) rampMax.textContent = d.maxCluster >= 1000 ? '1,000+' : fmt(Math.max(2, Math.min(1000, d.maxCluster)));

  const empty = $('#map-empty');
  if (empty) {
    const show = d.total === 0 && state.mapVerify !== 'all' && state.matchCount > 0;
    empty.hidden = !show;
    if (show) {
      const sub = $('#map-empty-sub');
      if (sub) sub.textContent = `(미조회 ${fmt(ds.count - ds.verifyAny)}곳 · 이 범위 확인 전 ${fmt(d.excluded)}곳)`;
    }
  }
}

function scheduleRender(delay = 140) {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(() => { render(); }, delay);
}

export function render() {
  if (!map) return;
  const seq = ++renderSeq;
  const data = computeCells();
  requestAnimationFrame(() => {
    if (seq !== renderSeq) return; // 오래된 렌더 결과는 버린다
    paint(data);
  });
}

/* ---------- 육각형 패널 ---------- */
function openCluster(key) {
  const c = markerClusterOf.get(key);
  if (!c) return;
  openClusterKey = key;
  const sheet = $('#map-sheet');
  const ds = state.ds;
  if (!sheet) return;
  sheet.hidden = false;
  const title = $('#sheet-title');
  const range = $('#sheet-range');
  if (title) title.textContent = `이 육각형 ${fmt(c.n)}곳`;
  if (range) {
    range.textContent = c.n <= MEMBER_PREVIEW
      ? `총 ${fmt(c.n)}곳 중 ${fmt(c.n)}곳 표시`
      : `총 ${fmt(c.n)}곳 중 1~${fmt(MEMBER_PREVIEW)}곳 표시 (나머지 ${fmt(c.n - MEMBER_PREVIEW)}곳은 확대하면 표시됩니다)`;
  }
  const list = $('#sheet-list');
  if (list) {
    list.innerHTML = c.list.map((i) => {
      const vm = ds.verifyMeta(i) || {};
      return `<button class="srow" data-i="${i}">
        <span class="srow-main">
          <span class="srow-name">${escapeHtml(ds.nameOf(i))}</span>
          <span class="srow-addr">${escapeHtml(ds.addrOf(i) || '주소 없음')}</span>
        </span>
        <span class="srow-side">
          ${badgeHtml('N', ds.naverOf(i))}
          ${badgeHtml('G', ds.googleOf(i))}
          ${vm.naverBasis ? `<span class="srow-memo">${escapeHtml(vm.naverBasis)}</span>` : ''}
        </span>
      </button>`;
    }).join('');
  }
  const zoomBtn = $('#sheet-zoom');
  if (zoomBtn) zoomBtn.onclick = () => {
    const b = L.latLngBounds([c.minLat, c.minLng], [c.maxLat, c.maxLng]);
    if (b.isValid() && (b.getNorth() - b.getSouth() > 1e-6 || b.getEast() - b.getWest() > 1e-6)) {
      map.fitBounds(b.pad(0.3), { maxZoom: 19 });
    } else {
      map.setView([c.lat, c.lng], Math.min(19, map.getZoom() + 2));
    }
  };
}

function closeSheet() {
  const sheet = $('#map-sheet');
  if (sheet) sheet.hidden = true;
  openClusterKey = null;
}

/* ---------- 밖으로 ---------- */
export function showMap() {
  ensureMap();
  map.invalidateSize();
  if (pendingCenter) {
    const v = pendingCenter;
    pendingCenter = null;
    setRegion(v);
  } else if (!lastStats) {
    setRegion($('#map-region')?.value || 'default');
  } else {
    scheduleRender(30);
  }
}

/** 목록에서 선택한 구·동을 지도에도 반영 */
export function syncRegionFromFilter() {
  const sel = $('#map-region');
  if (!sel) return;
  let v = null;
  if (state.dong >= 0) v = `dong:${state.dong}`;
  else if (state.gu >= 0) v = `gu:${state.gu}`;
  if (!v) return;
  sel.value = v;
  if (!map || $('#view-map')?.hidden) pendingCenter = v;
  else setRegion(v);
}

export function bindMap() {
  if (bound) return;
  bound = true;

  $('#map-region')?.addEventListener('change', (e) => setRegion(e.target.value));
  $('#map-verify')?.addEventListener('change', (e) => {
    state.mapVerify = e.target.value;
    render();
  });
  $('#map-include-unverified')?.addEventListener('click', () => {
    state.mapVerify = state.mapVerify === 'all' ? 'confirmed' : 'all';
    syncVerifyUi();
    render();
  });
  $('#map-geo')?.addEventListener('click', () => { const s = $('#map-region'); if (s) s.value = 'geo'; useGeolocation(); });
  $('#map-geo2')?.addEventListener('click', () => { const s = $('#map-region'); if (s) s.value = 'geo'; useGeolocation(); });
  $('#map-fit')?.addEventListener('click', fitToStores);
  $('#map-search-area')?.addEventListener('click', searchThisArea);
  $('#map-zin')?.addEventListener('click', () => map && map.zoomIn());
  $('#map-zout')?.addEventListener('click', () => map && map.zoomOut());
  $('#map-empty-btn')?.addEventListener('click', () => {
    state.mapVerify = 'all';
    syncVerifyUi();
    render();
    const chip = $('#map-include-unverified');
    if (chip) toast('확인 전 매장(미조회 포함)을 지도에 표시합니다');
  });
  $('#sheet-close')?.addEventListener('click', closeSheet);
  $('#map-sheet')?.addEventListener('click', (ev) => {
    const row = ev.target.closest('.srow');
    if (!row) return;
    document.dispatchEvent(new CustomEvent('storytoob:focus-store', { detail: { i: Number(row.dataset.i) } }));
  });

  subscribe((type) => {
    if (type === 'filter' || type === 'imported') {
      if (type === 'imported') buildRegionSelect();
      if (!$('#view-map').hidden) scheduleRender(200);
    } else if (type === 'data') {
      if (!$('#view-map').hidden) scheduleRender(260);
    }
  });
  syncVerifyUi();
}

function syncVerifyUi() {
  const sel = $('#map-verify');
  if (sel) {
    const v = state.mapVerify === 'all' ? 'all' : state.mapVerify;
    if (sel.value !== v) sel.value = v;
  }
  const chip = $('#map-include-unverified');
  if (chip) {
    chip.classList.toggle('is-on', state.mapVerify === 'all');
    chip.setAttribute('aria-pressed', state.mapVerify === 'all' ? 'true' : 'false');
  }
}

function fitToStores() {
  const ds = state.ds;
  ds.ensureProjection();
  let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180, n = 0;
  for (let k = 0; k < state.matchCount; k++) {
    const i = state.matches[k];
    if (!(ds.flags[i] & 8)) continue;
    if (!verifyPass(ds, i, state.mapVerify)) continue;
    minLat = Math.min(minLat, ds.lat[i]); maxLat = Math.max(maxLat, ds.lat[i]);
    minLng = Math.min(minLng, ds.lng[i]); maxLng = Math.max(maxLng, ds.lng[i]);
    n++;
  }
  if (!n) { toast('지도에 표시할 좌표가 없습니다. 업체 확인 필터를 바꿔 보세요.'); return; }
  map.fitBounds([[minLat, minLng], [maxLat, maxLng]], { padding: [24, 24] });
  scheduleRender(30);
}

/** 이 지역에서 검색 — 현재 지도 경계를 목록 필터로 고정 */
function searchThisArea() {
  const b = map.getBounds();
  const area = {
    minLat: b.getSouth(), maxLat: b.getNorth(), minLng: b.getWest(), maxLng: b.getEast(),
  };
  setArea(area);
  const n = state.matchCount;
  toast(n ? `이 지역에서 ${fmt(n)}곳을 찾았습니다 · 목록에 적용` : '이 지역에는 조건에 맞는 매장이 없습니다');
  document.dispatchEvent(new CustomEvent('storytoob:area', { detail: { area, count: n } }));
}

export function mapReady() { return !!map; }
export function mapStats() {
  return lastStats ? {
    total: lastStats.total, clusterSum: lastStats.clusterSum, singles: lastStats.singles,
    clusters: lastStats.clusters, sum: lastStats.sum, balanced: lastStats.balanced,
    hexR: lastStats.R,
  } : null;
}
