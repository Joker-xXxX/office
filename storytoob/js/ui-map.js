/* 근처 매장 지도 — 지리 고정(Web Mercator 미터) 육각형 + 내 위치/추적 + 반경 보기
 *
 * 집계 원칙
 *  - 현재 지도 경계 안 + 현재 필터 일치 + 유효 좌표 보유 매장만 집계한다.
 *  - 매장 ID당 정확히 1회 센다(같은 좌표·같은 건물에 다른 ID가 있으면 각각 센다).
 *  - 육각형은 **지리 좌표(Web Mercator 미터)에 고정된 격자**다. 칸 ID(q:r)와 칸 중심 위경도는
 *    매장의 위경도 + 줌에서만 결정되므로, 같은 줌에서 지도를 어느 방향으로 옮겨도
 *    완전히 화면에 들어온 칸의 위치·매장 수는 100% 동일하다.
 *      1곳뿐인 칸 → 개별 매장 핀
 *      2곳 이상인 칸 → 밀집도 색 + 숫자 육각형(누르면 지도 아래 목록)
 *  - 화면에 그리는 육각형 숫자의 합 + 단독 핀 수 === 현재 범위 전체 건수 (항상 100% 일치).
 *
 * 내 위치 · 반경
 *  - `내 위치` → 파란 점(맥동) + 정확도 원. `위치 추적` → watchPosition 으로 계속 갱신.
 *  - `100m·300m·500m` → 내 위치 반경 원(점선) 안의 매장만 개별 핀으로 그리고,
 *    지도 아래 목록에 거리(35m · 120m)를 붙여 가까운 순서(미방문 우선)로 보여 준다.
 *
 * 지도 위 팝업 없음
 *  - L.popup / 지도 내부 오버레이 패널을 쓰지 않는다. 육각형·핀·반경 선택은 전부
 *    지도 바깥(아래) `#map-results` 목록 카드로 표시한다.
 */
import { state, subscribe, toggleVisited, setArea } from './store.js';
import { $, $$, escapeHtml, fmt, toast } from './util.js';
import { VERIFY_SHORT } from './dataset.js';
import { mapCardHtml, runCardAction } from './ui-list.js';

const DEFAULT_CENTER = [35.1796, 129.0756]; // 부산 시청
const SQ3 = Math.sqrt(3);
const HEX_R_WIDE = 40;      // 육각형 외접원 반지름(px) — 데스크톱
const HEX_R_NARROW = 30;    // 육각형 외접원 반지름(px) — 좁은 화면(아이폰)
const DISSOLVE_ZOOM = 17;   // 이 줌 이상에서 한산한 칸은 개별 매장 핀으로 풀린다
const DISSOLVE_MAX = 8;     // 풀리는 칸의 최대 매장 수
const MEMBER_PREVIEW = 50;  // 육각형 하나에서 목록에 담는 최대 건수
const RESULTS_MAX = 120;    // 지도 아래 목록에 그리는 최대 카드 수
const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

/* Web Mercator 상수 — 육각형 격자의 기준 좌표계 */
const MERC_R = 6378137;
const MPX_Z0 = (2 * Math.PI * MERC_R) / 256;  // 줌 0에서 1px 당 미터(적도 기준)
const EARTH_R = 6371000;                      // 거리(Haversine) 계산용

const V_COLOR = {
  match: '#15803d',
  review: '#d97706',
  closed: '#dc2626',
  nomatch: '#64748b',
  none: '#c3ced9',
  unvisited: '#c2410c',
  visited: '#15803d',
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

function hexRadiusPx() {
  const w = window.innerWidth || document.documentElement.clientWidth || 1024;
  return w < 560 ? HEX_R_NARROW : HEX_R_WIDE;
}

/** 줌에서의 육각형 외접원 반지름(Web Mercator 미터) — 지리 고정 격자의 셀 크기 */
function hexRadiusM(zoom) {
  return (hexRadiusPx() * MPX_Z0) / Math.pow(2, zoom);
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

/* ---------- 좌표 변환 ---------- */
const mercX = (lng) => (lng * Math.PI / 180) * MERC_R;
function mercY(lat) {
  const s = Math.sin((lat * Math.PI) / 180);
  return (MERC_R / 2) * Math.log((1 + s) / (1 - s));
}
function invMerc(x, y) {
  return {
    lng: (x / MERC_R) * (180 / Math.PI),
    lat: (2 * Math.atan(Math.exp(y / MERC_R)) - Math.PI / 2) * (180 / Math.PI),
  };
}

/** 위경도 → 고정 육각형 칸(axial q, r). 지도 이동과 무관하게 위경도+줌으로만 결정된다. */
function hexCellOf(lat, lng, Rm) {
  const X = mercX(lng), Y = mercY(lat);
  const fq = (SQ3 / 3) * (X / Rm) - Y / (3 * Rm);
  const fr = (2 / 3) * (Y / Rm);
  const fs = -fq - fr;
  let q = Math.round(fq), r = Math.round(fr), s = Math.round(fs);
  const dq = Math.abs(q - fq), dr = Math.abs(r - fr), ds = Math.abs(s - fs);
  if (dq > dr && dq > ds) q = -r - s;
  else if (dr > ds) r = -q - s;
  return [q, r];
}

/** 고정 육각형 칸 중심(q, r) → 위경도 */
function hexCenterOf(q, r, Rm) {
  return invMerc(Rm * SQ3 * (q + r / 2), Rm * 1.5 * r);
}

/** 두 위경도 사이 거리(m) — 하버사인 */
function haversine(lat1, lng1, lat2, lng2) {
  const p1 = (lat1 * Math.PI) / 180, p2 = (lat2 * Math.PI) / 180;
  const dp = p2 - p1, dl = ((lng2 - lng1) * Math.PI) / 180;
  const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * EARTH_R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function fmtDist(m) {
  if (m == null || !isFinite(m)) return '';
  if (m < 10) return `${m.toFixed(1)}m`;
  if (m < 1000) return `${Math.round(m)}m`;
  return `${(m / 1000).toFixed(1)}km`;
}

/* ---------- 모듈 상태 ---------- */
let map = null;
let layer = null;
let geoLayer = null;
let markerClusterOf = new Map(); // 육각형 키 -> cell
let pinMarkers = new Map();      // 매장 index -> marker
let renderSeq = 0;
let renderTimer = 0;
let tileFails = 0;
let bound = false;
let pendingCenter = null;
let lastStats = null;
let openClusterKey = null;
let repainting = false;
let resizeObs = null;

/* 내 위치 */
let geo = null;                 // { lat, lng, acc, at }
let radiusM = 0;                // 0 = 해제
let pendingRadius = 0;
let watchId = null;
let tracking = false;
let follow = false;
let meMarker = null;
let meAcc = null;
let lastTrackAt = 0;
let lastTrackPos = null;

/* 지도 아래 목록 */
let results = { kind: null, title: '', range: '', items: [], cell: null, sig: '' };

function status(html) {
  const el = $('#map-status');
  if (el) el.innerHTML = html;
}

function note(html) {
  const el = $('#geo-note');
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
function dotIcon(key, visited, selected) {
  const ck = `${key}|${visited ? 1 : 0}|${selected ? 1 : 0}`;
  let ic = iconCache.get(ck);
  if (!ic) {
    ic = L.divIcon({
      className: 'mm-wrap',
      html: `<span class="mm-dot mm-${key}${visited ? ' is-visited' : ''}${selected ? ' is-sel' : ''}" style="--dot:${V_COLOR[key] || V_COLOR.none}"></span>`,
      iconSize: [14, 14],
      iconAnchor: [7, 7],
    });
    iconCache.set(ck, ic);
  }
  return ic;
}

function meIcon() {
  return L.divIcon({
    className: 'me-wrap',
    html: '<span class="me-dot" title="내 위치"></span>',
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });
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
  geoLayer = L.layerGroup().addTo(map);
  map.on('moveend zoomend', () => scheduleRender(120));
  map.on('dragstart', () => { if (tracking) follow = false; });
  buildRegionSelect();
  // 검증용 핸들(앱 화면에는 영향 없음)
  window.__storytoob = {
    get map() { return map; },
    state,
    get geo() { return geo; },
    get radius() { return radiusM; },
    get tracking() { return tracking; },
    get results() { return results; },
    locate: () => locate(),
    setRadius: (m) => setRadius(m),
  };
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
  if (value === 'geo') { locate(); return; }
  let center = null;
  if (value === 'default') center = { lat: DEFAULT_CENTER[0], lng: DEFAULT_CENTER[1] };
  else if (value.startsWith('gu:')) center = centroidOf((i) => ds.guIdx[i] === Number(value.slice(3)));
  else if (value.startsWith('dong:')) center = centroidOf((i) => ds.dongIdx[i] === Number(value.slice(5)));
  if (!center) return;
  const n = $('#map-center-note');
  if (n) n.textContent = `기준: ${labelFor(value)} · 지도 경계 안 매장을 집계합니다`;
  if (map) map.setView([center.lat, center.lng], value === 'default' ? 15 : 16);
  scheduleRender(20);
}

/* ---------- 내 위치 · 추적 ---------- */
function geoErrorText(err) {
  if (!window.isSecureContext) return 'HTTPS 주소에서만 위치를 쓸 수 있습니다. https:// 주소로 열어 주세요.';
  const code = err && err.code;
  if (code === 1) return '위치 권한이 거부되었습니다. 아이폰 설정 > 앱(브라우저) > 위치에서 허용해 주세요.';
  if (code === 2) return '위치를 확인할 수 없습니다(신호 없음). 잠시 후 다시 시도해 주세요.';
  if (code === 3) return '위치 확인 시간이 초과되었습니다. 다시 시도해 주세요.';
  if (!navigator.geolocation) return '이 브라우저에서는 위치를 가져올 수 없습니다.';
  return '위치를 가져오지 못했습니다.';
}

function handleGeoError(err) {
  const msg = geoErrorText(err);
  note(msg);
  toast(msg);
  if (pendingRadius) pendingRadius = 0;
}

function locate() {
  if (!navigator.geolocation || !window.isSecureContext) {
    handleGeoError({ code: 0 });
    return;
  }
  note('현재 위치를 확인하는 중…');
  navigator.geolocation.getCurrentPosition(
    (pos) => onPosition(pos, { center: true }),
    handleGeoError,
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 },
  );
}

function onPosition(pos, { center = false } = {}) {
  const { latitude: lat, longitude: lng, accuracy } = pos.coords;
  geo = { lat, lng, acc: accuracy, at: Date.now() };
  lastTrackPos = geo;
  lastTrackAt = Date.now();
  updateGeoMarker();
  note(`내 위치 확인됨 · 정확도 ±${Math.round(accuracy || 0)}m${tracking ? ' · 추적 중' : ''}`);
  const sel = $('#map-region');
  if (sel) sel.value = 'geo';
  if (map && center) {
    follow = true;
    map.setView([lat, lng], Math.max(map.getZoom(), 16));
  }
  if (pendingRadius) {
    const r = pendingRadius;
    pendingRadius = 0;
    setRadius(r);
    return;
  }
  scheduleRender(20);
}

function updateGeoMarker() {
  if (!map || !geo) return;
  const ll = [geo.lat, geo.lng];
  if (!meMarker) {
    meMarker = L.marker(ll, { icon: meIcon(), interactive: false, keyboard: false, zIndexOffset: 1200 });
    meMarker.addTo(geoLayer);
  } else {
    meMarker.setLatLng(ll);
  }
  const acc = Math.max(5, geo.acc || 30);
  if (!meAcc) {
    meAcc = L.circle(ll, {
      radius: acc, className: 'me-acc', color: '#2563eb', weight: 1.5, opacity: 0.6,
      fillColor: '#2563eb', fillOpacity: 0.10, interactive: false,
    }).addTo(geoLayer);
  } else {
    meAcc.setLatLng(ll);
    meAcc.setRadius(acc);
  }
}

function startTracking() {
  if (!navigator.geolocation || !window.isSecureContext) { handleGeoError({ code: 0 }); return; }
  if (watchId != null) return;
  tracking = true;
  follow = true;
  syncFieldBar();
  watchId = navigator.geolocation.watchPosition(
    (pos) => {
      const moved = !lastTrackPos || haversine(lastTrackPos.lat, lastTrackPos.lng, pos.coords.latitude, pos.coords.longitude) >= 4;
      onPosition(pos, { center: false });
      if (follow && map) map.panTo([geo.lat, geo.lng], { animate: true, duration: 0.5 });
      const now = Date.now();
      if (radiusM && (moved || now - lastTrackAt > 2500)) {
        lastTrackAt = now;
        scheduleRender(180);
      }
    },
    handleGeoError,
    { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 },
  );
  toast('위치 추적을 켰습니다 · 이동하면 파란 점과 거리·반경 목록이 따라갑니다');
  locate();
}

function stopTracking() {
  if (watchId != null) {
    navigator.geolocation.clearWatch(watchId);
    watchId = null;
  }
  tracking = false;
  follow = false;
  syncFieldBar();
  note(geo ? `위치 추적을 껐습니다 · 마지막 위치 정확도 ±${Math.round(geo.acc || 0)}m` : '위치 추적을 껐습니다');
  toast('위치 추적을 껐습니다');
}

function setRadius(m) {
  const r = Number(m) || 0;
  if (r && !geo) {
    pendingRadius = r;
    toast(`내 위치를 확인한 뒤 ${r}m 반경을 표시합니다`);
    locate();
    return;
  }
  radiusM = r;
  syncFieldBar();
  if (!r) {
    closeResults();
    note(geo ? `반경 해제 · 전체 육각형 보기 · 정확도 ±${Math.round(geo.acc || 0)}m` : '반경을 해제했습니다');
    scheduleRender(20);
    return;
  }
  scheduleRender(20);
}

function syncFieldBar() {
  const t = $('#geo-track');
  if (t) {
    t.classList.toggle('is-on', tracking);
    t.setAttribute('aria-pressed', tracking ? 'true' : 'false');
    t.textContent = tracking ? '위치 추적 ON' : '위치 추적 OFF';
  }
  $$('#radius-group .rbtn').forEach((b) => {
    const on = Number(b.dataset.radius) === radiusM;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}

/* ---------- 집계 (지리 고정 정육각형) ---------- */
function computeCells() {
  const ds = state.ds;
  const t0 = performance.now();
  const z = map.getZoom();
  const R = hexRadiusPx();
  const Rm = hexRadiusM(z);
  const b = map.getBounds();
  const south = b.getSouth(), north = b.getNorth(), west = b.getWest(), east = b.getEast();

  const mode = state.mapVerify;
  const N = state.matchCount;
  const M = state.matches;
  const latArr = ds.lat, lngArr = ds.lng, flags = ds.flags;

  const cells = new Map();
  let total = 0, excluded = 0, noCoordInScope = 0;

  for (let k = 0; k < N; k++) {
    const i = M[k];
    if (!(flags[i] & 8)) { noCoordInScope++; continue; }
    const la = latArr[i], ln = lngArr[i];
    if (la < south || la > north || ln < west || ln > east) continue;
    if (!verifyPass(ds, i, mode)) { excluded++; continue; }
    total++;
    const qr = hexCellOf(la, ln, Rm);
    const key = `${qr[0]}:${qr[1]}`;
    const c = cells.get(key);
    if (!c) {
      cells.set(key, {
        n: 1, first: i, key, q: qr[0], r: qr[1], list: [i],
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
    const ctr = hexCenterOf(c.q, c.r, Rm);
    c.lat = ctr.lat;
    c.lng = ctr.lng;
    if (c.n === 1 || shouldDissolve(c.n, z)) { singles += c.n; c.pinAll = c.n > 1; continue; }
    clusters++;
    clusterSum += c.n;
    if (c.n > maxCluster) maxCluster = c.n;
  }
  const sum = clusterSum + singles;
  const ms = performance.now() - t0;

  return {
    mode: 'hex', cells, total, clusterSum, singles, clusters, maxCluster,
    excluded, noCoordInScope, sum, ms, zoom: z, R, Rm,
    balanced: sum === total,
  };
}

/** 내 위치 반경 안 매장 — 거리 계산 + 가까운 순서(미방문 우선) */
function computeRadius() {
  const ds = state.ds;
  const t0 = performance.now();
  const R = radiusM;
  const lat0 = geo.lat, lng0 = geo.lng;
  const cosLat = Math.max(0.05, Math.cos((lat0 * Math.PI) / 180));
  const dLat = R / 111320;
  const dLng = R / (111320 * cosLat);
  const latArr = ds.lat, lngArr = ds.lng, flags = ds.flags;
  const M = state.matches, N = state.matchCount;
  const mode = state.mapVerify;

  const items = [];
  let raw = 0, excluded = 0, noCoord = 0, visitedCount = 0;

  for (let k = 0; k < N; k++) {
    const i = M[k];
    if (!(flags[i] & 8)) { noCoord++; continue; }
    const la = latArr[i], ln = lngArr[i];
    if (Math.abs(la - lat0) > dLat || Math.abs(ln - lng0) > dLng) continue;
    const d = haversine(lat0, lng0, la, ln);
    if (d > R) continue;
    raw++;
    if (!verifyPass(ds, i, mode)) { excluded++; continue; }
    const v = ds.isVisited(i) ? 1 : 0;
    if (v) visitedCount++;
    items.push({ i, d, v });
  }
  items.sort((a, b) => (a.v - b.v) || (a.d - b.d) || (a.i - b.i));
  return {
    mode: 'radius', items, total: items.length, raw, excluded, noCoord,
    visited: visitedCount, radius: R, ms: performance.now() - t0,
    balanced: true,
  };
}

/* ---------- 그리기 (육각형) ---------- */
function paint(data) {
  const ds = state.ds;
  const t0 = performance.now();
  repainting = true;
  layer.clearLayers();
  repainting = false;
  markerClusterOf.clear();
  pinMarkers.clear();
  const R = data.R;
  const ms = [];
  const hexEls = [];
  const deg = Math.PI / 180;

  for (const c of data.cells.values()) {
    if (c.n === 1 || c.pinAll) {
      const members = c.pinAll ? c.list : [c.first];
      for (const i of members) {
        const mk = L.marker([ds.lat[i], ds.lng[i]], {
          icon: dotIcon(verifyKey(ds, i), ds.isVisited(i), false),
          title: ds.nameOf(i),
          keyboard: false,
          riseOnHover: true,
        });
        mk.on('click', () => onPinClick(i));
        pinMarkers.set(i, mk);
        ms.push(mk);
      }
      continue;
    }

    markerClusterOf.set(c.key, c);
    const cx = data.Rm * SQ3 * (c.q + c.r / 2);
    const cy = data.Rm * 1.5 * c.r;
    const corners = [];
    for (let a = 0; a < 6; a++) {
      const ang = (60 * a - 30) * deg;
      const v = invMerc(cx + data.Rm * Math.cos(ang), cy + data.Rm * Math.sin(ang));
      corners.push([v.lat, v.lng]);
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
    el.setAttribute('data-hex-lat', c.lat.toFixed(9));
    el.setAttribute('data-hex-lng', c.lng.toFixed(9));
  }
  const paintMs = performance.now() - t0;
  lastStats = { ...data, paintMs };
  updateStatus(data, paintMs);
  updateHexLegend(data);
}

/* ---------- 그리기 (내 위치 반경) ---------- */
function paintRadius(data) {
  const ds = state.ds;
  const t0 = performance.now();
  layer.clearLayers();
  pinMarkers.clear();
  markerClusterOf.clear();

  const ring = L.circle([geo.lat, geo.lng], {
    radius: data.radius, className: 'radius-ring',
    color: '#0b6b60', weight: 2.2, opacity: 0.9, dashArray: '7 8',
    fillColor: '#0d9488', fillOpacity: 0.055, interactive: false,
  });
  ring.addTo(layer);

  const ms = [ring];
  for (const it of data.items) {
    const i = it.i;
    const visited = ds.isVisited(i);
    const mk = L.marker([ds.lat[i], ds.lng[i]], {
      icon: dotIcon(visited ? 'visited' : 'unvisited', visited, false),
      title: `${ds.nameOf(i)} · ${fmtDist(it.d)}`,
      keyboard: false,
      riseOnHover: true,
    });
    mk.on('click', () => onPinClick(i));
    pinMarkers.set(i, mk);
    ms.push(mk);
  }
  layer.addLayers ? layer.addLayers(ms) : ms.forEach((m) => layer.addLayer(m));

  const paintMs = performance.now() - t0;
  lastStats = { ...data, paintMs };
  const badge = $('#map-badge-n');
  if (badge) badge.textContent = fmt(data.total);
  const exact = $('#map-exact');
  if (exact) {
    const pins = pinMarkers.size;
    exact.textContent = `반경 ${data.radius}m · ${fmt(data.total)}곳 = 핀 ${fmt(pins)}개 ${data.balanced ? '✓' : '⚠'}`;
    exact.dataset.balanced = data.balanced ? '1' : '0';
  }
  const host = $('#map-stats');
  if (host) {
    host.dataset.mode = 'radius';
    host.dataset.total = String(data.total);
    host.dataset.radius = String(data.radius);
    host.dataset.radiusRaw = String(data.raw);
    host.dataset.radiusExcluded = String(data.excluded);
    host.dataset.pinCount = String(pinMarkers.size);
    host.dataset.clusters = '0';
    host.dataset.clusterSum = '0';
    host.dataset.singles = String(data.total);
    host.dataset.sum = String(data.total);
    host.dataset.balanced = '1';
    host.dataset.hexR = String(hexRadiusPx());
    host.dataset.hexMax = '0';
    host.dataset.zoom = String(map.getZoom());
  }
  status(
    `내 위치 반경 <b>${data.radius}m</b> 안 <b>${fmt(data.total)}</b>곳` +
    ` (미방문 <b>${fmt(data.total - data.visited)}</b> · 방문 <b>${fmt(data.visited)}</b>)<br>` +
    `지도 개별 핀 <b>${fmt(pinMarkers.size)}</b>개 = 목록 <b>${fmt(data.total)}</b>곳 ✓<br>` +
    `가까운 순서 · 미방문 우선 · 정확도 ±${Math.round(geo.acc || 0)}m` +
    (data.excluded ? ` · 업체 확인 필터 제외 <b>${fmt(data.excluded)}</b>곳` : '') +
    `<br><span style="opacity:.7">렌더 ${Math.round(data.ms + paintMs)}ms · 줌 ${map.getZoom()}</span>`,
  );
  updateHexLegend(data);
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
    exact.dataset.balanced = d.balanced ? '1' : '0';
  }
  const host = $('#map-stats');
  if (host) {
    host.dataset.mode = 'hex';
    host.dataset.total = String(d.total);
    host.dataset.clusterSum = String(d.clusterSum);
    host.dataset.singles = String(d.singles);
    host.dataset.clusters = String(d.clusters);
    host.dataset.sum = String(d.sum);
    host.dataset.balanced = d.balanced ? '1' : '0';
    host.dataset.hexR = String(d.R);
    host.dataset.hexMax = String(d.maxCluster);
    host.dataset.zoom = String(d.zoom);
    host.dataset.gridMeters = String(d.Rm);
    host.dataset.pinCount = String(document.querySelectorAll('.mm-dot').length);
    delete host.dataset.radius;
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
    `<br><span style="opacity:.7">고정 구역 Hex R ${d.R}px (${Math.round(d.Rm)}m) · 렌더 ${Math.round(d.ms + paintMs)}ms · 줌 ${d.zoom}</span>`,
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
      $('#results-head').hidden = true;
      $('#results-list').innerHTML = '';
      $('#results-empty').hidden = true;
      $('#results-notice').hidden = true;
    }
  }
}

function updateHexLegend(d) {
  const bar = $('#map-legend-bar');
  if (!bar) return;
  const radius = d.mode === 'radius';
  const sig = radius ? `radius:${d.radius}` : 'hex';
  bar.dataset.mode = radius ? 'radius' : 'hex';
  if (bar.dataset.rendered === sig) return;
  bar.dataset.rendered = sig;
  bar.innerHTML = radius
    ? '<div class="lg-row"><span><i class="dot" style="background:#c2410c"></i>미방문</span>'
      + '<span><i class="dot" style="background:#15803d"></i>방문 완료</span>'
      + '<span><i class="dot dot-ring"></i>내 위치</span>'
      + `<span class="hex-ramp-text">반경 <b>${d.radius}m</b> 안만 표시</span></div>`
    : '<div class="lg-row">'
      + '<span><i class="dot" style="background:#15803d"></i>일치</span>'
      + '<span><i class="dot" style="background:#d97706"></i>확인 필요</span>'
      + '<span><i class="dot" style="background:#dc2626"></i>폐업·이전</span>'
      + '<span><i class="dot" style="background:#64748b"></i>결과 없음</span>'
      + '<span><i class="dot" style="background:#c3ced9"></i>미조회</span></div>'
      + '<div class="lg-row"><span class="hex-ramp" aria-hidden="true"></span>'
      + `<span class="hex-ramp-text">육각형 = 칸 안 매장 수 <b>2 → <span id="hex-ramp-max">${fmt(Math.max(2, Math.min(1000, d.maxCluster || 2)))}</span></b></span></div>`;
}

function scheduleRender(delay = 140) {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(() => { render(); }, delay);
}

export function render() {
  if (!map) return;
  if ($('#view-map')?.hidden) return;   // 지도 탭이 숨겨져 있으면 마지막 집계를 그대로 둔다
  const seq = ++renderSeq;
  const radiusMode = radiusM > 0 && !!geo;
  const data = radiusMode ? computeRadius() : computeCells();
  requestAnimationFrame(() => {
    if (seq !== renderSeq) return; // 오래된 렌더 결과는 버린다
    if (data.mode === 'radius') {
      paintRadius(data);
      renderRadiusResults(data);
    } else {
      paint(data);
    }
  });
}

/* ---------- 지도 아래 목록 ---------- */
function revealResults() {
  const box = $('#map-results');
  if (!box) return;
  if (window.innerWidth > 860) return;
  const r = box.getBoundingClientRect();
  if (r.top > window.innerHeight - 80 || r.bottom < 80) {
    box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
}

function setNotice(html, withButton) {
  const el = $('#results-notice');
  if (!el) return;
  if (!html) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  el.innerHTML = `<span>${html}</span>${withButton ? '<button class="abtn abtn-primary" id="results-include-unverified">확인 전 매장도 보기</button>' : ''}`;
  const b = $('#results-include-unverified');
  if (b) {
    b.onclick = () => {
      state.mapVerify = 'all';
      syncVerifyUi();
      render();
    };
  }
}

function openResults({ kind, title, range, items, cell = null, notice = '', noticeButton = false }) {
  results = {
    kind, title, range, items, cell,
    sig: `${kind}|${items.length}|${items[0]?.i ?? -1}|${items[items.length - 1]?.i ?? -1}`,
  };
  const head = $('#results-head');
  if (head) head.hidden = false;
  $('#results-title').textContent = title;
  $('#results-range').textContent = range;
  const zoomBtn = $('#results-zoom');
  if (zoomBtn) zoomBtn.hidden = !cell;
  const empty = $('#map-empty');
  if (empty) empty.hidden = true;
  $('#results-empty').hidden = true;
  setNotice(notice, noticeButton);
  const list = $('#results-list');
  list.innerHTML = items.slice(0, RESULTS_MAX).map((it) => mapCardHtml(it.i, { distance: it.d })).join('');
  list.scrollTop = 0;
  revealResults();
}

function closeResults() {
  results = { kind: null, title: '', range: '', items: [], cell: null, sig: '' };
  const head = $('#results-head');
  if (head) head.hidden = true;
  const list = $('#results-list');
  if (list) list.innerHTML = '';
  const n = $('#results-notice');
  if (n) { n.hidden = true; n.innerHTML = ''; }
  const empty = $('#results-empty');
  if (empty) empty.hidden = !!($('#map-empty') && !$('#map-empty').hidden);
}

function refreshResultsInPlace() {
  if (!results.items.length) return;
  const list = $('#results-list');
  if (!list) return;
  const top = list.scrollTop;
  list.innerHTML = results.items.slice(0, RESULTS_MAX).map((it) => mapCardHtml(it.i, { distance: it.d })).join('');
  list.scrollTop = top;
}

function distanceTo(i) {
  if (!geo) return null;
  const ds = state.ds;
  if (!(ds.flags[i] & 8)) return null;
  return haversine(geo.lat, geo.lng, ds.lat[i], ds.lng[i]);
}

/** 육각형 클릭 → 지도 아래 목록 */
function openCluster(key) {
  const c = markerClusterOf.get(key);
  if (!c) return;
  openClusterKey = key;
  const range = c.n <= MEMBER_PREVIEW
    ? `총 ${fmt(c.n)}곳 중 ${fmt(c.n)}곳 표시 · 지도에서 핀으로`
    : `총 ${fmt(c.n)}곳 중 1~${fmt(MEMBER_PREVIEW)}곳 표시 (나머지는 지도를 확대하면 표시)`;
  openResults({
    kind: 'hex',
    title: `이 육각형 ${fmt(c.n)}곳`,
    range,
    items: c.list.map((i) => ({ i, d: distanceTo(i) })),
    cell: c,
  });
}

/** 같은 좌표(같은 건물)에 있는 매장들 */
function sameCoordGroup(i) {
  const ds = state.ds;
  const la = ds.lat[i], ln = ds.lng[i];
  const out = [];
  for (let k = 0; k < state.matchCount && out.length < MEMBER_PREVIEW; k++) {
    const j = state.matches[k];
    if (!(ds.flags[j] & 8)) continue;
    if (Math.abs(ds.lat[j] - la) < 1e-9 && Math.abs(ds.lng[j] - ln) < 1e-9) out.push(j);
  }
  if (!out.length) out.push(i);
  return out;
}

/** 매장 핀 클릭 → 지도 아래 목록 (반경 목록 중이면 그 카드로 이동) */
function onPinClick(i) {
  const ds = state.ds;
  if (results.kind === 'radius' && radiusM) {
    const list = $('#results-list');
    const card = list && list.querySelector(`.mcard[data-i="${i}"]`);
    if (card) {
      list.querySelectorAll('.mcard.is-sel').forEach((c) => c.classList.remove('is-sel'));
      card.classList.add('is-sel');
      card.scrollIntoView({ block: 'near', behavior: 'smooth' });
      return;
    }
  }
  const group = sameCoordGroup(i);
  const items = group.map((j) => ({ i: j, d: distanceTo(j) }));
  openResults({
    kind: 'store',
    title: group.length > 1 ? `같은 좌표 ${fmt(group.length)}곳` : '매장',
    range: `${ds.nameOf(i)}${ds.addrOf(i) ? ` · ${ds.addrOf(i)}` : ''}`,
    items,
  });
  highlightMarker(i);
}

function highlightMarker(i) {
  pinMarkers.forEach((mk, j) => {
    const el = mk.getElement && mk.getElement();
    if (!el) return;
    const dot = el.querySelector('.mm-dot');
    if (!dot) return;
    dot.classList.toggle('is-sel', j === i);
  });
}

function renderRadiusResults(data) {
  const sig = `radius|${data.radius}|${data.total}|${data.excluded}|${data.items[0]?.i ?? -1}|${data.items[data.items.length - 1]?.i ?? -1}`;
  if (results.kind === 'radius' && results.sig === sig) return;
  const notice = data.excluded
    ? `업체 확인 필터로 반경 안 매장 ${fmt(data.excluded)}곳이 빠졌습니다.`
    : '';
  results = {
    kind: 'radius',
    title: `반경 ${data.radius}m 골목 매장`,
    range: `총 ${fmt(data.total)}곳 · 미방문 ${fmt(data.total - data.visited)} · 방문 ${fmt(data.visited)} · 가까운 순`,
    items: data.items,
    cell: null,
    sig,
  };
  const head = $('#results-head');
  if (head) head.hidden = false;
  $('#results-title').textContent = results.title;
  $('#results-range').textContent = results.range;
  const zoomBtn = $('#results-zoom');
  if (zoomBtn) zoomBtn.hidden = true;
  const empty = $('#map-empty');
  if (empty) empty.hidden = true;
  $('#results-empty').hidden = true;
  setNotice(notice, data.excluded > 0 && data.total === 0);
  const list = $('#results-list');
  const top = list.scrollTop;
  list.innerHTML = data.items.slice(0, RESULTS_MAX).map((it) => mapCardHtml(it.i, { distance: it.d })).join('')
    + (data.items.length > RESULTS_MAX
      ? `<div class="results-more">총 ${fmt(data.items.length)}곳 중 앞 ${RESULTS_MAX}곳만 표시 — 반경을 좁히면 더 정확히 볼 수 있습니다.</div>`
      : '');
  list.scrollTop = top;
  revealResults();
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
  $('#map-geo')?.addEventListener('click', () => { const s = $('#map-region'); if (s) s.value = 'geo'; locate(); });
  $('#map-geo2')?.addEventListener('click', () => { const s = $('#map-region'); if (s) s.value = 'geo'; if (tracking) follow = true; locate(); });
  $('#geo-track')?.addEventListener('click', () => { if (tracking) stopTracking(); else startTracking(); });
  $('#radius-group')?.addEventListener('click', (ev) => {
    const b = ev.target.closest('.rbtn');
    if (!b) return;
    setRadius(Number(b.dataset.radius));
  });
  $('#map-fit')?.addEventListener('click', fitToStores);
  $('#map-search-area')?.addEventListener('click', searchThisArea);
  $('#map-zin')?.addEventListener('click', () => map && map.zoomIn());
  $('#map-zout')?.addEventListener('click', () => map && map.zoomOut());
  $('#map-empty-btn')?.addEventListener('click', () => {
    state.mapVerify = 'all';
    syncVerifyUi();
    render();
    toast('확인 전 매장(미조회 포함)을 지도에 표시합니다');
  });
  $('#results-close')?.addEventListener('click', closeResults);
  $('#results-zoom')?.addEventListener('click', () => {
    const c = results.cell;
    if (!c || !map) return;
    const b = L.latLngBounds([c.minLat, c.minLng], [c.maxLat, c.maxLng]);
    if (b.isValid() && (b.getNorth() - b.getSouth() > 1e-6 || b.getEast() - b.getWest() > 1e-6)) {
      map.fitBounds(b.pad(0.3), { maxZoom: 19 });
    } else {
      map.setView([c.lat, c.lng], Math.min(19, map.getZoom() + 2));
    }
  });

  /* 지도 아래 목록 카드 액션 (팝업 대신) */
  $('#results-list')?.addEventListener('click', async (ev) => {
    const btn = ev.target.closest('[data-act]');
    if (!btn) return;
    const card = ev.target.closest('.mcard');
    if (!card) return;
    const i = Number(card.dataset.i);
    const act = btn.dataset.act;
    if (act === 'naver' || act === 'kakao' || act === 'google' || act === 'road') return;
    ev.preventDefault();
    await runCardAction(i, act);
    if (act === 'visit') {
      scheduleRender(30);
      refreshResultsInPlace();
    }
  });

  /* 지도 크기 변화(목록 펼침/접힘) 반영 */
  const wrap = document.querySelector('.map-canvas-wrap');
  if (wrap && 'ResizeObserver' in window) {
    resizeObs = new ResizeObserver(() => { if (map) map.invalidateSize(); });
    resizeObs.observe(wrap);
  }

  subscribe((stype) => {
    if (stype === 'filter' || stype === 'imported') {
      if (stype === 'imported') buildRegionSelect();
      if (results.kind === 'hex' || results.kind === 'store') closeResults();
      if (!$('#view-map').hidden) scheduleRender(200);
    } else if (stype === 'data') {
      if (results.kind === 'hex' || results.kind === 'store') refreshResultsInPlace();
      if (!$('#view-map').hidden) scheduleRender(260);
    } else if (stype === 'verify-ui') {
      syncVerifyUi();
    }
  });
  syncVerifyUi();
  syncFieldBar();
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
    mode: lastStats.mode,
    total: lastStats.total, clusterSum: lastStats.clusterSum, singles: lastStats.singles,
    clusters: lastStats.clusters, sum: lastStats.sum, balanced: lastStats.balanced,
    hexR: lastStats.R, gridMeters: lastStats.Rm,
    radius: lastStats.radius || 0,
  } : null;
}
