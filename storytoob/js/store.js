/* 앱 상태 · 필터 · 변경 저장 · 내보내기 */
import { db } from './db.js';
import { stamp, downloadBlob } from './util.js';
import { VERIFY_LABEL } from './dataset.js';

export const state = {
  ds: null,
  tab: 'all',
  gu: -1,
  dong: -1,
  q: '',
  chips: new Set(),
  dingSub: 'any',
  matches: null,
  matchCount: 0,
  filterMs: 0,
  region: null,
  /** 지도 업체 확인 필터: confirmed(기본) | naver | google | both | all */
  mapVerify: 'confirmed',
  /** '이 지역에서 검색'으로 잡은 지도 경계 스냅샷 */
  area: null,
};

const listeners = new Set();
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function emit(type, detail) { for (const fn of listeners) fn(type, detail); }

export function init(ds) {
  state.ds = ds;
  state.matches = new Int32Array(Math.max(ds.count, 16));
  applyFilters();
}

/* ---------- 필터 ---------- */
export const TAB_LABEL = { all: '전체', visited: '방문 기록 있음', unvisited: '미방문 표시', dingtalk: 'DingTalk 확인' };

export function setFilter(patch) {
  Object.assign(state, patch);
  if ('gu' in patch) {
    // 구가 바뀌면 동 선택 초기화(해당 구 소속이 아니면)
    if (state.dong >= 0) {
      const d = state.ds.dongs[state.dong];
      if (!d || d.guIdx !== state.gu) state.dong = -1;
    }
  }
  applyFilters();
  emit('filter');
}

export function applyFilters() {
  const ds = state.ds;
  if (!ds) return;
  const t0 = performance.now();
  const n = ds.count;
  const { gu, dong, tab, chips, q, dingSub, area } = state;
  const matches = state.matches.length >= n ? state.matches : (state.matches = new Int32Array(n));
  const flags = ds.flags, guIdx = ds.guIdx, dongIdx = ds.dongIdx, ding = ds.dingtalk, keys = ds.searchKeys;
  const needAlipay = chips.has('alipay');
  const needCoord = chips.has('coords');
  const needMemo = chips.has('memo');
  const needChanged = chips.has('changed');
  const memo = ds.memo, updated = ds.updated;
  const memoSet = needMemo ? new Set(ds.memo.keys()) : null;
  const changedSet = needChanged ? new Set(ds.updated.keys()) : null;
  let m = 0;
  const lat = ds.lat, lng = ds.lng;
  for (let i = 0; i < n; i++) {
    if (gu >= 0 && guIdx[i] !== gu) continue;
    if (dong >= 0 && dongIdx[i] !== dong) continue;
    const f = flags[i];
    if (area) {
      if (!(f & 8)) continue;
      if (lat[i] < area.minLat || lat[i] > area.maxLat || lng[i] < area.minLng || lng[i] > area.maxLng) continue;
    }
    if (tab === 'visited' && !(f & 1)) continue;
    if (tab === 'unvisited' && (f & 1)) continue;
    if (tab === 'dingtalk') {
      const d = ding[i];
      if (!d) continue;
      if (dingSub !== 'any' && ((dingSub === 'confirmed' && d !== 1) || (dingSub === 'unavailable' && d !== 2))) continue;
    }
    if (needAlipay && !(f & 2)) continue;
    if (needCoord && !(f & 8)) continue;
    if (needMemo && !memoSet.has(String(ds.ids[i]))) continue;
    if (needChanged && !changedSet.has(String(ds.ids[i]))) continue;
    if (q && !keys[i].includes(q)) continue;
    matches[m++] = i;
  }
  state.matchCount = m;
  state.filterMs = performance.now() - t0;
}

/* ---------- 지역 현황 ---------- */
export function regionInfo() {
  const ds = state.ds;
  if (!ds) return null;
  if (state.dong >= 0) {
    const d = ds.dongs[state.dong];
    if (!d) return null;
    const total = ds.dongTotal[state.dong] || 0;
    const visited = ds.dongVisited[state.dong] || 0;
    return {
      kind: 'dong', title: `${ds.gus[d.guIdx]} · ${d.name}`,
      total, visited, unvisited: total - visited, list: [],
    };
  }
  if (state.gu >= 0) {
    const total = ds.guTotal[state.gu] || 0;
    const visited = ds.guVisited[state.gu] || 0;
    const list = [];
    for (let i = 0; i < ds.dongs.length; i++) {
      const d = ds.dongs[i];
      if (d.guIdx !== state.gu) continue;
      const t = ds.dongTotal[i] || 0;
      if (!t) continue;
      list.push({ idx: i, name: d.name, total: t, visited: ds.dongVisited[i] || 0 });
    }
    list.sort((a, b) => (a.visited / a.total) - (b.visited / b.total) || b.total - a.total);
    return {
      kind: 'gu', title: ds.gus[state.gu],
      total, visited, unvisited: total - visited, list,
    };
  }
  return null;
}

/* ---------- 변경 ---------- */
function overrideRecord(i) {
  const ds = state.ds;
  const meta = ds.verifyMeta(i) || null;
  const rec = {
    id: String(ds.ids[i]),
    visited: ds.isVisited(i) ? 1 : 0,
    dingtalk: ds.dingOf(i),
    memo: ds.memoOf(i) || '',
    updatedAt: Date.now(),
    naverState: ds.naverOf(i),
    googleState: ds.googleOf(i),
    mapReg: ds.mapRegOf(i),
    field: ds.fieldOf(i),
    coordKind: ds.coordKindOf(i),
  };
  if (meta) rec.vmeta = meta;
  const created = ds.createdOf(i);
  if (created) rec.created = created;
  return rec;
}

async function persist(rec) {
  const el = document.getElementById('save-state');
  el?.classList.add('is-saving');
  try {
    await db.putOverride(rec);
    el?.classList.remove('is-error');
  } catch (e) {
    console.error('저장 실패', e);
    el?.classList.add('is-error');
    emit('save-error', e);
  } finally {
    setTimeout(() => el?.classList.remove('is-saving'), 240);
  }
}

export function toggleVisited(i) {
  const ds = state.ds;
  const next = !ds.isVisited(i);
  if (!ds.setVisited(i, next)) return next;
  persist(overrideRecord(i));
  const tabFiltered = state.tab === 'visited' || state.tab === 'unvisited' || state.chips.has('changed');
  if (tabFiltered) applyFilters();
  emit('data', i);
  return next;
}

export function setDing(i, value) {
  const ds = state.ds;
  if (!ds.setDing(i, value)) return;
  persist(overrideRecord(i));
  if (state.tab === 'dingtalk' || state.chips.has('changed')) applyFilters();
  emit('data', i);
}

export function setMemo(i, text) {
  const ds = state.ds;
  ds.setMemo(i, text);
  persist(overrideRecord(i));
  if (state.chips.has('memo') || state.chips.has('changed')) applyFilters();
  emit('data', i);
}

/** 업체 확인(네이버·구글) · 지도 등록 · 현장 운영 · 위치 정확도 저장 */
export function setVerify(i, patch) {
  const ds = state.ds;
  ds.applyVerify(i, patch);
  const rec = overrideRecord(i);
  if (patch.lat && patch.lng) { rec.coordChanged = 1; rec.lat = Number(patch.lat); rec.lng = Number(patch.lng); }
  persist(rec);
  if (state.chips.has('changed')) applyFilters();
  emit('data', i);
}

/** 지도 경계 스냅샷을 목록 필터로 적용(이 지역에서 검색) */
export function setArea(area) {
  state.area = area || null;
  applyFilters();
  emit('filter');
}

export function markAdded() {
  emit('imported');
}

/* ---------- CSV 내보내기 ---------- */
function csvCell(v) {
  const s = v == null ? '' : String(v);
  if (s === '') return '';
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

let exporting = false;
export async function exportCsv(onProgress) {
  if (exporting) return null;
  exporting = true;
  const ds = state.ds;
  const HEAD = 'id,name,address,lat,lng,category,alipay,zeropay,visited,dong_id,dong_name,gu_name,dingtalk,dingtalk_label,memo,updated_at,'
    + 'naver_status,naver_label,naver_basis,naver_checked_at,naver_place,naver_link,'
    + 'google_status,google_label,google_basis,google_checked_at,google_place,google_link,'
    + 'map_reg,field_ops,coord_kind,dingtalk_created';
  const parts = ['\ufeff' + HEAD + '\r\n'];
  let chunk = [];
  let chunkSize = 0;
  const total = ds.count;
  try {
    for (let i = 0; i < total; i++) {
      const dong = ds.dongRec(i);
      const key = String(ds.ids[i]);
      const upd = ds.updated.get(key);
      const vm = ds.verifyMeta(i) || {};
      const iso = (t) => (t ? new Date(t).toISOString() : '');
      const line = [
        ds.ids[i], csvCell(ds.names[i]), csvCell(ds.addrs[i]),
        ds.lat[i] ? String(ds.lat[i]) : '', ds.lng[i] ? String(ds.lng[i]) : '',
        csvCell(ds.catOf(i)), ds.hasAlipay(i) ? 1 : 0, ds.hasZeropay(i) ? 1 : 0, ds.isVisited(i) ? 1 : 0,
        dong ? dong.id : '', csvCell(dong ? dong.name : ''), csvCell(ds.guOf(i)),
        ds.dingOf(i), ['미확인', '확인됨', '확인 불가'][ds.dingOf(i)],
        csvCell(ds.memoOf(i)), upd ? new Date(upd).toISOString() : '',
        ds.naverOf(i), VERIFY_LABEL[ds.naverOf(i)] || '', csvCell(vm.naverBasis || ''), iso(vm.naverAt), csvCell(vm.naverPlace || ''), csvCell(vm.naverLink || ''),
        ds.googleOf(i), VERIFY_LABEL[ds.googleOf(i)] || '', csvCell(vm.googleBasis || ''), iso(vm.googleAt), csvCell(vm.googlePlace || ''), csvCell(vm.googleLink || ''),
        ds.mapRegOf(i), ds.fieldOf(i), ds.coordKindOf(i), ds.createdOf(i) ? new Date(ds.createdOf(i)).toISOString() : '',
      ].join(',') + '\r\n';
      chunk.push(line);
      chunkSize += line.length;
      if (chunk.length >= 5000 || chunkSize > 2_000_000) {
        parts.push(chunk.join(''));
        chunk = []; chunkSize = 0;
        onProgress?.((i + 1) / total);
        if ((i & 32767) === 0) await new Promise((r) => setTimeout(r, 0));
      }
    }
    if (chunk.length) parts.push(chunk.join(''));
    const blob = new Blob(parts, { type: 'text/csv;charset=utf-8' });
    const s = stamp();
    const name = `storytoob_stores_${s.date}_${s.time}.csv`;
    downloadBlob(blob, name);
    return { name, size: blob.size, rows: total };
  } finally {
    exporting = false;
  }
}

/* ---------- Excel(XLSX) 백업 — 현재 목록 ---------- */
const HEAD_COLS = [
  'id', 'name', 'address', 'lat', 'lng', 'category', 'alipay', 'zeropay', 'visited',
  'dong_id', 'dong_name', 'gu_name', 'dingtalk', 'dingtalk_label', 'memo', 'updated_at',
  'naver_status', 'naver_label', 'naver_basis', 'naver_checked_at', 'naver_place', 'naver_link',
  'google_status', 'google_label', 'google_basis', 'google_checked_at', 'google_place', 'google_link',
  'map_reg', 'field_ops', 'coord_kind', 'dingtalk_created',
];

function rowOf(ds, i) {
  const dong = ds.dongRec(i);
  const key = String(ds.ids[i]);
  const vm = ds.verifyMeta(i) || {};
  const iso = (t) => (t ? new Date(t).toISOString() : '');
  return [
    ds.ids[i], ds.names[i], ds.addrs[i],
    ds.lat[i] || null, ds.lng[i] || null,
    ds.catOf(i), ds.hasAlipay(i) ? 1 : 0, ds.hasZeropay(i) ? 1 : 0, ds.isVisited(i) ? 1 : 0,
    dong ? dong.id : '', dong ? dong.name : '', ds.guOf(i),
    ds.dingOf(i), ['미확인', '확인됨', '확인 불가'][ds.dingOf(i)],
    ds.memoOf(i), ds.updated.get(key) ? new Date(ds.updated.get(key)) : '',
    ds.naverOf(i), VERIFY_LABEL[ds.naverOf(i)] || '', vm.naverBasis || '', iso(vm.naverAt), vm.naverPlace || '', vm.naverLink || '',
    ds.googleOf(i), VERIFY_LABEL[ds.googleOf(i)] || '', vm.googleBasis || '', iso(vm.googleAt), vm.googlePlace || '', vm.googleLink || '',
    ds.mapRegOf(i), ds.fieldOf(i), ds.coordKindOf(i), ds.createdOf(i) ? new Date(ds.createdOf(i)) : '',
  ];
}

let xlsxBusy = false;
export async function exportXlsx(maxRows = 30000, onProgress) {
  if (xlsxBusy) return null;
  if (!window.XLSX) throw new Error('엑셀 모듈을 불러오지 못했습니다.');
  xlsxBusy = true;
  const ds = state.ds;
  try {
    const n = Math.min(state.matchCount, maxRows);
    const aoa = [HEAD_COLS];
    for (let k = 0; k < n; k++) {
      aoa.push(rowOf(ds, state.matches[k]));
      if ((k & 8191) === 0) {
        onProgress?.(k / Math.max(1, n));
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = HEAD_COLS.map((h) => ({ wch: /name|address|category|basis|memo/.test(h) ? 34 : 14 }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '매장');
    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const s = stamp();
    const name = `storytoob_stores_${s.date}_${s.time}.xlsx`;
    downloadBlob(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name);
    return { name, rows: n, limit: maxRows, truncated: state.matchCount > n };
  } finally {
    xlsxBusy = false;
  }
}

export function statsNow() {
  const ds = state.ds;
  const nv = ds.verifyCounts.naver, gv = ds.verifyCounts.google;
  return {
    total: ds.count,
    visited: ds.visitedCount,
    unvisited: ds.count - ds.visitedCount,
    ding: ds.dingCounts[1] || 0,
    dingUnknown: ds.dingCounts[0] || 0,
    dingUnavailable: ds.dingCounts[2] || 0,
    alipay: ds.alipayCount,
    noCoord: ds.noCoordCount,
    memo: ds.memo.size,
    changed: ds.updated.size,
    added: ds.addedKeys.size,
    naverChecked: ds.count - (nv[0] || 0),
    naverMatch: nv[1] || 0,
    googleChecked: ds.count - (gv[0] || 0),
    googleMatch: gv[1] || 0,
    verifyBoth: ds.verifyBoth,
    verifyAny: ds.verifyAny,
    unverified: ds.count - ds.verifyAny,
  };
}

