/* 근처 매장 지도 — 현재 지도 경계(bounds) 전수 클러스터링
 *
 * 집계 원칙
 *  - 현재 지도 경계 안 + 현재 필터 일치 + 유효 좌표 보유 매장만 집계한다.
 *  - 매장 ID당 정확히 1회 센다(같은 좌표·같은 건물에 다른 ID가 있으면 각각 센다).
 *  - 화면에 그리는 클러스터 숫자의 합 + 단독 핀 수 === 현재 범위 전체 건수 (항상 100% 일치).
 *    → 마커를 잘라내지 않고, 경계 안 전체를 64px 격자로 묶어 그리기 때문에 구조적으로 일치한다.
 *  - 비동기 렌더는 renderSeq 로 최신 요청만 반영한다.
 */
import { state, subscribe, toggleVisited, setArea } from './store.js';
import {
  $, escapeHtml, fmt, toast, copyText, naverUrl, kakaoUrl, googleUrl, roadviewUrl,
} from './util.js';
import { VERIFY_SHORT, VERIFY_LABEL, COORD_LABEL } from './dataset.js';

const DEFAULT_CENTER = [35.1796, 129.0756]; // 부산 시청
const CELL = 64;          // 클러스터 격자 크기(px)
const MEMBER_PREVIEW = 50;
const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

const V_COLOR = {
  match: '#15803d',
  review: '#d97706',
  closed: '#dc2626',
  nomatch: '#64748b',
  none: '#c3ced9',
};

let map = null;
let layer = null;
let markerClusterOf = new Map(); // cluster key -> {n, list, lat, lng, bounds}
let renderSeq = 0;
let renderTimer = 0;
let tileFails = 0;
let bound = false;
let pendingCenter = null;
let lastStats = null;
let openClusterKey = null;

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

function clusterIcon(n) {
  const size = n < 10 ? 34 : n < 100 ? 40 : n < 1000 ? 46 : n < 10000 ? 52 : 58;
  return L.divIcon({
    className: 'mcl-wrap',
    html: `<span class="mcl mcl-${size}" data-cluster-count="${n}">${fmt(n)}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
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
    preferCanvas: true,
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
        hint.textContent = '지도 배경(타일)을 불러오지 못했습니다. 매장 위치·마커·집계는 그대로 사용할 수 있습니다.';
      }
    }
  });
  tiles.addTo(map);

  layer = L.layerGroup().addTo(map);
  map.on('popupopen', bindPopup);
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

/* ---------- 집계 ---------- */
function projectPoint(lat, lng) {
  const s = Math.sin((lat * Math.PI) / 180);
  return {
    x: (lng + 180) / 360,
    y: 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI),
  };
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

  const mode = state.mapVerify;
  const N = state.matchCount;
  const M = state.matches;
  const latArr = ds.lat, lngArr = ds.lng, flags = ds.flags, px = ds.px, py = ds.py;

  const cells = new Map();
  let total = 0, excluded = 0, noCoordInScope = 0;
  const inBounds = new Int32Array(0);

  for (let k = 0; k < N; k++) {
    const i = M[k];
    if (!(flags[i] & 8)) { noCoordInScope++; continue; }
    const X = px[i] * scale, Y = py[i] * scale;
    if (X < x0 || X > x1 || Y < y0 || Y > y1) continue;
    if (!verifyPass(ds, i, mode)) { excluded++; continue; }
    total++;
    const key = Math.floor(X / CELL) * 4194304 + Math.floor(Y / CELL);
    const c = cells.get(key);
    if (!c) {
      cells.set(key, { n: 1, first: i, sx: X, sy: Y, lat: latArr[i], lng: lngArr[i], list: [i], key });
    } else {
      c.n++;
      c.sx += X; c.sy += Y;
      c.lat += latArr[i]; c.lng += lngArr[i];
      if (c.list.length < MEMBER_PREVIEW) c.list.push(i);
    }
  }

  let clusterSum = 0, singles = 0, clusters = 0, maxCluster = 0;
  for (const c of cells.values()) {
    if (c.n === 1) { singles++; continue; }
    clusters++;
    clusterSum += c.n;
    if (c.n > maxCluster) maxCluster = c.n;
    c.lat = c.lat / c.n;
    c.lng = c.lng / c.n;
  }
  const sum = clusterSum + singles;
  const ms = performance.now() - t0;

  return {
    cells, total, clusterSum, singles, clusters, maxCluster,
    excluded, noCoordInScope, sum, ms, zoom: z,
    balanced: sum === total, inBounds,
  };
}

/* ---------- 그리기 ---------- */
function paint(data) {
  const ds = state.ds;
  const t0 = performance.now();
  layer.clearLayers();
  markerClusterOf.clear();
  const ms = [];

  for (const c of data.cells.values()) {
    if (c.n === 1) {
      const i = c.first;
      const mk = L.marker([ds.lat[i], ds.lng[i]], {
        icon: dotIcon(verifyKey(ds, i), ds.isVisited(i)),
        title: ds.nameOf(i),
        keyboard: false,
        riseOnHover: true,
      });
      mk.bindPopup(() => popupHtml(i), { maxWidth: 300, closeButton: true, autoPanPadding: [24, 24] });
      ms.push(mk);
    } else {
      markerClusterOf.set(c.key, c);
      const mk = L.marker([c.lat, c.lng], { icon: clusterIcon(c.n), keyboard: false });
      mk.on('click', (ev) => {
        L.DomEvent.stopPropagation(ev);
        openCluster(c.key);
      });
      ms.push(mk);
    }
  }
  layer.addLayers ? layer.addLayers(ms) : ms.forEach((m) => layer.addLayer(m));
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
      ? `클러스터 ${fmt(d.clusters)}개 합 ${fmt(d.clusterSum)} + 단독 ${fmt(d.singles)} = ${fmt(d.sum)} ${d.balanced ? '✓' : '⚠'}`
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
    `클러스터 <b>${fmt(d.clusters)}</b>개 합 <b>${fmt(d.clusterSum)}</b> + 단독 <b>${fmt(d.singles)}</b> = <b>${fmt(d.sum)}</b>` +
    `${d.balanced ? ' ✓ 일치' : ' ⚠ 불일치'}<br>` +
    `좌표 없는 매장 <b>${fmt(ds.noCoordCount)}</b>곳 제외` +
    (d.noCoordInScope ? ` (현재 조건 ${fmt(d.noCoordInScope)}곳)` : '') +
    (d.excluded ? ` · 업체 확인 필터 제외 <b>${fmt(d.excluded)}</b>곳` : '') +
    `<br><span style="opacity:.7">격자 ${CELL}px · 렌더 ${Math.round(d.ms + paintMs)}ms · 줌 ${d.zoom}</span>`,
  );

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

/* ---------- 클러스터 패널 ---------- */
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
  if (title) title.textContent = `이 묶음 ${fmt(c.n)}곳`;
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
    const b = L.latLngBounds(c.list.map((i) => [ds.lat[i], ds.lng[i]]));
    if (b.isValid()) map.fitBounds(b.pad(0.25), { maxZoom: 19 });
    else map.setView([c.lat, c.lng], Math.min(19, map.getZoom() + 2));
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
  } : null;
}
