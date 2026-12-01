/* 데이터 로더 — 사전 빌드된 바이너리(public/data/stores.bin.gz)를 브라우저에서 해독 */
import { db } from './db.js';

export const DING = { unknown: 0, confirmed: 1, unavailable: 2 };
export const DING_LABEL = { 0: '미확인', 1: '확인됨', 2: '확인 불가' };

/* 업체 확인(네이버지도·구글맵) 결과 — 5가지 상태 */
export const VERIFY = { none: 0, match: 1, nomatch: 2, closed: 3, review: 4 };
export const VERIFY_LABEL = {
  0: '미조회', 1: '상호·주소 일치', 2: '일치 결과 없음', 3: '폐업·이전 표시', 4: '확인 필요',
};
export const VERIFY_SHORT = { 0: '미조회', 1: '일치', 2: '결과 없음', 3: '폐업·이전', 4: '확인 필요' };
export const VERIFY_OPTIONS = [
  [0, '미조회'], [1, '상호·주소 일치'], [2, '일치 결과 없음'], [3, '폐업·이전 표시'], [4, '확인 필요'],
];
/** 지도 등록 확인 — 별도 상태 */
export const MAPREG_LABEL = { 0: '미확인', 1: '지도 등록됨', 2: '지도 미등록' };
/** 현장 운영 확인 — 별도 상태 */
export const FIELD_LABEL = { 0: '미확인', 1: '운영 중', 2: '휴업', 3: '폐업·철수' };
/** 위치 정확도 */
export const COORD_LABEL = { 0: '원본 좌표', 1: '일치 건물 좌표', 2: '현장 확인 위치' };

const MAGIC = 0x31425453; // "STB1" little-endian

function decodeStrings(bytes) {
  if (!bytes.length) return [];
  return new TextDecoder('utf-8').decode(bytes).split('\n');
}

async function readArrayBuffer(url, onProgress) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`데이터 파일을 불러오지 못했습니다 (HTTP ${res.status})`);
  const len = Number(res.headers.get('content-length')) || 0;
  if (!res.body || !len) return new Uint8Array(await res.arrayBuffer());

  const reader = res.body.getReader();
  const chunks = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    onProgress?.(Math.min(1, received / len));
  }
  const out = new Uint8Array(received);
  let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.length; }
  return out;
}

async function gunzip(bytes) {
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes; // 서버가 이미 풀어서 준 경우
  if (typeof DecompressionStream !== 'function') {
    throw new Error('이 브라우저는 압축 해제(DecompressionStream)를 지원하지 않습니다. 최신 Safari/Chrome에서 열어 주세요.');
  }
  const ds = new DecompressionStream('gzip');
  const stream = new Blob([bytes]).stream().pipeThrough(ds);
  const buf = await new Response(stream).arrayBuffer();
  return new Uint8Array(buf);
}

export function summarize(d) {
  const visited = d.visitedCount;
  return {
    total: d.count,
    visited,
    unvisited: d.count - visited,
    alipay: d.alipayCount,
    noCoord: d.noCoordCount,
    dings: d.dingCounts,
  };
}

class Dataset {
  constructor(raw) {
    this.raw = raw;
    this.count = 0;
    this.capacity = 0;
    this.gus = [];
    this.dongs = [];
    this.cats = [];
    this.memo = new Map();      // id(string) -> memo
    this.updated = new Map();   // id(string) -> timestamp
    this.addedKeys = new Set(); // 추가 매장 id
    this.verifyMetaMap = new Map(); // id(string) -> {naverBasis, naverAt, naverPlace, ...}
    this.createdMap = new Map();    // id(string) -> DingTalk 최초 등록일(ms)
    this.dingCounts = { 0: 0, 1: 0, 2: 0 };
    this.verifyCounts = { naver: [0, 0, 0, 0, 0], google: [0, 0, 0, 0, 0] };
    this.verifyAny = 0;   // 한 곳 이상 '상호·주소 일치'
    this.verifyBoth = 0;  // 양쪽 모두 일치
    this.visitedCount = 0;
    this.alipayCount = 0;
    this.zeropayCount = 0;
    this.noCoordCount = 0;
  }

  /* ---------- 기반 배열 ---------- */
  initFromBinary(bytes) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (dv.getUint32(0, true) !== MAGIC) throw new Error('데이터 형식이 올바르지 않습니다.');
    const version = dv.getUint16(4, true);
    if (version !== 1) throw new Error(`지원하지 않는 데이터 버전: ${version}`);
    const n = dv.getUint32(8, true);
    const nCats = dv.getUint32(12, true);
    const nDongs = dv.getUint32(16, true);
    const nGus = dv.getUint32(20, true);
    const bounds = { minLat: dv.getFloat32(24, true), maxLat: dv.getFloat32(28, true), minLng: dv.getFloat32(32, true), maxLng: dv.getFloat32(36, true) };
    this.builtAt = dv.getFloat64(40, true);

    const off = [];
    for (let i = 0; i < 13; i++) off.push(dv.getUint32(48 + i * 4, true));

    const base = bytes.byteOffset;
    this.count = n;
    this.capacity = n;
    this.ids = new Uint32Array(bytes.buffer, base + off[0], n);
    this.lat = new Float64Array(bytes.buffer, base + off[1], n);
    this.lng = new Float64Array(bytes.buffer, base + off[2], n);
    this.flags = new Uint8Array(bytes.buffer, base + off[3], n);
    this.catIdx = new Uint16Array(bytes.buffer, base + off[4], n);
    this.dongIdx = new Uint16Array(bytes.buffer, base + off[5], n);
    this.guIdx = new Uint8Array(bytes.buffer, base + off[6], n);
    const dongIds = new Uint32Array(bytes.buffer, base + off[7], nDongs);

    const readBlob = (idx, lenIdx) => new Uint8Array(bytes.buffer, base + off[idx]);
    this.names = decodeStrings(readBlob(8));
    this.addrs = decodeStrings(readBlob(9));
    this.cats = decodeStrings(readBlob(10));
    this.dongNames = decodeStrings(readBlob(11));
    this.gus = decodeStrings(readBlob(12));
    this.dongs = this.dongNames.map((name, i) => ({ id: dongIds[i], name, guIdx: 0 }));

    this.bounds = bounds;
    this.dingtalk = new Uint8Array(n);        // 0 미확인 / 1 확인됨 / 2 확인 불가
    for (let i = 0; i < n; i++) if (this.flags[i] & 16) this.dingtalk[i] = 1;
    this.naverState = new Uint8Array(n);      // 업체 확인(네이버) 0~4
    this.googleState = new Uint8Array(n);     // 업체 확인(구글) 0~4
    this.mapRegState = new Uint8Array(n);     // 지도 등록 확인 0~2
    this.fieldState = new Uint8Array(n);      // 현장 운영 확인 0~3
    this.coordKind = new Uint8Array(n);       // 0 원본 / 1 일치 건물 / 2 현장 확인
    this.px = null; this.py = null;           // 웹 메르카토르 정규화 좌표(지연 계산)
    this.searchKeys = new Array(n);
    this.guTotal = new Uint32Array(nGus);
    this.guVisited = new Uint32Array(nGus);
    this.dongTotal = new Uint32Array(nDongs);
    this.dongVisited = new Uint32Array(nDongs);

    // 동 → 구 매핑(첫 등장 기준)
    const dongGu = new Int16Array(nDongs).fill(-1);
    for (let i = 0; i < n; i++) {
      const d = this.dongIdx[i];
      if (dongGu[d] === -1) dongGu[d] = this.guIdx[i];
    }
    for (let i = 0; i < nDongs; i++) this.dongs[i].guIdx = dongGu[i] < 0 ? 0 : dongGu[i];

    this._buildSearchKeys(0);
    this.recount();
    this.keyIndex = null;
  }

  _buildSearchKeys(from) {
    const { names, addrs, searchKeys } = this;
    for (let i = from; i < this.count; i++) {
      searchKeys[i] = (names[i] + ' ' + addrs[i]).toLowerCase().replace(/\s+/g, '');
    }
  }

  /* ---------- 용량 확장 ---------- */
  _grow(extra = 4096) {
    const cap = this.capacity + extra;
    const copy = (Arr, src) => { const a = new Arr(cap); a.set(src); return a; };
    this.ids = copy(Uint32Array, this.ids);
    this.lat = copy(Float64Array, this.lat);
    this.lng = copy(Float64Array, this.lng);
    this.flags = copy(Uint8Array, this.flags);
    this.dingtalk = copy(Uint8Array, this.dingtalk);
    this.naverState = copy(Uint8Array, this.naverState);
    this.googleState = copy(Uint8Array, this.googleState);
    this.mapRegState = copy(Uint8Array, this.mapRegState);
    this.fieldState = copy(Uint8Array, this.fieldState);
    this.coordKind = copy(Uint8Array, this.coordKind);
    if (this.px) {
      this.px = copy(Float64Array, this.px);
      this.py = copy(Float64Array, this.py);
    }
    this.catIdx = copy(Uint16Array, this.catIdx);
    this.dongIdx = copy(Uint16Array, this.dongIdx);
    this.guIdx = copy(Uint8Array, this.guIdx);
    this.capacity = cap;
  }

  /* ---------- 접근자 ---------- */
  idOf(i) { return this.ids[i]; }
  keyOf(i) { return String(this.ids[i]); }
  nameOf(i) { return this.names[i]; }
  addrOf(i) { return this.addrs[i]; }
  isVisited(i) { return (this.flags[i] & 1) === 1; }
  hasAlipay(i) { return (this.flags[i] & 2) === 2; }
  hasZeropay(i) { return (this.flags[i] & 4) === 4; }
  hasCoord(i) { return (this.flags[i] & 8) === 8; }
  catOf(i) { return this.cats[this.catIdx[i]] || '미분류'; }
  guOf(i) { return this.gus[this.guIdx[i]] || '지역 미상'; }
  dongOf(i) { return this.dongs[this.dongIdx[i]]?.name || '동 미상'; }
  dongRec(i) { return this.dongs[this.dongIdx[i]] || null; }
  dingOf(i) { return this.dingtalk[i]; }
  memoOf(i) { return this.memo.get(this.keyOf(i)) || ''; }
  updatedOf(i) { return this.updated.get(this.keyOf(i)) || 0; }

  /* ---------- 업체 확인(네이버·구글) ---------- */
  naverOf(i) { return this.naverState[i]; }
  googleOf(i) { return this.googleState[i]; }
  mapRegOf(i) { return this.mapRegState[i]; }
  fieldOf(i) { return this.fieldState[i]; }
  coordKindOf(i) { return this.coordKind[i]; }
  verifyMeta(i) { return this.verifyMetaMap.get(this.keyOf(i)) || null; }
  /** 두 지도 중 한 곳이라도 '상호·주소 일치'인가 */
  isVerified(i) { return this.naverState[i] === 1 || this.googleState[i] === 1; }

  /** DingTalk 최초 등록일 — 한국 시간 기준 Date(ms) */
  createdOf(i) { return this.createdMap.get(this.keyOf(i)) || 0; }
  createdLabel(i) {
    const t = this.createdOf(i);
    if (!t) return '미확인';
    const d = new Date(t);
    if (Number.isNaN(d.getTime())) return '미확인';
    const f = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'numeric', day: 'numeric' });
    const parts = f.formatToParts(d).reduce((a, p) => (a[p.type] = p.value, a), {});
    if (!parts.year || !parts.month || !parts.day) return '미확인';
    return `${parts.year}년 ${parts.month}월 ${parts.day}일`;
  }

  /** 업체 확인 상태·기준·장소 정보를 한 번에 반영 */
  applyVerify(i, patch) {
    const key = this.keyOf(i);
    const prev = this.verifyMetaMap.get(key) || {};
    const meta = { ...prev };
    const oldN = this.naverState[i], oldG = this.googleState[i];
    if (patch.naverState !== undefined && patch.naverState !== null) {
      const v = Number(patch.naverState) || 0;
      if (v !== this.naverState[i]) {
        this.verifyCounts.naver[this.naverState[i]]--;
        this.verifyCounts.naver[v]++;
        this.naverState[i] = v;
      }
      if (patch.naverBasis !== undefined) meta.naverBasis = String(patch.naverBasis || '');
      if (patch.naverPlace !== undefined) meta.naverPlace = String(patch.naverPlace || '');
      if (patch.naverLink !== undefined) meta.naverLink = String(patch.naverLink || '');
      meta.naverAt = Date.now();
    }
    if (patch.googleState !== undefined && patch.googleState !== null) {
      const v = Number(patch.googleState) || 0;
      if (v !== this.googleState[i]) {
        this.verifyCounts.google[this.googleState[i]]--;
        this.verifyCounts.google[v]++;
        this.googleState[i] = v;
      }
      if (patch.googleBasis !== undefined) meta.googleBasis = String(patch.googleBasis || '');
      if (patch.googlePlace !== undefined) meta.googlePlace = String(patch.googlePlace || '');
      if (patch.googleLink !== undefined) meta.googleLink = String(patch.googleLink || '');
      meta.googleAt = Date.now();
    }
    if (patch.mapReg !== undefined && patch.mapReg !== null) this.mapRegState[i] = Number(patch.mapReg) || 0;
    if (patch.field !== undefined && patch.field !== null) this.fieldState[i] = Number(patch.field) || 0;
    if (patch.coordKind !== undefined && patch.coordKind !== null) this.coordKind[i] = Number(patch.coordKind) || 0;
    if (patch.lat && patch.lng) this.setCoord(i, Number(patch.lat), Number(patch.lng));
    if (patch.created !== undefined && patch.created !== null) {
      const t = Number(patch.created) || 0;
      if (t) this.createdMap.set(key, t); else this.createdMap.delete(key);
    }
    this.verifyMetaMap.set(key, meta);
    this.updated.set(key, Date.now());
    const oldAny = oldN === 1 || oldG === 1, newAny = this.naverState[i] === 1 || this.googleState[i] === 1;
    const oldBoth = oldN === 1 && oldG === 1, newBoth = this.naverState[i] === 1 && this.googleState[i] === 1;
    if (oldAny !== newAny) this.verifyAny += newAny ? 1 : -1;
    if (oldBoth !== newBoth) this.verifyBoth += newBoth ? 1 : -1;
  }

  setCoord(i, lat, lng) {
    this.lat[i] = lat;
    this.lng[i] = lng;
    if (lat && lng) this.flags[i] |= 8;
    if (this.px) this._projectOne(i);
  }

  /* ---------- 웹 메르카토르 정규화 좌표(지도 집계용) ---------- */
  ensureProjection() {
    if (this.px && this.px.length >= this.count) return;
    const n = this.count;
    const px = new Float64Array(n);
    const py = new Float64Array(n);
    this.px = px; this.py = py;
    for (let i = 0; i < n; i++) this._projectOne(i);
  }

  _projectOne(i) {
    const px = this.px, py = this.py;
    if (!px || i >= px.length) return;
    if (!(this.flags[i] & 8)) { px[i] = NaN; py[i] = NaN; return; }
    const lat = this.lat[i], lng = this.lng[i];
    px[i] = (lng + 180) / 360;
    const s = Math.sin((lat * Math.PI) / 180);
    py[i] = 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
  }

  /* ---------- 변경 ---------- */
  setVisited(i, value) {
    const before = this.isVisited(i);
    if (before === value) return false;
    const k = this.keyOf(i);
    this.flags[i] = value ? (this.flags[i] | 1) : (this.flags[i] & ~1);
    const ts = Date.now();
    this.updated.set(k, ts);
    // 집계 즉시 반영
    const g = this.guIdx[i], d = this.dongIdx[i];
    this.visitedCount += value ? 1 : -1;
    this.guVisited[g] += value ? 1 : -1;
    this.dongVisited[d] += value ? 1 : -1;
    return true;
  }

  setDing(i, state) {
    const prev = this.dingtalk[i];
    if (prev === state) return false;
    this.dingtalk[i] = state;
    this.dingCounts[prev] = Math.max(0, (this.dingCounts[prev] || 0) - 1);
    this.dingCounts[state] = (this.dingCounts[state] || 0) + 1;
    this.updated.set(this.keyOf(i), Date.now());
    return true;
  }

  setMemo(i, text) {
    const k = this.keyOf(i);
    const clean = String(text || '').trim();
    if (clean) this.memo.set(k, clean); else this.memo.delete(k);
    this.updated.set(k, Date.now());
    return true;
  }

  /* 추가 매장 붙이기 (단일 레코드) */
  appendStore(rec) {
    if (this.count + 1 > this.capacity) this._grow();
    const i = this.count;
    this.ids[i] = rec.idNum >>> 0;
    this.lat[i] = rec.lat || 0;
    this.lng[i] = rec.lng || 0;
    this.flags[i] = (rec.visited ? 1 : 0) | (rec.alipay ? 2 : 0) | (rec.zeropay ? 4 : 0) | (rec.lat ? 8 : 0);
    this.dingtalk[i] = rec.dingtalk || 0;
    this.catIdx[i] = this._catIndex(rec.category);    this.guIdx[i] = this._guIndex(rec.guName);
    this.dongIdx[i] = this._dongIndex(rec.dongId, rec.dongName, this.guIdx[i]);
    this.names[i] = rec.name;
    this.addrs[i] = rec.address;
    this.searchKeys[i] = (rec.name + ' ' + rec.address).toLowerCase().replace(/\s+/g, '');
    if (rec.memo) this.memo.set(String(rec.idNum), rec.memo);
    this.addedKeys.add(String(rec.idNum));
    this.count = i + 1;
    if (this.px) {
      if (i >= this.px.length) { this.px = null; this.py = null; this.ensureProjection(); }
      else this._projectOne(i);
    }
    return i;
  }

  _catIndex(name) {
    const v = String(name || '').trim() || '미분류';
    let idx = this.cats.indexOf(v);
    if (idx === -1) { idx = this.cats.length; this.cats.push(v); }
    return idx;
  }
  _guIndex(name) {
    const v = String(name || '').trim() || '지역 미상';
    let idx = this.gus.indexOf(v);
    if (idx === -1) { idx = this.gus.length; this.gus.push(v); }
    return idx;
  }
  _dongIndex(id, name, guIdx) {
    const nm = String(name || '').trim() || '동 미상';
    const did = Number(id) || 0;
    for (let i = 0; i < this.dongs.length; i++) {
      const d = this.dongs[i];
      if (d.guIdx === guIdx && d.name === nm && (!did || d.id === did)) return i;
    }
    this.dongs.push({ id: did, name: nm, guIdx });
    return this.dongs.length - 1;
  }

  /* ---------- 재집계 ---------- */
  recount() {
    const n = this.count;
    const flags = this.flags, ding = this.dingtalk, gIdx = this.guIdx, dIdx = this.dongIdx;
    const guT = new Uint32Array(this.gus.length);
    const guV = new Uint32Array(this.gus.length);
    const dT = new Uint32Array(this.dongs.length);
    const dV = new Uint32Array(this.dongs.length);
    let visited = 0, alipay = 0, zeropay = 0, noCoord = 0;
    for (let i = 0; i < n; i++) {
      const f = flags[i];
      const g = gIdx[i], d = dIdx[i];
      guT[g]++; dT[d]++;
      if (f & 1) { visited++; guV[g]++; dV[d]++; }
      if (f & 2) alipay++;
      if (f & 4) zeropay++;
      if (!(f & 8)) noCoord++;
    }
    const dc = { 0: 0, 1: 0, 2: 0 };
    const vc = { naver: [0, 0, 0, 0, 0], google: [0, 0, 0, 0, 0] };
    const nv = this.naverState, gv = this.googleState;
    let vAny = 0, vBoth = 0;
    for (let i = 0; i < n; i++) {
      dc[ding[i]]++;
      const a = nv[i], b = gv[i];
      if (a <= 4) vc.naver[a]++;
      if (b <= 4) vc.google[b]++;
      if (a === 1 || b === 1) vAny++;
      if (a === 1 && b === 1) vBoth++;
    }
    this.guTotal = guT; this.guVisited = guV;
    this.dongTotal = dT; this.dongVisited = dV;
    this.visitedCount = visited; this.alipayCount = alipay; this.zeropayCount = zeropay; this.noCoordCount = noCoord;
    this.dingCounts = dc;
    this.verifyCounts = vc;
    this.verifyAny = vAny;
    this.verifyBoth = vBoth;
  }

  /* 구/동 목록 */
  guList() { return this.gus.map((name, idx) => ({ idx, name })); }
  dongList(guIdx = -1) {
    const out = [];
    for (let i = 0; i < this.dongs.length; i++) {
      const d = this.dongs[i];
      if (guIdx >= 0 && d.guIdx !== guIdx) continue;
      if (this.dongTotal[i] === 0 && this.addedKeys.size === 0) continue;
      out.push({ idx: i, name: d.name, guIdx: d.guIdx, total: this.dongTotal[i] });
    }
    out.sort((a, b) => (a.guIdx - b.guIdx) || a.name.localeCompare(b.name, 'ko'));
    return out;
  }
}

function yieldToPaint() {
  return new Promise((r) => setTimeout(r, 0));
}

/** 데이터 + IndexedDB에 저장된 사용자 변경분을 합쳐 반환 */
export async function loadDataset({ onStage } = {}) {
  const t0 = performance.now();
  const bytes = await readArrayBuffer('data/stores.bin.gz', (p) => onStage?.('download', p));
  onStage?.('decode', 1);
  await yieldToPaint();
  const raw = await gunzip(bytes);
  const tGunzip = performance.now();

  const ds = new Dataset(raw);
  ds.initFromBinary(raw);
  const tParse = performance.now();

  // 사용자 변경분 반영
  const [overrides, added] = await Promise.all([db.allOverrides().catch(() => []), db.allAdded().catch(() => [])]);
  const byId = new Map();
  for (let i = 0; i < ds.count; i++) byId.set(String(ds.ids[i]), i);
  ds.idxById = byId;
  for (const o of overrides) {
    const i = byId.get(String(o.id));
    if (i === undefined) continue;
    if (o.visited === 1) ds.flags[i] |= 1;
    else if (o.visited === 0) ds.flags[i] &= ~1;
    if (o.dingtalk) ds.dingtalk[i] = o.dingtalk;
    if (o.memo) ds.memo.set(String(o.id), o.memo);
    if (o.updatedAt) ds.updated.set(String(o.id), o.updatedAt);
    if (o.naverState !== undefined && o.naverState !== null) ds.naverState[i] = Number(o.naverState) || 0;
    if (o.googleState !== undefined && o.googleState !== null) ds.googleState[i] = Number(o.googleState) || 0;
    if (o.mapReg !== undefined) ds.mapRegState[i] = Number(o.mapReg) || 0;
    if (o.field !== undefined) ds.fieldState[i] = Number(o.field) || 0;
    if (o.coordKind !== undefined) ds.coordKind[i] = Number(o.coordKind) || 0;
    if (o.vmeta && typeof o.vmeta === 'object') ds.verifyMetaMap.set(String(o.id), o.vmeta);
    if (o.created) ds.createdMap.set(String(o.id), Number(o.created) || 0);
    if (o.coordChanged && o.lat && o.lng) {
      ds.lat[i] = Number(o.lat); ds.lng[i] = Number(o.lng); ds.flags[i] |= 8;
    }
  }
  for (const a of added) {
    if (byId.has(String(a.id))) continue;
    const i = ds.appendStore({ ...a, idNum: a.id });
    byId.set(String(a.id), i);
    if (a.naverState) ds.naverState[i] = Number(a.naverState) || 0;
    if (a.googleState) ds.googleState[i] = Number(a.googleState) || 0;
    if (a.created) ds.createdMap.set(String(a.id), Number(a.created) || 0);
  }
  if (added.length) ds._buildSearchKeys(0);
  ds.recount();
  const tDb = performance.now();

  ds.timing = {
    total: Math.round(tDb - t0),
    download: Math.round(tGunzip - t0),
    parse: Math.round(tParse - tGunzip),
    restore: Math.round(tDb - tParse),
    bytes: bytes.byteLength,
  };
  return ds;
}
