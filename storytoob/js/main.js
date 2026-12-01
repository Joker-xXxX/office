/* 앱 시작 · 화면 전환 · 필터 UI */
import { loadDataset } from './dataset.js';
import {
  state, init, subscribe, applyFilters, setFilter, statsNow, exportCsv, exportXlsx, emit, setArea,
} from './store.js';
import {
  bindList, refreshList, renderRegion, scheduleRender, openVerify, updateRow,
} from './ui-list.js';
import { bindMap, showMap, render as renderMap, syncRegionFromFilter } from './ui-map.js';
import { bindImport } from './import.js';
import { db } from './db.js';
import { $, $$, fmt, pct, toast, escapeHtml } from './util.js';

const boot = {
  box: $('#boot'),
  msg: $('#boot-msg'),
  fill: $('#boot-fill'),
  fine: $('#boot-fine'),
  retry: $('#boot-retry'),
};

function bootStage(stage, p) {
  if (stage === 'download') {
    boot.msg.textContent = `매장 데이터를 내려받는 중… ${Math.round(p * 100)}%`;
    boot.fill.style.width = `${Math.max(6, p * 70)}%`;
  } else if (stage === 'decode') {
    boot.msg.textContent = '압축을 풀고 색인을 만드는 중…';
    boot.fill.style.width = '82%';
  }
}

async function bootstrap() {
  try {
    const ds = await loadDataset({ onStage: bootStage });
    boot.msg.textContent = `${fmt(ds.count)}건 준비 완료`;
    boot.fill.style.width = '100%';
    init(ds);
    bindList();
    bindMap();
    bindImport();
    wireFilters();
    wireTabs();
    wireExport();
    wireGuide();
    wireArea();
    renderAll();
    const hash = (location.hash || '').replace('#', '');
    if (['map', 'import', 'guide'].includes(hash)) switchView(hash);

    subscribe((type, detail) => {
      if (type === 'filter') {
        renderRegion();
        refreshList({ resetScroll: true });
        updateFilterChrome();
      } else if (type === 'data') {
        updateStats();
        if (detail !== undefined) { /* 개별 행은 목록 쪽에서 갱신 */ }
      } else if (type === 'imported') {
        renderAll();
        const gu = $('#filter-gu');
        fillGuSelect(gu.value);
      }
    });

    const s = ds.timing;
    boot.fine.textContent = `${fmt(ds.count)}건 · ${(s.bytes / 1024 / 1024).toFixed(1)}MB · 총 ${(s.total / 1000).toFixed(2)}초 (해독 ${(s.parse / 1000).toFixed(2)}초)`;
    setTimeout(() => {
      boot.box.classList.add('is-done');
      document.body.classList.remove('locked');
    }, 260);
    console.info(`[storytoob] ${fmt(ds.count)}건 로드 완료 · ${s.total}ms`, s);
  } catch (e) {
    console.error(e);
    boot.box.classList.add('is-error');
    boot.msg.textContent = '데이터를 불러오지 못했습니다.';
    boot.fine.textContent = e.message || String(e);
    boot.retry.hidden = false;
    boot.retry.onclick = () => location.reload();
  }
}

/* ---------- 요약 카드 ---------- */
function updateStats() {
  const s = statsNow();
  const ds = state.ds;
  $('#stat-total').textContent = fmt(s.total);
  $('#stat-visited').textContent = fmt(s.visited);
  $('#stat-unvisited').textContent = fmt(s.unvisited);
  $('#stat-ding').textContent = fmt(s.ding);
  $('#stat-visited-note').textContent = `전체 대비 ${pct(s.visited, s.total).toFixed(2)}%`;
  $('#stat-unvisited-note').textContent = s.changed ? `수정 기록 ${fmt(s.changed)}건 반영` : '남은 방문 대상';
  $('#stat-ding-note').textContent = `미확인 ${fmt(s.dingUnknown)} · 확인 불가 ${fmt(s.dingUnavailable)}`;
  $('#stat-verify').textContent = fmt(s.verifyAny);
  $('#stat-verify-note').textContent = `미조회 ${fmt(s.unverified)} · 양쪽 일치 ${fmt(s.verifyBoth)}`;
  $('#stat-total-note').textContent = s.added ? `원본 248,379 + 추가 ${fmt(s.added)}` : 'Storytoob 원본 기준';
  const t = ds.timing;
  $('#brand-sub').textContent = `전체 ${fmt(s.total)}곳 · 방문 ${fmt(s.visited)}곳 · 로드 ${(t.total / 1000).toFixed(2)}초`;
  const gs = $('#guide-stats');
  if (gs) {
    gs.innerHTML = [
      ['전체 매장', `${fmt(s.total)}곳`],
      ['방문 완료', `${fmt(s.visited)}곳`],
      ['미방문', `${fmt(s.unvisited)}곳`],
      ['DingTalk 확인', `${fmt(s.ding)}곳 (확인 불가 ${fmt(s.dingUnavailable)}곳)`],
      ['업체 확인(네이버·구글)', `일치 ${fmt(s.verifyAny)}곳 (네이버 ${fmt(s.naverMatch)} · 구글 ${fmt(s.googleMatch)} · 양쪽 ${fmt(s.verifyBoth)})`],
      ['업체 확인 미조회', `${fmt(s.unverified)}곳`],
      ['메모', `${fmt(s.memo)}건`],
      ['추가 병합 매장', `${fmt(s.added)}곳`],
      ['변경 기록', `${fmt(s.changed)}건`],
      ['좌표 없는 매장', `${fmt(s.noCoord)}곳`],
      ['데이터 로드', `${(t.total / 1000).toFixed(2)}초`],
    ].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  }
}

function renderAll() {
  updateStats();
  fillGuSelect();
  renderRegion();
  refreshList({ resetScroll: true });
  updateFilterChrome();
}

/* ---------- 필터 UI ---------- */
function fillGuSelect(keepValue) {
  const ds = state.ds;
  const sel = $('#filter-gu');
  const prev = keepValue !== undefined ? keepValue : sel.value;
  const opts = ['<option value="-1">전체 지역</option>'];
  for (let g = 0; g < ds.gus.length; g++) {
    opts.push(`<option value="${g}">${escapeHtml(ds.gus[g])} (${fmt(ds.guTotal[g] || 0)})</option>`);
  }
  sel.innerHTML = opts.join('');
  sel.value = prev && prev !== '' ? prev : '-1';
  fillDongSelect(Number(sel.value));
}

function fillDongSelect(gu) {
  const ds = state.ds;
  const sel = $('#filter-dong');
  if (gu < 0) {
    sel.innerHTML = '<option value="-1">전체 동</option>';
    sel.value = '-1';
    sel.disabled = true;
    return;
  }
  sel.disabled = false;
  const list = ds.dongList(gu);
  const opts = [`<option value="-1">전체 동 (${fmt(ds.guTotal[gu] || 0)}곳)</option>`];
  for (const d of list) {
    const p = pct(ds.dongVisited[d.idx] || 0, d.total || 1).toFixed(0);
    opts.push(`<option value="${d.idx}">${escapeHtml(d.name)} · ${fmt(d.total)}곳 (${p}%)</option>`);
  }
  sel.innerHTML = opts.join('');
  sel.value = state.dong >= 0 ? String(state.dong) : '-1';
}

function updateFilterChrome() {
  $$('#filter-mode .seg').forEach((b) => b.classList.toggle('is-active', b.dataset.mode === state.tab));
  $$('#chips .chip[data-chip]').forEach((b) => b.classList.toggle('is-on', state.chips.has(b.dataset.chip)));
  const any = state.q || state.gu >= 0 || state.dong >= 0 || state.tab !== 'all' || state.chips.size > 0;
  $('#filter-reset').hidden = !any;
  const q = $('#search').value;
  $('#search-clear').hidden = !q;
}

function wireFilters() {
  const search = $('#search');
  let timer = 0;
  search.addEventListener('input', () => {
    clearTimeout(timer);
    const raw = search.value;
    $('#search-clear').hidden = !raw;
    timer = setTimeout(() => {
      const q = raw.trim().toLowerCase().replace(/\s+/g, '');
      setFilter({ q });
    }, 70);
  });
  search.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { search.value = ''; setFilter({ q: '' }); }
  });
  $('#search-clear').addEventListener('click', () => {
    search.value = '';
    setFilter({ q: '' });
    search.focus();
  });

  $('#filter-gu').addEventListener('change', (e) => {
    const gu = Number(e.target.value);
    fillDongSelect(gu);
    setFilter({ gu, dong: -1 });
    syncRegionFromFilter();
  });
  $('#filter-dong').addEventListener('change', (e) => {
    setFilter({ dong: Number(e.target.value) });
    syncRegionFromFilter();
  });

  $$('#filter-mode .seg').forEach((btn) => {
    btn.addEventListener('click', () => {
      setFilter({ tab: btn.dataset.mode });
      if (btn.dataset.mode === 'dingtalk') ensureDingSub();
    });
  });

  $('#chips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip[data-chip]');
    if (!chip) return;
    const key = chip.dataset.chip;
    if (state.chips.has(key)) state.chips.delete(key); else state.chips.add(key);
    applyFilters();
    emit('filter');
  });

  $('#filter-reset').addEventListener('click', () => {
    state.chips.clear();
    state.q = '';
    $('#search').value = '';
    fillGuSelect('-1');
    $('#filter-dong').value = '-1';
    state.area = null;
    setFilter({ gu: -1, dong: -1, tab: 'all', q: '' });
    updateFilterChrome();
    renderAreaChip();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement !== search) {
      e.preventDefault();
      search.focus();
    }
  });
}

function ensureDingSub() {
  // DingTalk 탭에서는 확인됨/확인 불가를 chip으로 좁힐 수 있게 안내
  if ($('#ding-sub')) return;
  const box = document.createElement('div');
  box.id = 'ding-sub';
  box.className = 'chips';
  box.style.marginTop = '6px';
  box.innerHTML = `
    <button class="chip ${state.dingSub === 'any' ? 'is-on' : ''}" data-dsub="any">전체 대조</button>
    <button class="chip ${state.dingSub === 'confirmed' ? 'is-on' : ''}" data-dsub="confirmed">확인됨</button>
    <button class="chip ${state.dingSub === 'unavailable' ? 'is-on' : ''}" data-dsub="unavailable">확인 불가</button>`;
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-dsub]');
    if (!b) return;
    state.dingSub = b.dataset.dsub;
    box.querySelectorAll('[data-dsub]').forEach((x) => x.classList.toggle('is-on', x === b));
    applyFilters();
    emit('filter');
  });
  $('#chips').after(box);
}

/* ---------- 탭 ---------- */
function wireTabs() {
  $$('.tab').forEach((tab) => {
    tab.addEventListener('click', () => switchView(tab.dataset.view));
  });
}

function switchView(name) {
  if (!state.ds) return;
  $$('.tab').forEach((t) => {
    const on = t.dataset.view === name;
    t.classList.toggle('is-active', on);
    t.setAttribute('aria-selected', String(on));
  });
  ['list', 'map', 'import', 'guide'].forEach((v) => {
    const el = document.getElementById(`view-${v}`);
    if (el) el.hidden = v !== name;
  });
  if (name === 'map') showMap();
  if (name === 'list') scheduleRender();
  if (name === 'guide') updateStats();
  if (name === 'import') $('#import-base-count').textContent = fmt(state.ds.count);
  history.replaceState(null, '', name === 'list' ? '#' : `#${name}`);
}

/* ---------- 내보내기 ---------- */
function wireExport() {
  const overlay = $('#export-overlay');
  const run = async () => {
    overlay.hidden = false;
    $('#export-msg').textContent = `${fmt(state.ds.count)}행을 정리하고 있습니다.`;
    $('#export-fill').style.width = '5%';
    try {
      const res = await exportCsv((p) => {
        $('#export-fill').style.width = `${Math.round(p * 100)}%`;
        $('#export-msg').textContent = `${fmt(Math.round(p * state.ds.count))} / ${fmt(state.ds.count)}행`;
      });
      if (res) toast(`CSV 저장 완료 · ${fmt(res.rows)}행 (${(res.size / 1024 / 1024).toFixed(1)}MB)`);
    } catch (e) {
      console.error(e);
      toast('CSV를 만들지 못했습니다.');
    } finally {
      overlay.hidden = true;
    }
  };
  const runXlsx = async () => {
    overlay.hidden = false;
    $('#export-msg').textContent = `${fmt(state.matchCount)}행(최대 30,000행)을 Excel로 정리하고 있습니다.`;
    $('#export-fill').style.width = '5%';
    try {
      const res = await exportXlsx(30000, (p) => {
        $('#export-fill').style.width = `${Math.round(p * 100)}%`;
      });
      if (res) {
        toast(`Excel 저장 완료 · ${fmt(res.rows)}행${res.truncated ? ' (앞 30,000행)' : ''}`);
      }
    } catch (e) {
      console.error(e);
      toast('Excel 파일을 만들지 못했습니다.');
    } finally {
      overlay.hidden = true;
    }
  };
  $('#btn-export').addEventListener('click', run);
  $('#btn-export-top').addEventListener('click', run);
  $('#btn-export-guide').addEventListener('click', run);
  $('#btn-export-xlsx')?.addEventListener('click', runXlsx);
}

/* ---------- 가이드 ---------- */
function wireGuide() {
  $('#btn-reset-local').addEventListener('click', async () => {
    const ok = window.confirm('이 브라우저에 저장된 방문·DingTalk·메모·추가 매장을 모두 지울까요?\n원본 248,379건은 그대로 남습니다.');
    if (!ok) return;
    await db.clearAll();
    toast('이 기기의 수정 내용을 초기화했습니다. 새로 불러옵니다…');
    setTimeout(() => location.reload(), 700);
  });
}

/* 시작 */
document.body.classList.add('locked');
bootstrap();


/* ---------- 지도 범위 고정 · 매장 포커스 ---------- */
function renderAreaChip() {
  const chip = $('#area-chip');
  if (!chip) return;
  const on = !!state.area;
  chip.hidden = !on;
  if (on) $('#area-count').textContent = fmt(state.matchCount);
}

function wireArea() {
  $('#area-clear')?.addEventListener('click', () => {
    setArea(null);
    renderAreaChip();
    toast('지도 범위 필터를 해제했습니다');
  });
  document.addEventListener('storytoob:area', () => {
    renderAreaChip();
    switchView('list');
  });
  document.addEventListener('storytoob:verify', (ev) => {
    openVerify(ev.detail.i);
  });
  document.addEventListener('storytoob:focus-store', (ev) => {
    const i = ev.detail.i;
    const ds = state.ds;
    if (!ds) return;
    switchView('list');
    const name = ds.nameOf(i);
    state.area = null;
    $('#search').value = name;
    setFilter({ q: name.toLowerCase().replace(/\s+/g, '') });
    refreshList({ resetScroll: true });
    renderAreaChip();
    toast(`목록에서 ${name} 을(를) 찾았습니다`);
  });
  subscribe((type) => {
    if (type === 'filter') renderAreaChip();
  });
}
