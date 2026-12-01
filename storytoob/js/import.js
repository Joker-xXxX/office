/* 매장 파일 추가 — CSV/XLSX 업로드 · 중복 없는 병합 · DingTalk 대조 */
import { state, applyFilters, emit } from './store.js';
import { db } from './db.js';
import { $, fmt, escapeHtml, toast, stamp } from './util.js';

const ALIASES = {
  id: ['id', 'storeid', '매장id', '매장코드', '코드', 'no', '번호'],
  name: ['name', 'storename', '매장명', '상호명', '상호', '가맹점명', '점포명'],
  address: ['address', 'addr', '주소', '도로명주소', '소재지', '지번주소'],
  lat: ['lat', 'latitude', '위도', 'y'],
  lng: ['lng', 'lon', 'long', 'longitude', '경도', 'x'],
  category: ['category', '업종', '업태', '분류', '카테고리'],
  alipay: ['alipay', '알리페이', 'alipayyn'],
  zeropay: ['zeropay', '제로페이', 'zeropayyn'],
  visited: ['visited', '방문', '방문여부', '방문완료', '방문상태'],
  dingtalk: ['dingtalk', 'dingtalkstatus', '딩톡', '딩톡상태', '확인상태', 'dingtalk확인'],
  memo: ['memo', 'note', '비고', '메모', '특이사항'],
  dongName: ['dongname', '동', '동명', '행정동'],
  guName: ['guname', '구', '시군구', '구명'],
  dongId: ['dongid', '동id', '동코드'],
  naverState: ['naver', 'naverstatus', '네이버', '네이버상태', '네이버지도', '네이버확인', 'naververify'],
  googleState: ['google', 'googlestatus', '구글', '구글상태', '구글맵', '구글확인', 'googleverify'],
  basis: ['basis', '확인기준', '확인메모', '기준'],
  naverPlace: ['naverplace', '네이버장소id', '네이버링크'],
  googlePlace: ['googleplace', '구글장소id', '구글링크'],
  mapReg: ['mapreg', '지도등록', '지도등록확인', '지도등록여부'],
  field: ['field', '현장운영', '현장확인', '운영상태'],
  createdAt: ['createdat', 'created', '최초등록일', '등록일', '최초등록', '등록일자', 'dingtalk등록일'],
};

const normHeader = (h) => String(h ?? '').toLowerCase().replace(/[\s_\-()]/g, '');

function buildHeaderMap(headerRow) {
  const map = {};
  headerRow.forEach((h, idx) => {
    const key = normHeader(h);
    if (!key) return;
    for (const [field, aliases] of Object.entries(ALIASES)) {
      if (map[field] !== undefined) continue;
      if (aliases.includes(key)) { map[field] = idx; return; }
      // 부분 일치(예: "방문여부(1/0)")
      if (key.length > 2 && aliases.some((a) => a.length > 2 && key.startsWith(a))) { map[field] = idx; }
    }
  });
  return map;
}

function parseBool(v) {
  if (v === null || v === undefined) return null;
  const s = String(v).trim().toLowerCase();
  if (s === '') return null;
  if (['1', 'y', 'yes', 'true', 'o', '완료', '방문', '방문완료', 'checked', 'ok', '확인'].includes(s)) return 1;
  if (['0', 'n', 'no', 'false', 'x', '미방문', '미완료'].includes(s)) return 0;
  return null;
}

function parseDing(v) {
  if (v === null || v === undefined) return null;
  const s = String(v).trim().toLowerCase();
  if (s === '') return null;
  if (['1', 'y', 'yes', 'true', 'o', '확인', '확인됨', 'checked', 'ok', 'dingtalk'].includes(s)) return 1;
  if (['2', '불가', '확인불가', '확인 불가', 'x', 'n', 'no', 'impossible', 'unavailable', '미가입', '없음', '폐업'].includes(s)) return 2;
  if (['0', '미확인', 'unknown', '대기', '-'].includes(s)) return 0;
  return null;
}

function parseVerify(v) {
  if (v === null || v === undefined) return null;
  const s = String(v).trim().toLowerCase().replace(/[\s·._-]/g, '');
  if (s === '') return null;
  if (['1', '일치', '상호주소일치', 'match', 'matched', '확인됨', 'ok'].includes(s)) return 1;
  if (['2', '결과없음', '일치결과없음', 'nomatch', '없음', '미등록', '표시없음'].includes(s)) return 2;
  if (['3', '폐업', '이전', '폐업이전', 'closed', 'closedpermanently'].includes(s)) return 3;
  if (['4', '확인필요', 'review', '재확인', '보류'].includes(s)) return 4;
  if (['0', '미조회', 'none', 'unknown', '대기', '-'].includes(s)) return 0;
  return null;
}

/** '2025-03-05' · '2025.3.5' · '2025년 3월 5일' → 한국 시간 자정(ms). 불완전하면 null */
function parseCreatedDate(v) {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (!s) return null;
  const m = s.match(/(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})/);
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const utc = Date.UTC(y, mo - 1, d) - 9 * 3600 * 1000; // 한국 시간 자정
  const check = new Date(utc + 9 * 3600 * 1000);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  return utc;
}

function decodeText(buf) {
  const bytes = new Uint8Array(buf);
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(bytes.subarray(3));
  }
  const utf8 = new TextDecoder('utf-8').decode(bytes);
  if (utf8.includes('\uFFFD')) {
    try { return new TextDecoder('euc-kr').decode(bytes); } catch { /* keep utf8 */ }
  }
  return utf8;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else q = false;
      } else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\r') { /* ignore */ }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => String(c).trim() !== ''));
}

async function readFileRows(file) {
  const buf = await file.arrayBuffer();
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    if (!window.XLSX) throw new Error('엑셀 처리 모듈을 불러오지 못했습니다. 페이지를 새로고침해 주세요.');
    const wb = XLSX.read(buf, { type: 'array' });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    if (!sheet) throw new Error('시트를 찾지 못했습니다.');
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '' });
    return rows.filter((r) => r.some((c) => String(c ?? '').trim() !== ''));
  }
  return parseCsv(decodeText(buf));
}

function findHeader(rows) {
  for (let r = 0; r < Math.min(rows.length, 12); r++) {
    const map = buildHeaderMap(rows[r]);
    if (map.name !== undefined || (map.id !== undefined && map.address !== undefined)) return { index: r, map };
  }
  return null;
}

const normKey = (name, addr) => `${name ?? ''} ${addr ?? ''}`.toLowerCase().replace(/\s+/g, '');

function ensureKeyIndex(ds) {
  if (ds.keyIndex) return ds.keyIndex;
  const m = new Map();
  for (let i = 0; i < ds.count; i++) {
    const k = ds.searchKeys[i];
    if (k && !m.has(k)) m.set(k, i);
  }
  ds.keyIndex = m;
  return m;
}

const normOne = (v) => String(v ?? '').toLowerCase().replace(/\s+/g, '');

/** 애매한 후보 탐색용 색인(상호 / 주소) — 필요할 때 1회만 만든다 */
function ensureSideIndexes(ds) {
  if (ds.nameIndex) return ds;
  const byName = new Map();
  const byAddr = new Map();
  for (let i = 0; i < ds.count; i++) {
    const n = normOne(ds.names[i]);
    if (n) {
      const a = byName.get(n);
      if (!a) byName.set(n, [i]); else if (a.length < 5) a.push(i);
    }
    const ad = normOne(ds.addrs[i]);
    if (ad) {
      const a = byAddr.get(ad);
      if (!a) byAddr.set(ad, [i]); else if (a.length < 5) a.push(i);
    }
  }
  ds.nameIndex = byName;
  ds.addrIndex = byAddr;
  return ds;
}

function nextIdBase(ds) {
  if (ds.nextId) return ds.nextId;
  let max = 0;
  for (let i = 0; i < ds.count; i++) {
    const id = ds.ids[i];
    if (id > max) max = id;
  }
  ds.nextId = max + 1;
  return ds.nextId;
}

/** 업로드 결과를 데이터에 반영 */
async function mergeRows(rows, header, file) {
  const ds = state.ds;
  const { index, map } = header;
  const keyIndex = ensureKeyIndex(ds);
  ensureSideIndexes(ds);
  const result = {
    fileName: file.name, added: 0, updated: 0, same: 0, skipped: 0,
    addedNames: [], updatedNames: [], addedRecords: [], overrides: [],
    newDing: 0, newVisited: 0, newVerify: 0, createdSet: 0,
    ambiguous: [], matchedById: 0, matchedByNameAddr: 0,
  };
  const get = (row, field) => (map[field] === undefined ? undefined : String(row[map[field]] ?? '').trim());

  for (let r = index + 1; r < rows.length; r++) {
    const row = rows[r];
    const name = get(row, 'name');
    const addr = get(row, 'address');
    const rawId = get(row, 'id');
    if (!name && !addr) { result.skipped++; continue; }

    const idNum = rawId && /^\d+$/.test(rawId) ? Number(rawId) : null;
    let i = idNum !== null ? ds.idxById.get(String(idNum)) : undefined;
    let matchedBy = i !== undefined ? 'id' : null;
    if (i !== undefined) result.matchedById++;
    if (i === undefined && name && addr) {
      const k = normKey(name, addr);
      const found = keyIndex.get(k);
      if (found !== undefined) { i = found; matchedBy = 'name+addr'; result.matchedByNameAddr++; }
    }
    // 애매한 후보: 상호만 같거나 주소만 같은 매장 — 새로 추가하지 않고 검토 대상으로
    if (i === undefined) {
      const cands = new Set();
      const byName = name ? ds.nameIndex.get(normOne(name)) : null;
      const byAddr = addr ? ds.addrIndex.get(normOne(addr)) : null;
      for (const c of byName || []) cands.add(c);
      for (const c of byAddr || []) cands.add(c);
      if (cands.size) {
        const list = [...cands].slice(0, 5).map((c) => ({
          id: String(ds.ids[c]), name: ds.nameOf(c), addr: ds.addrOf(c),
        }));
        result.ambiguous.push({ id: rawId || '', name, addr, candidates: list });
        continue;
      }
    }
    if (i === undefined && !name) { result.skipped++; continue; }

    const visited = parseBool(get(row, 'visited'));
    const ding = parseDing(get(row, 'dingtalk'));
    const alipay = parseBool(get(row, 'alipay'));
    const zeropay = parseBool(get(row, 'zeropay'));
    const memo = get(row, 'memo');
    const category = get(row, 'category');
    const naverState = parseVerify(get(row, 'naverState'));
    const googleState = parseVerify(get(row, 'googleState'));
    const basis = get(row, 'basis') || '';
    const naverPlace = get(row, 'naverPlace') || '';
    const googlePlace = get(row, 'googlePlace') || '';
    const mapRegRaw = get(row, 'mapReg');
    const fieldRaw = get(row, 'field');
    const createdAt = parseCreatedDate(get(row, 'createdAt'));
    const latRaw = get(row, 'lat');
    const lngRaw = get(row, 'lng');
    const lat = latRaw && !Number.isNaN(Number(latRaw)) ? Number(latRaw) : null;
    const lng = lngRaw && !Number.isNaN(Number(lngRaw)) ? Number(lngRaw) : null;

    if (i !== undefined) {
      let changed = false;
      if (visited !== null && ds.isVisited(i) !== !!visited) { ds.setVisited(i, !!visited); changed = true; if (visited) result.newVisited++; }
      if (ding !== null && ds.dingOf(i) !== ding) { ds.setDing(i, ding); changed = true; result.newDing++; }
      if (memo !== undefined && memo !== ds.memoOf(i)) { ds.setMemo(i, memo); changed = true; }
      if (alipay !== null) {
        const has = ds.hasAlipay(i);
        if (has !== !!alipay) { ds.flags[i] = alipay ? (ds.flags[i] | 2) : (ds.flags[i] & ~2); changed = true; }
      }
      if (zeropay !== null) {
        const has = ds.hasZeropay(i);
        if (has !== !!zeropay) { ds.flags[i] = zeropay ? (ds.flags[i] | 4) : (ds.flags[i] & ~4); changed = true; }
      }
      if (category && category !== ds.catOf(i)) { ds.catIdx[i] = ds._catIndex(category); changed = true; }
      if (naverState !== null || googleState !== null) {
        const before = `${ds.naverOf(i)}/${ds.googleOf(i)}`;
        const patch = {};
        if (naverState !== null) patch.naverState = naverState;
        if (googleState !== null) patch.googleState = googleState;
        if (basis) { patch.naverBasis = basis; patch.googleBasis = basis; }
        if (naverPlace) patch.naverPlace = naverPlace;
        if (googlePlace) patch.googlePlace = googlePlace;
        ds.applyVerify(i, patch);
        if (`${ds.naverOf(i)}/${ds.googleOf(i)}` !== before) { changed = true; result.newVerify++; }
      }
      if (mapRegRaw !== undefined && /^[0-2]$/.test(mapRegRaw)) ds.mapRegState[i] = Number(mapRegRaw), changed = true;
      if (fieldRaw !== undefined && /^[0-3]$/.test(fieldRaw)) ds.fieldState[i] = Number(fieldRaw), changed = true;
      if (createdAt) { ds.createdMap.set(String(ds.ids[i]), createdAt); result.createdSet++; changed = true; }
      if (lat !== null && lng !== null && lat && lng) {
        const near = Math.abs(ds.lat[i] - lat) < 1e-6 && Math.abs(ds.lng[i] - lng) < 1e-6;
        if (!near) { ds.setCoord(i, lat, lng); changed = true; }
      }
      if (changed) {
        result.updated++;
        if (result.updatedNames.length < 6) result.updatedNames.push({ name: ds.nameOf(i), by: matchedBy });
        const rec = {
          id: String(ds.ids[i]), visited: ds.isVisited(i) ? 1 : 0, dingtalk: ds.dingOf(i),
          memo: ds.memoOf(i) || '', updatedAt: Date.now(),
          naverState: ds.naverOf(i), googleState: ds.googleOf(i),
          mapReg: ds.mapRegOf(i), field: ds.fieldOf(i), coordKind: ds.coordKindOf(i),
        };
        const vm = ds.verifyMeta(i);
        if (vm) rec.vmeta = vm;
        const created = ds.createdOf(i);
        if (created) rec.created = created;
        if (lat !== null && lng !== null && lat && lng) { rec.coordChanged = 1; rec.lat = ds.lat[i]; rec.lng = ds.lng[i]; }
        result.overrides.push(rec);
        ds.updated.set(String(ds.ids[i]), Date.now());
      } else {
        result.same++;
      }
      continue;
    }

    // 신규 추가
    const newId = idNum !== null ? idNum : nextIdBase(ds);
    if (idNum === null) ds.nextId = newId + 1;
    const rec = {
      id: newId,
      idNum: newId,
      name: name || `(이름 없음) ${newId}`,
      address: addr,
      lat: lat || 0,
      lng: lng || 0,
      category: category || '미분류',
      alipay: alipay === 1,
      zeropay: zeropay === 1,
      visited: visited === 1,
      dingtalk: ding || 0,
      memo: memo || '',
      dongName: get(row, 'dongName') || '동 미상',
      guName: get(row, 'guName') || '지역 미상',
      dongId: Number(get(row, 'dongId')) || 0,
      naverState: naverState || 0,
      googleState: googleState || 0,
      created: createdAt || 0,
      addedAt: Date.now(),
      source: file.name,
    };
    const i2 = ds.appendStore(rec);
    if (rec.naverState) ds.naverState[i2] = rec.naverState;
    if (rec.googleState) ds.googleState[i2] = rec.googleState;
    if (rec.created) ds.createdMap.set(String(newId), rec.created);
    if (basis) ds.verifyMetaMap.set(String(newId), { naverBasis: basis, googleBasis: basis, naverAt: Date.now(), googleAt: Date.now() });
    ds.idxById.set(String(newId), i2);
    keyIndex.set(ds.searchKeys[i2], i2);
    result.added++;
    if (result.addedNames.length < 6) result.addedNames.push(name || `#${newId}`);
    result.addedRecords.push(rec);
    if (rec.visited) result.newVisited++;
    if (rec.dingtalk) result.newDing++;
    if (rec.naverState || rec.googleState) result.newVerify++;
    if (createdAt) result.createdSet++;
  }

  ds.recount();
  applyFilters();

  // 영구 저장
  try {
    if (result.overrides.length) await db.putOverrides(result.overrides);
    if (result.addedRecords.length) await db.putAdded(result.addedRecords);
    await db.addLog({
      at: Date.now(), fileName: file.name, added: result.added, updated: result.updated,
      same: result.same, skipped: result.skipped, ambiguous: result.ambiguous.length,
    });
  } catch (e) {
    console.error('병합 저장 실패', e);
    toast('결과 저장 중 문제가 발생했습니다. 화면에는 반영되었습니다.');
  }

  emit('imported');
  return result;
}

function renderResult(result) {
  const box = $('#import-result');
  box.hidden = false;
  const listHtml = (title, items) => items.length
    ? `<div class="result-list"><strong>${title}</strong><ul>${items.map((t) => `<li>${escapeHtml(typeof t === 'string' ? t : `${t.name} · ${t.by === 'id' ? 'id 일치' : '매장명+주소 일치'}`)}</li>`).join('')}</ul></div>`
    : '';
  box.innerHTML = `
    <div class="result-grid">
      <div class="result-cell added"><span>신규 추가</span><b>${fmt(result.added)}</b></div>
      <div class="result-cell updated"><span>업데이트</span><b>${fmt(result.updated)}</b></div>
      <div class="result-cell same"><span>중복(변경 없음)</span><b>${fmt(result.same)}</b></div>
      <div class="result-cell skipped"><span>건너뜀</span><b>${fmt(result.skipped)}</b></div>
    </div>
    <p class="result-list"><strong>${escapeHtml(result.fileName)}</strong> · ID 일치 ${fmt(result.matchedById)}건 · 상호+주소 일치 ${fmt(result.matchedByNameAddr)}건 · DingTalk 반영 ${fmt(result.newDing)}건 · 업체 확인 반영 ${fmt(result.newVerify)}건 · 최초 등록일 ${fmt(result.createdSet)}건</p>
    ${listHtml('신규 추가 예시', result.addedNames)}
    ${listHtml('업데이트 예시', result.updatedNames)}
    ${result.ambiguous.length ? `<div class="result-list ambiguous"><strong>검토 대상(애매한 후보) ${fmt(result.ambiguous.length)}건</strong>
      <p>상호만 같거나 주소만 같아 자동 병합하지 않았습니다. 아래 후보를 확인해 주세요.</p>
      <ul>${result.ambiguous.slice(0, 20).map((a) => `<li><b>${escapeHtml(a.name || '(이름 없음)')}</b> · ${escapeHtml(a.addr || '주소 없음')} → 후보 ${a.candidates.map((c) => `#${escapeHtml(c.id)} ${escapeHtml(c.name)}`).join(', ')}</li>`).join('')}</ul></div>` : ''}`;
}

export async function handleFiles(fileList) {
  const ds = state.ds;
  const file = fileList?.[0];
  if (!file) return;
  if (!/\.(csv|xlsx|xls)$/i.test(file.name)) {
    toast('CSV 또는 XLSX 파일만 올릴 수 있습니다.');
    return;
  }
  if (file.size > 50 * 1024 * 1024) {
    toast('50MB 이하 파일만 올릴 수 있습니다.');
    return;
  }
  const drop = $('#drop');
  drop.classList.add('is-busy');
  const t0 = performance.now();
  try {
    const rows = await readFileRows(file);
    if (!rows.length) throw new Error('파일이 비어 있습니다.');
    const header = findHeader(rows);
    if (!header) throw new Error('매장명(name) 또는 주소(address) 열을 찾지 못했습니다. 첫 줄 머리글을 확인해 주세요.');
    const result = await mergeRows(rows, header, file);
    renderResult(result);
    document.dispatchEvent(new CustomEvent('storytoob:imported', { detail: result }));
    toast(`반영 완료 · 신규 ${fmt(result.added)} · 업데이트 ${fmt(result.updated)} (${((performance.now() - t0) / 1000).toFixed(1)}초)`);
    refreshLog();
  } catch (e) {
    console.error(e);
    const box = $('#import-result');
    box.hidden = false;
    box.innerHTML = `<p class="result-list" style="color:#b42318"><strong>파일을 처리하지 못했습니다.</strong><br>${escapeHtml(e.message || e)}</p>`;
    toast('파일을 처리하지 못했습니다.');
  } finally {
    drop.classList.remove('is-busy');
    const input = $('#file');
    if (input) input.value = '';
  }
  void ds;
}

export async function refreshLog() {
  const box = $('#import-log');
  if (!box) return;
  const logs = await db.allLogs().catch(() => []);
  if (!logs.length) {
    box.innerHTML = '<p class="muted">아직 반영한 파일이 없습니다.</p>';
    return;
  }
  box.innerHTML = logs.map((l) => {
    const t = new Date(l.at);
    return `<div class="log-item">
      <span class="log-when">${stamp(t).label}</span>
      <span class="log-body">${escapeHtml(l.fileName)} — 신규 ${fmt(l.added)} · 업데이트 ${fmt(l.updated)} · 중복 ${fmt(l.same)} · 건너뜀 ${fmt(l.skipped)}${l.ambiguous ? ` · 애매 후보 ${fmt(l.ambiguous)}` : ''}</span>
    </div>`;
  }).join('');
}

export function bindImport() {
  const drop = $('#drop');
  const input = $('#file');
  drop.addEventListener('click', () => input.click());
  drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
  input.addEventListener('change', () => handleFiles(input.files));
  ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('is-over'); }));
  ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('is-over'); }));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    const files = e.dataTransfer?.files;
    if (files?.length) handleFiles(files);
  });
  $('#import-base-count').textContent = fmt(state.ds.count);
  refreshLog();
}

