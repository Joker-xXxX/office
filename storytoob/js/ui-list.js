/* 매장 목록 — 가상 스크롤 */
import { state, subscribe, setFilter, toggleVisited, setDing, setMemo, setVerify, regionInfo } from './store.js';
import {
  DING_LABEL, VERIFY_SHORT, VERIFY_OPTIONS, MAPREG_LABEL, FIELD_LABEL, COORD_LABEL,
} from './dataset.js';
import {
  $, escapeHtml, fmt, pct, copyText, toast, naverUrl, kakaoUrl, googleUrl, roadviewUrl,
} from './util.js';

const ROW_GAP = 8;
const OVERSCAN = 6;

let rowH = 132;
let rendered = new Map();
let rafPending = false;
let bound = false;
let memoIndex = -1;
let verifyIndex = -1;
let geoFix = null;

const el = {};

function els() {
  if (el.list) return el;
  el.list = $('#vlist');
  el.sizer = $('#vlist-sizer');
  el.rows = $('#vlist-rows');
  el.empty = $('#vlist-empty');
  el.count = $('#list-count');
  el.timing = $('#list-timing');
  return el;
}

const VCLS = ['v-none', 'v-match', 'v-nomatch', 'v-closed', 'v-review'];

function badge(label, st) {
  return `<span class="vbadge ${VCLS[st] || 'v-none'}">${escapeHtml(label)} ${escapeHtml(VERIFY_SHORT[st] || '미조회')}</span>`;
}

function cardHtml(i) {
  const ds = state.ds;
  const key = String(ds.ids[i]);
  const visited = ds.isVisited(i);
  const ding = ds.dingOf(i);
  const memo = ds.memoOf(i);
  const name = ds.nameOf(i);
  const addr = ds.addrOf(i);
  const lat = ds.lat[i], lng = ds.lng[i];
  const tags = [];
  tags.push(visited
    ? '<span class="tag tag-visit">방문완료</span>'
    : '<span class="tag tag-unvisit">미방문</span>');
  if (ding === 1) tags.push('<span class="tag tag-ding">DingTalk 확인</span>');
  if (ding === 2) tags.push('<span class="tag tag-ding-no">확인 불가</span>');
  if (ds.hasAlipay(i)) tags.push('<span class="tag tag-alipay">알리페이</span>');
  if (memo) tags.push('<span class="tag tag-memo">메모</span>');

  const dingOpts = [0, 1, 2].map((v) =>
    `<option value="${v}"${v === ding ? ' selected' : ''}>${DING_LABEL[v]}</option>`).join('');
  const created = ds.createdLabel(i);

  return `<div class="mcard${visited ? ' is-visited' : ''}" data-i="${i}" data-key="${escapeHtml(key)}">
    <div class="mcard-top">
      <span class="mcard-name" title="${escapeHtml(name)}">${escapeHtml(name)}</span>
      <span class="mcard-id">#${escapeHtml(key)}</span>
    </div>
    <div class="mcard-addr" title="${escapeHtml(addr)}">${escapeHtml(addr || '주소 정보 없음')}</div>
    <div class="mcard-meta">
      <span>${escapeHtml(ds.guOf(i))}</span><span class="sep">·</span>
      <span>${escapeHtml(ds.dongOf(i))}</span><span class="sep">·</span>
      <span class="mcard-cat" style="overflow:hidden;text-overflow:ellipsis">${escapeHtml(ds.catOf(i))}</span>
      <span class="mcard-tags">${tags.join('')}</span>
    </div>
    <div class="vrow">
      ${badge('네이버', ds.naverOf(i))}
      ${badge('구글', ds.googleOf(i))}
      <span class="vcreated">등록 ${escapeHtml(created)}</span>
      <button class="abtn vbtn" data-act="verify">업체 확인</button>
    </div>
    <div class="mcard-actions">
      <button class="abtn" data-act="copy-name" title="매장명 복사">이름 복사</button>
      <button class="abtn" data-act="copy-addr" title="주소 복사">주소 복사</button>
      <a class="abtn" data-act="naver" href="${escapeHtml(naverUrl(name, addr, lat, lng))}" target="_blank" rel="noopener">네이버지도</a>
      <a class="abtn" data-act="google" href="${escapeHtml(googleUrl(name, addr, lat, lng))}" target="_blank" rel="noopener">구글맵</a>
      <a class="abtn" data-act="kakao" href="${escapeHtml(kakaoUrl(name, addr, lat, lng))}" target="_blank" rel="noopener">카카오 길찾기</a>
      <a class="abtn" data-act="road" href="${escapeHtml(roadviewUrl(name, addr, lat, lng))}" target="_blank" rel="noopener">로드뷰</a>
      <span class="spacer"></span>
      <button class="abtn${visited ? ' is-on' : ''}" data-act="visit" aria-pressed="${visited}">${visited ? '✓ 방문완료' : '방문완료'}</button>
      <select class="ding-select" data-act="ding" data-state="${ding}" aria-label="DingTalk 상태">${dingOpts}</select>
      <button class="abtn abtn-memo${memo ? ' has-memo' : ''}" data-act="memo" title="${escapeHtml(memo || '메모 추가')}">메모</button>
    </div>
  </div>`;
}

/* ---------- 지도 아래 목록용 카드 (팝업 대신 한 손 조작) ---------- */
export function mapCardHtml(i, { distance = null } = {}) {
  const ds = state.ds;
  const key = String(ds.ids[i]);
  const visited = ds.isVisited(i);
  const name = ds.nameOf(i);
  const addr = ds.addrOf(i);
  const lat = ds.lat[i], lng = ds.lng[i];
  const dist = distance == null ? '' : (distance < 1000 ? `${Math.round(distance)}m` : `${(distance / 1000).toFixed(1)}km`);
  return `<div class="mcard mcard-map${visited ? ' is-visited' : ''}" data-i="${i}" data-key="${escapeHtml(key)}">
    <div class="mcard-top">
      <span class="mcard-name" title="${escapeHtml(name)}">${escapeHtml(name)}</span>
      ${dist ? `<span class="mcard-dist" title="내 위치에서의 거리">${dist}</span>` : ''}
      <span class="mcard-id">#${escapeHtml(key)}</span>
    </div>
    <div class="mcard-addr" title="${escapeHtml(addr)}">${escapeHtml(addr || '주소 정보 없음')}</div>
    <div class="mcard-meta">
      <span>${escapeHtml(ds.guOf(i))}</span><span class="sep">·</span>
      <span>${escapeHtml(ds.dongOf(i))}</span><span class="sep">·</span>
      <span class="mcard-cat" style="overflow:hidden;text-overflow:ellipsis">${escapeHtml(ds.catOf(i))}</span>
      <span class="mcard-tags">
        ${visited ? '<span class="tag tag-visit">방문완료</span>' : '<span class="tag tag-unvisit">미방문</span>'}
        ${ds.hasAlipay(i) ? '<span class="tag tag-alipay">알리페이</span>' : ''}
      </span>
    </div>
    <div class="vrow">
      ${badge('네이버', ds.naverOf(i))}
      ${badge('구글', ds.googleOf(i))}
    </div>
    <div class="mcard-actions">
      <button class="abtn" data-act="copy-name" title="상호 복사">이름 복사</button>
      <button class="abtn" data-act="copy-addr" title="주소 복사">주소 복사</button>
      <a class="abtn" data-act="naver" href="${escapeHtml(naverUrl(name, addr, lat, lng))}" target="_blank" rel="noopener">네이버지도</a>
      <a class="abtn" data-act="kakao" href="${escapeHtml(kakaoUrl(name, addr, lat, lng))}" target="_blank" rel="noopener">카카오 길찾기</a>
      <a class="abtn" data-act="google" href="${escapeHtml(googleUrl(name, addr, lat, lng))}" target="_blank" rel="noopener">구글맵</a>
      <button class="abtn${visited ? ' is-on' : ''}" data-act="visit" aria-pressed="${visited}">${visited ? '✓ 방문완료' : '방문완료'}</button>
      <button class="abtn abtn-primary" data-act="verify">업체 확인</button>
    </div>
  </div>`;
}

/** 카드 액션 공통 처리(목록·지도 아래 목록) */
export async function runCardAction(i, act) {
  const ds = state.ds;
  if (act === 'copy-name') {
    const ok = await copyText(ds.nameOf(i));
    toast(ok ? `매장명을 복사했습니다: ${ds.nameOf(i)}` : '복사하지 못했습니다. 길게 눌러 선택해 주세요.');
    return null;
  }
  if (act === 'copy-addr') {
    const addr = ds.addrOf(i);
    if (!addr) { toast('주소 정보가 없습니다.'); return null; }
    const ok = await copyText(addr);
    toast(ok ? `주소를 복사했습니다: ${addr}` : '복사하지 못했습니다. 길게 눌러 선택해 주세요.');
    return null;
  }
  if (act === 'visit') {
    const now = toggleVisited(i);
    toast(now ? '방문완료로 표시했습니다 · 자동 저장됨' : '미방문으로 되돌렸습니다 · 자동 저장됨');
    return now;
  }
  if (act === 'memo') { openMemo(i); return null; }
  if (act === 'verify') { openVerify(i); return null; }
  return null;
}

function measureRowHeight() {
  const { rows } = els();
  let best = 0;
  const n = state.matchCount;
  const samples = n ? [0, n >> 1, n - 1] : [0];
  for (const k of samples) {
    if (!n) break;
    const wrap = document.createElement('div');
    wrap.innerHTML = cardHtml(state.matches[k]);
    const probe = wrap.firstElementChild;
    if (!probe) continue;
    probe.style.top = '0';
    probe.style.left = '0';
    probe.style.right = '0';
    probe.style.visibility = 'hidden';
    probe.style.pointerEvents = 'none';
    rows.appendChild(probe);
    best = Math.max(best, probe.getBoundingClientRect().height);
    probe.remove();
  }
  if (best > 60) rowH = Math.round(best) + ROW_GAP;
}

function update() {
  rafPending = false;
  const { list, rows, sizer, empty } = els();
  const count = state.matchCount;
  const ds = state.ds;
  sizer.style.height = `${count * rowH}px`;
  empty.hidden = count > 0;
  el.count.innerHTML = `<b>${fmt(count)}</b>곳 표시 중 · 전체 ${fmt(ds.count)}곳`;
  el.timing.textContent = `필터 ${(state.filterMs / 1000).toFixed(3)}초 · 화면에 ${rendered.size}개만 렌더링`;

  if (!count) {
    for (const node of rendered.values()) node.remove();
    rendered.clear();
    el.timing.textContent = `필터 ${(state.filterMs / 1000).toFixed(3)}초 · 조건에 맞는 매장 없음`;
    return;
  }

  const top = list.scrollTop;
  const viewH = list.clientHeight || 600;
  const start = Math.max(0, Math.floor(top / rowH) - OVERSCAN);
  const end = Math.min(count, Math.ceil((top + viewH) / rowH) + OVERSCAN);

  for (const [i, node] of rendered) {
    if (i < start || i >= end) { node.remove(); rendered.delete(i); }
  }
  const frag = document.createDocumentFragment();
  for (let k = start; k < end; k++) {
    if (rendered.has(k)) continue;
    const idx = state.matches[k];
    const wrap = document.createElement('div');
    wrap.innerHTML = cardHtml(idx);
    const card = wrap.firstElementChild;
    card.style.top = `${k * rowH}px`;
    card.style.height = `${rowH - ROW_GAP}px`;
    card.dataset.slot = String(k);
    frag.appendChild(card);
    rendered.set(k, card);
  }
  if (frag.childNodes.length) rows.appendChild(frag);

  el.count.innerHTML = `<b>${fmt(count)}</b>곳 표시 중 · 전체 ${fmt(ds.count)}곳`;
  el.timing.textContent = `필터 ${(state.filterMs / 1000).toFixed(3)}초 · 화면에 ${rendered.size}개만 렌더링`;
}

export function scheduleRender() {
  if (rafPending) return;
  rafPending = true;
  requestAnimationFrame(update);
}

function clearRows() {
  const { rows } = els();
  rows.textContent = '';
  rendered.clear();
}

export function refreshList({ resetScroll = true } = {}) {
  const { list } = els();
  clearRows();
  if (resetScroll) list.scrollTop = 0;
  measureRowHeight();
  update();
}

export function updateRow(i) {
  // 화면에 떠 있는 카드만 즉시 갱신
  for (const node of rendered.values()) {
    if (Number(node.dataset.i) === i) {
      const slot = Number(node.dataset.slot);
      const fresh = document.createElement('div');
      fresh.innerHTML = cardHtml(i);
      const card = fresh.firstElementChild;
      card.style.top = `${slot * rowH}px`;
      card.style.height = `${rowH - ROW_GAP}px`;
      card.dataset.slot = String(slot);
      node.replaceWith(card);
      rendered.set(slot, card);
      return;
    }
  }
}

/* ---------- 지역 패널 ---------- */
export function renderRegion() {
  const box = $('#region');
  const info = regionInfo();
  if (!info) { box.hidden = true; return; }
  box.hidden = false;
  const p = pct(info.visited, info.total);
  $('#region-title').textContent = info.title;
  $('#region-summary').textContent = `전체 ${fmt(info.total)}곳 · 방문 ${fmt(info.visited)}곳`;
  $('#region-fill').style.width = `${p.toFixed(1)}%`;
  $('#region-percent').textContent = `${p.toFixed(1)}%`;
  $('#region-detail').textContent = `남은 미방문 ${fmt(info.unvisited)}곳`;
  const dongs = $('#region-dongs');
  if (!info.list.length) { dongs.innerHTML = ''; return; }
  dongs.innerHTML = info.list.slice(0, 60).map((d) => {
    const dp = pct(d.visited, d.total);
    return `<button class="dong-pill" data-dong="${d.idx}">${escapeHtml(d.name)} <b>${dp.toFixed(0)}%</b><span>${fmt(d.total)}</span></button>`;
  }).join('');
}

/* ---------- 이벤트 ---------- */
export function bindList() {
  if (bound) return;
  bound = true;
  const { list, rows } = els();

  list.addEventListener('scroll', () => {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(update);
  }, { passive: true });

  window.addEventListener('resize', () => {
    measureRowHeight();
    clearRows();
    update();
  });

  rows.addEventListener('click', async (ev) => {
    const btn = ev.target.closest('[data-act]');
    if (!btn) return;
    const card = ev.target.closest('.mcard');
    if (!card) return;
    const i = Number(card.dataset.i);
    const ds = state.ds;
    const act = btn.dataset.act;

    if (act === 'naver' || act === 'kakao' || act === 'google' || act === 'road') return; // 링크 기본 동작

    ev.preventDefault();
    await runCardAction(i, act);
    if (act === 'visit') {
      updateRow(i);
      renderRegion();
      scheduleRender();
    }
  });

  rows.addEventListener('change', (ev) => {
    const sel = ev.target.closest('select[data-act="ding"]');
    if (!sel) return;
    const card = ev.target.closest('.mcard');
    const i = Number(card.dataset.i);
    const v = Number(sel.value);
    setDing(i, v);
    sel.dataset.state = String(v);
    toast(`DingTalk 상태를 '${DING_LABEL[v]}'로 저장했습니다`);
    if (state.tab === 'dingtalk') scheduleRender();
  });

  $('#region-dongs').addEventListener('click', (ev) => {
    const pill = ev.target.closest('[data-dong]');
    if (!pill) return;
    setFilter({ dong: Number(pill.dataset.dong) });
  });

  bindVerifyDialog();

  // 메모 다이얼로그
  const dlg = $('#memo-dialog');
  const form = $('#memo-form');
  form.addEventListener('submit', (ev) => {
    if (ev.submitter?.value !== 'save') return;
    ev.preventDefault();
    const text = $('#memo-text').value;
    if (memoIndex >= 0) {
      setMemo(memoIndex, text);
      updateRow(memoIndex);
      toast(text.trim() ? '메모를 저장했습니다' : '메모를 지웠습니다');
    }
    dlg.close('save');
  });
}

export function openMemo(i) {
  const ds = state.ds;
  memoIndex = i;
  const dlg = $('#memo-dialog');
  $('#memo-sub').textContent = `${ds.nameOf(i)} · ${ds.addrOf(i) || '주소 없음'}`;
  $('#memo-text').value = ds.memoOf(i);
  if (typeof dlg.showModal === 'function') dlg.showModal();
  else dlg.setAttribute('open', '');
  setTimeout(() => $('#memo-text').focus(), 50);
}

export function currentRowHeight() { return rowH; }

/* ---------- 업체 확인 다이얼로그 ---------- */
function optHtml(map, selected) {
  return Object.entries(map)
    .map(([v, label]) => `<option value="${v}"${Number(v) === Number(selected) ? ' selected' : ''}>${escapeHtml(label)}</option>`)
    .join('');
}

export function openVerify(i) {
  const ds = state.ds;
  verifyIndex = i;
  geoFix = null;
  const name = ds.nameOf(i);
  const addr = ds.addrOf(i);
  const vm = ds.verifyMeta(i) || {};
  $('#verify-sub').textContent = `${name} · ${addr || '주소 없음'} · #${ds.ids[i]}`;
  $('#v-naver').innerHTML = optHtml(Object.fromEntries(VERIFY_OPTIONS), ds.naverOf(i));
  $('#v-google').innerHTML = optHtml(Object.fromEntries(VERIFY_OPTIONS), ds.googleOf(i));
  $('#v-mapreg').innerHTML = optHtml(MAPREG_LABEL, ds.mapRegOf(i));
  $('#v-field').innerHTML = optHtml(FIELD_LABEL, ds.fieldOf(i));
  $('#v-coord').innerHTML = optHtml(COORD_LABEL, ds.coordKindOf(i));
  $('#v-basis').value = [vm.naverBasis, vm.googleBasis].filter(Boolean)[0] || '';
  $('#v-naver-place').value = vm.naverPlace || '';
  $('#v-google-place').value = vm.googlePlace || '';
  const lat = ds.lat[i], lng = ds.lng[i];
  $('#v-open-naver').href = naverUrl(name, addr, lat, lng);
  $('#v-open-google').href = googleUrl(name, addr, lat, lng);
  $('#v-open-road').href = roadviewUrl(name, addr, lat, lng);
  $('#v-note').textContent = `저장하면 확인 시각을 한국 시간으로 기록합니다 · DingTalk 최초 등록 ${ds.createdLabel(i)}`
    + (lat && lng ? ` · 좌표 ${lat.toFixed(6)}, ${lng.toFixed(6)}` : ' · 좌표 없음');
  const dlg = $('#verify-dialog');
  if (typeof dlg.showModal === 'function') dlg.showModal();
  else dlg.setAttribute('open', '');
}

function bindVerifyDialog() {
  const form = $('#verify-form');
  if (!form || form.dataset.bound) return;
  form.dataset.bound = '1';
  $('#v-use-geo').addEventListener('click', () => {
    if (!navigator.geolocation) { toast('이 브라우저에서는 위치를 가져올 수 없습니다'); return; }
    toast('현재 위치를 확인하는 중…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        geoFix = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        $('#v-coord').value = '2';
        $('#v-note').textContent = `현재 위치 ${geoFix.lat.toFixed(6)}, ${geoFix.lng.toFixed(6)} 를 현장 확인 위치로 저장합니다`;
      },
      () => toast('위치 권한을 받지 못했습니다'),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  });
  form.addEventListener('submit', (ev) => {
    if (ev.submitter?.value !== 'save') return;
    ev.preventDefault();
    if (verifyIndex < 0) return;
    const basis = $('#v-basis').value.trim();
    const patch = {
      naverState: Number($('#v-naver').value),
      googleState: Number($('#v-google').value),
      naverBasis: basis,
      googleBasis: basis,
      naverPlace: $('#v-naver-place').value.trim(),
      googlePlace: $('#v-google-place').value.trim(),
      mapReg: Number($('#v-mapreg').value),
      field: Number($('#v-field').value),
      coordKind: Number($('#v-coord').value),
    };
    if (geoFix) { patch.lat = geoFix.lat; patch.lng = geoFix.lng; }
    const i = verifyIndex;
    setVerify(i, patch);
    updateRow(i);
    const ds = state.ds;
    toast(`업체 확인을 저장했습니다 · 네이버 ${VERIFY_SHORT[ds.naverOf(i)]} / 구글 ${VERIFY_SHORT[ds.googleOf(i)]}`);
    $('#verify-dialog').close('save');
  });
}

export function openMemoFor(i) { openMemo(i); }
