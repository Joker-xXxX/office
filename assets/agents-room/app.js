/* =========================================================
   Agents Room · AI Office — app
   ========================================================= */
(function () {
  'use strict';

  window.__errs = window.__errs || [];
  window.addEventListener('error', function (e) { window.__errs.push(String(e.message)); });

  var KEY = 'agentsroom.v2';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------------- icons ---------------- */
  var ICONS = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    inbox: '<path d="M22 12h-5l-2 2.6h-6L7 12H2"/><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.7 4H7.3a2 2 0 0 0-1.8 1.1z"/>',
    board: '<rect x="3" y="4" width="18" height="16" rx="2.2"/><path d="M9 4v16M15 4v16"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/>',
    checkc: '<circle cx="12" cy="12" r="9"/><path d="m8.4 12.2 2.5 2.5 4.7-5"/>',
    users: '<circle cx="9" cy="8" r="3.3"/><path d="M2.6 20a6.4 6.4 0 0 1 12.8 0"/><path d="M16.6 5.3a3.1 3.1 0 0 1 0 5.6"/><path d="M18.2 20a5.8 5.8 0 0 0-2.3-4.6"/>',
    hash: '<path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18"/>',
    gear: '<circle cx="12" cy="12" r="3.1"/><path d="M19.5 14.4a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.2a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.2a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.2a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.2a1.6 1.6 0 0 0-1.3.4z"/>',
    building: '<rect x="4" y="3" width="16" height="18" rx="2.2"/><path d="M9 7h1.2M13.8 7H15M9 11h1.2M13.8 11H15M9 15h1.2M13.8 15H15M10 21v-3h4v3"/>',
    pause: '<rect x="7" y="5" width="3.4" height="14" rx="1.3"/><rect x="13.6" y="5" width="3.4" height="14" rx="1.3"/>',
    win: '<rect x="3" y="5" width="13" height="11" rx="2"/><path d="M8 19h9a2 2 0 0 0 2-2V9"/>',
    more: '<circle cx="5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.5" fill="currentColor" stroke="none"/>',
    chat: '<path d="M21 11.6a8.5 8.5 0 0 1-8.6 8.4 9.2 9.2 0 0 1-3.6-.8L4 21l1.8-4.4A8.3 8.3 0 0 1 4.4 11.6 8.5 8.5 0 0 1 13 3.2a8.5 8.5 0 0 1 8 8.4z"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2.2"/><path d="M5.5 15.5V5.8a1.8 1.8 0 0 1 1.8-1.8h9.4"/>',
    send: '<path d="M12 19V5M6.2 11 12 5l5.8 6"/>',
    plane: '<path d="M21 3 10.6 13.4M21 3l-6.4 18-3.6-7.6L3.4 9.8z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20.2 20.2-3.7-3.7"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11.2V16M12 8.2h.01"/>',
    tag: '<path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4z"/><circle cx="7.6" cy="7.6" r="1.2"/>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="2.2"/><path d="M8 3v4M16 3v4M3 10.8h18"/>',
    link: '<path d="M10.2 13.8a5 5 0 0 0 7.1 0l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1"/><path d="M13.8 10.2a5 5 0 0 0-7.1 0l-2 2a5 5 0 0 0 7.1 7.1l1.1-1.1"/>',
    grip: '<circle cx="9" cy="6" r="1.3" fill="currentColor" stroke="none"/><circle cx="15" cy="6" r="1.3" fill="currentColor" stroke="none"/><circle cx="9" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="9" cy="18" r="1.3" fill="currentColor" stroke="none"/><circle cx="15" cy="18" r="1.3" fill="currentColor" stroke="none"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    trash: '<path d="M4 7h16M9.5 7V5.2A1.2 1.2 0 0 1 10.7 4h2.6a1.2 1.2 0 0 1 1.2 1.2V7M6.5 7l1 12.2A1.8 1.8 0 0 0 9.3 21h5.4a1.8 1.8 0 0 0 1.8-1.8L17.5 7"/>',
    edit: '<path d="M12 20h9"/><path d="M16.6 3.6a2.1 2.1 0 0 1 3 3L7 19.2l-4 1 1-4z"/>',
    folder: '<path d="M3 7.2A1.2 1.2 0 0 1 4.2 6h5l2 2.2h8.6A1.2 1.2 0 0 1 21 9.4v9.4A1.2 1.2 0 0 1 19.8 20H4.2A1.2 1.2 0 0 1 3 18.8z"/>',
    doc: '<path d="M14 3v5h5"/><path d="M19 8v11.2A1.8 1.8 0 0 1 17.2 21H6.8A1.8 1.8 0 0 1 5 19.2V4.8A1.8 1.8 0 0 1 6.8 3H14z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7.2V12l3.2 2"/>',
    stopc: '<circle cx="12" cy="12" r="9"/><rect x="9.2" y="9.2" width="5.6" height="5.6" rx="1.2"/>',
    refresh: '<path d="M20.5 11.2A8.5 8.5 0 0 0 6.4 6.1L4 8.5"/><path d="M4 4v4.5h4.5"/><path d="M3.5 12.8a8.5 8.5 0 0 0 14.1 5.1L20 15.5"/><path d="M20 20v-4.5h-4.5"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    moon: '<path d="M20.2 14.6A8.6 8.6 0 0 1 9.4 3.8a8.6 8.6 0 1 0 10.8 10.8z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4l-1.4 1.4"/>',
    sparkle: '<path d="M12 3.2l1.7 4.6 4.6 1.7-4.6 1.7L12 15.8l-1.7-4.6L5.7 9.5l4.6-1.7z"/><path d="M18.4 15.4l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7z"/>',
    arrow: '<path d="M5 12h14M13.4 6.4 19 12l-5.6 5.6"/>',
    chev: '<path d="m9.5 6 6 6-6 6"/>',
    chevd: '<path d="m6 9.5 6 6 6-6"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3.4 13 8.6 4.8 8.6-4.8"/>',
    play: '<path d="M7.5 4.8v14.4L19.5 12z"/>',
    sliders: '<path d="M4 6.5h9M17 6.5h3M4 12h4M12 12h8M4 17.5h9M17 17.5h3"/><circle cx="15" cy="6.5" r="2.1"/><circle cx="10" cy="12" r="2.1"/><circle cx="15" cy="17.5" r="2.1"/>',
    bot: '<rect x="4" y="8" width="16" height="11.5" rx="3.2"/><path d="M12 4.2V8M8.4 13h.01M15.6 13h.01M9.6 16.4h4.8"/>',
    flag: '<path d="M5.5 21V4"/><path d="M5.5 4.6h9.2l-1.2 3.1 1.2 3.1H5.5z"/>',
    shield: '<path d="M12 3l7.5 3v6c0 4.4-3 7.6-7.5 9-4.5-1.4-7.5-4.6-7.5-9V6z"/><path d="m9 12 2 2 4-4"/>',
    filter: '<path d="M4 5h16l-6.2 7.3V20l-3.6-2.2v-5.5z"/>',
    save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M8 21v-7h8v7M8 3v4h7"/>'
  };
  function ic(name, size, extra) {
    var p = ICONS[name] || '';
    return '<svg width="' + (size || 17) + '" height="' + (size || 17) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (extra ? ' ' + extra : '') + '>' + p + '</svg>';
  }

  /* ---------------- characters ---------------- */
  function charSVG(key, size) {
    var s = size || 40;
    var body = {
      dots: '<ellipse cx="24" cy="41" rx="14" ry="3.6" fill="rgba(0,0,0,.18)"/>' +
        '<path d="M24 13c8.6 0 15 6.4 15 14.4 0 8.2-6.4 14-15 14s-15-5.8-15-14C9 19.4 15.4 13 24 13z" fill="url(#dotsG)"/>' +
        '<ellipse cx="18" cy="19.5" rx="3.6" ry="2.2" fill="rgba(255,255,255,.25)"/>' +
        '<path d="M9.6 15.4c-1.2-4.4 4.2-8.2 14.4-8.2s15.6 3.8 14.4 8.2c-.6 2.2-5.6 3.2-14.4 3.2S10.2 17.6 9.6 15.4z" fill="#23242b"/>' +
        '<path d="M12.4 13.4c2.4-2.4 7.4-3.6 11.6-3.2" stroke="#3c3e49" stroke-width="1.3" fill="none" stroke-linecap="round"/>' +
        '<ellipse cx="18.4" cy="29" rx="2.7" ry="3.5" fill="#0f1116"/><ellipse cx="29.6" cy="29" rx="2.7" ry="3.5" fill="#0f1116"/>' +
        '<circle cx="17.4" cy="27.6" r="1.05" fill="#fff" opacity=".92"/><circle cx="28.6" cy="27.6" r="1.05" fill="#fff" opacity=".92"/>' +
        '<path d="M21.6 34.4q2.4 1.4 4.8 0" stroke="#1c3550" stroke-width="1.3" fill="none" stroke-linecap="round" opacity=".5"/>',
      muse: '<ellipse cx="24" cy="42" rx="14" ry="3.6" fill="rgba(0,0,0,.15)"/>' +
        '<g fill="#efe6d4">' +
        '<circle cx="13" cy="17.5" r="5.4"/><circle cx="35" cy="17.5" r="5.4"/>' +
        '<circle cx="11.4" cy="28" r="5"/><circle cx="36.6" cy="28" r="5"/>' +
        '<circle cx="17" cy="10.5" r="5"/><circle cx="31" cy="10.5" r="5"/>' +
        '<circle cx="12.6" cy="38" r="4.4"/><circle cx="35.4" cy="38" r="4.4"/>' +
        '<circle cx="24" cy="7.6" r="4.6"/>' +
        '</g>' +
        '<path d="M24 8.4c5 0 9 2.6 10.6 6.8 1.6 4.2.6 9-2.4 12.6-2.4 2.8-5 4.6-8.2 4.6s-5.8-1.8-8.2-4.6c-3-3.6-4-8.4-2.4-12.6C15 11 19 8.4 24 8.4z" fill="url(#museG)"/>' +
        '<ellipse cx="24" cy="15" rx="8" ry="5" fill="#fffdf8" opacity=".65"/>' +
        '<ellipse cx="18.6" cy="26" rx="3.1" ry="3.9" fill="#4a4038"/><ellipse cx="29.4" cy="26" rx="3.1" ry="3.9" fill="#4a4038"/>' +
        '<circle cx="17.7" cy="24.6" r="1.05" fill="#fff" opacity=".9"/><circle cx="28.5" cy="24.6" r="1.05" fill="#fff" opacity=".9"/>' +
        '<path d="M22.4 31.6h3.2L24 34.2z" fill="#d99a63"/>' +
        '<circle cx="15.4" cy="31.6" r="2.4" fill="rgba(214,164,138,.4)"/><circle cx="32.6" cy="31.6" r="2.4" fill="rgba(214,164,138,.4)"/>',
      grok: '<ellipse cx="24" cy="42" rx="14" ry="4" fill="rgba(0,0,0,.22)"/>' +
        '<circle cx="24" cy="24" r="17.4" fill="url(#grokG)"/>' +
        '<ellipse cx="19" cy="15.5" rx="6.4" ry="4.4" fill="rgba(255,255,255,.16)"/>' +
        '<ellipse cx="17.6" cy="22.6" rx="4.6" ry="3" transform="rotate(-15 17.6 22.6)" fill="#fff"/>' +
        '<ellipse cx="30.4" cy="22.6" rx="4.6" ry="3" transform="rotate(15 30.4 22.6)" fill="#fff"/>' +
        '<ellipse cx="24" cy="39.5" rx="7.4" ry="2.1" fill="rgba(50,20,110,.28)"/>',
      pickle: '<ellipse cx="24" cy="43" rx="13" ry="3.6" fill="rgba(0,0,0,.2)"/>' +
        '<g>' +
        '<path d="M24 5c4.6 0 7 2.4 7 5.6 2.6-1.6 5.6-.8 7.2 1.4 1.9 2.6 1.4 6-.8 7.6 2 1.8 2.3 5.2.4 7.6-1.7 2.1-4.8 2.6-7.2 1.1.2 3.3-2.5 6-5.8 6h-1.6c-3.3 0-6-2.7-5.8-6-2.4 1.5-5.5 1-7.2-1.1-1.9-2.4-1.6-5.8.4-7.6-2.2-1.6-2.7-5-.8-7.6 1.6-2.2 4.6-3 7.2-1.4C17 7.4 19.4 5 24 5z" fill="url(#pickleG)"/>' +
        '<ellipse cx="18.6" cy="20" rx="3.6" ry="4.6" fill="#10251a"/><ellipse cx="29.4" cy="20" rx="3.6" ry="4.6" fill="#10251a"/>' +
        '<circle cx="17.6" cy="18.2" r="1.3" fill="#fff" opacity=".92"/><circle cx="28.4" cy="18.2" r="1.3" fill="#fff" opacity=".92"/>' +
        '<path d="M18 33c3.6 2.4 8.4 2.4 12 0" stroke="#0f2419" stroke-width="1.8" fill="none" stroke-linecap="round" opacity=".55"/>' +
        '<circle cx="15.4" cy="27" r="2.1" fill="#1d3b28" opacity=".35"/><circle cx="32.6" cy="27" r="2.1" fill="#1d3b28" opacity=".35"/>' +
        '</g>'
    }[key];
    var ids = {
      dots: '<radialGradient id="dotsG" cx=".36" cy=".28" r=".82"><stop offset="0" stop-color="#8fc2ee"/><stop offset=".55" stop-color="#5d9ee2"/><stop offset="1" stop-color="#3f7fc9"/></radialGradient>',
      muse: '<radialGradient id="museG" cx=".38" cy=".25" r=".85"><stop offset="0" stop-color="#fffdf7"/><stop offset=".6" stop-color="#f6efe1"/><stop offset="1" stop-color="#ded2bd"/></radialGradient>',
      grok: '<radialGradient id="grokG" cx=".34" cy=".26" r=".85"><stop offset="0" stop-color="#b083ff"/><stop offset=".55" stop-color="#8b5cf6"/><stop offset="1" stop-color="#5b34c4"/></radialGradient>',
      pickle: '<radialGradient id="pickleG" cx=".38" cy=".24" r=".9"><stop offset="0" stop-color="#7be08d"/><stop offset=".5" stop-color="#43c46a"/><stop offset="1" stop-color="#249b4c"/></radialGradient>'
    }[key];
    return '<svg viewBox="0 0 48 48" width="' + s + '" height="' + s + '" aria-hidden="true"><defs>' + ids + '</defs>' + body + '</svg>';
  }

  /* ---------------- data ---------------- */
  /* ---------------- agents (실제 담당) ---------------- */
  var AGENTS = {
    dots: { key: 'dots', name: '줴줴이야', role: '총괄·조율', color: '#6b9cff', bio: '요청을 받아 작업방과 칸반 카드로 쪼개고, 어느 담당과 어느 시트로 보낼지 정합니다. 결과를 모아 보고합니다.' },
    muse: { key: 'muse', name: '해린봇', role: '텔레그램 소통방', color: '#d9c7a4', bio: '텔레그램 소통방 봇입니다. 집 PC에서 run_forever.bat으로 상시 구동하고 광고·미디어·말투·방 관리를 맡습니다. 커밋·CI와 실방 확인을 나눠 보고합니다.' },
    grok: { key: 'grok', name: '쿠마몬봇', role: '오라클·카르페디엠', color: '#9c7dff', bio: '@kumamon_1bot. 오라클 도쿄 무료 서버에서 도는 카르페디엠 봇입니다. 접속·재기동과 서버 상태를 확인합니다.' },
    pickle: { key: 'pickle', name: '크몽·정산 워커', role: '감시·시트·구인', color: '#43c46a', bio: '크몽·숨고 의뢰를 1시간 주기로 감시하고, 생활비·작업비 시트와 제티 지원자 명단을 채웁니다. 숫자는 시트에서 그대로 읽습니다.' }
  };
  var STAGES = [
    { key: 'dots', name: '총괄·조율', icon: 'chat' },
    { key: 'muse', name: '소통방·광고', icon: 'hash' },
    { key: 'grok', name: '서버·봇', icon: 'bot' },
    { key: 'pickle', name: '감시·정산', icon: 'sliders' }
  ];

  var PORTS = [
    { key: 'todo', name: '할일' }, { key: 'doing', name: '진행 중' },
    { key: 'review', name: '검토' }, { key: 'done', name: '완료' }
  ];
  var PRI = {
    urgent: { label: '긴급', cls: 'urgent', rank: 4 },
    high: { label: '높음', cls: 'high', rank: 3 },
    mid: { label: '보통', cls: 'mid', rank: 2 },
    low: { label: '낮음', cls: 'low', rank: 1 }
  };

  function tNow() {
    var d = new Date();
    var h = d.getHours(), m = d.getMinutes();
    var ap = h < 12 ? '오전' : '오후';
    var hh = h % 12; if (hh === 0) hh = 12;
    return ap + ' ' + hh + ':' + (m < 10 ? '0' + m : m);
  }
  function uid(p) { return (p || 'x') + Math.random().toString(36).slice(2, 8); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var SEED = {
    view: 'room',
    roomId: 'r-herin',
    roomTab: 'talk',
    roomFilter: 'all',
    navOpen: false,
    mentionTo: 'muse',
    kanbanExternal: false,
    kanbanQuery: '',
    hideDone: true,
    officeMode: 'night',
    floor: 7,
    rooms: [
      {
        id: 'r-herin', title: '해린봇 안정화 · 이탈 알림 제거', tone: 't-blue',
        status: '진행 중', stage: 2, agent: 'muse',
        desc: '자동 종료 재발 방지·기동 직후 과부하 방어·이탈 알림 제거를 커밋 69a7327로 올렸습니다. CI 2,867개 테스트 통과.',
        approve: '실방 확인 후 완료', deliver: '커밋 · CI · 실방 확인',
        notes: '69a7327 CI 통과. 집 PC에서 .업데이트 후 run_forever.bat을 다시 켜고, .화제던지기와 광고 #33/#31/#26을 실방에서 확인해야 끝납니다.',
        messages: [
          { id: 'm1', from: 'user', to: 'muse', text: '해린봇이 자동으로 꺼지는 상황이 나오고 있어. 안정화 작업 좀 해야 할 것 같아.', t: '오전 4:47' },
          { id: 'm2', from: 'user', to: 'muse', text: '이탈알림은 없애줘. 오늘부터 꺼지면 안 돼 절대.', t: '오전 4:48' },
          { id: 'm3', from: 'muse', to: 'admin', text: '자동 종료 재발 방지와 기동 직후 과부하 방어, 이탈 알림 제거를 69a7327로 올렸습니다. CI 2,867개 통과했고 집 PC 반영이 남았습니다.', t: '오늘' }
        ],
        activity: [
          { t: '오전 4:47', text: '관리자가 해린봇에게 안정화 요청을 남겼습니다.', kind: 'acc' },
          { t: '오늘', text: '69a7327 커밋 · CI success (2,867 tests)', kind: '' },
          { t: '오늘', text: '집 PC run_forever.bat 재실행과 실방 확인 대기', kind: '' }
        ],
        deliverables: [
          { id: 'd1', name: '69a7327 · 자동 종료 재발 방지 + 이탈 알림 제거', meta: '해린봇 · GitHub Actions run 49070364460', badge: 'CI 통과' },
          { id: 'd2', name: '실방 확인 목록 · .화제던지기 / 광고 #33·#31·#26', meta: '해린봇 · 집 PC 반영 뒤', badge: '대기' }
        ]
      },
      {
        id: 'r-jetti', title: '제티 당근 구인 · 지원자 관리', tone: 't-teal',
        status: '진행 중', stage: 4, agent: 'pickle',
        desc: '사업자등록 제티(658-77-00591)로 대구·부산 알바를 구인합니다. 지원자 명단은 총 {지원자} · 대구 {대구} · 부산 {부산}.',
        approve: '확인 후 진행', deliver: '구글 시트 · 채팅',
        notes: '남건욱 님 연락처 문의 응대와 알바천국 기업가입 확인이 남았습니다. 지원자 시트는 {지원자}(대구 {대구} · 부산 {부산})입니다.',
        messages: [
          { id: 'm1', from: 'user', to: 'pickle', text: '송호련 님과 남건욱 님을 모두 당근 지원자 관리명단 시트에 추가해 주세요.', t: '오전 4:58' },
          { id: 'm2', from: 'user', to: 'pickle', text: '임철용 님을 당근 지원자 관리명단 시트에 추가해 주세요.', t: '오전 5:10' },
          { id: 'm3', from: 'pickle', to: 'admin', text: '세 분을 시트에 추가했습니다. 명단은 총 {지원자}(대구 {대구} · 부산 {부산})이 됐습니다.', t: '오늘' }
        ],
        activity: [
          { t: '오전 4:52', text: '구글 폼 지원자 확인', kind: '' },
          { t: '오전 4:58', text: '송호련·남건욱 님을 시트에 추가', kind: 'acc' },
          { t: '오전 5:10', text: '임철용 님을 시트에 추가 · 명단 9명', kind: 'acc' }
        ],
        deliverables: [
          { id: 'd1', name: '당근 지원자 관리명단 · 총 9명 (대구 5 · 부산 4)', meta: '크몽·정산 워커 · 오늘', badge: '반영 완료' }
        ]
      },
      {
        id: 'r-living', title: '생활비·전기세·월세 정산', tone: 't-amber',
        status: '승인 대기', stage: 4, agent: 'pickle',
        desc: '생활비 정산 시트에 2026-12 전기세 {전기세}(1인 {전기세1인})를 미결제로 올렸습니다. 10/29 78,680원 중복 여부 확인 대기.',
        approve: '확인 후 진행', deliver: '구글 시트 · 채팅',
        notes: '12월 합계 {월세합계} 중 관리비·전기세가 미결제입니다. 10/29 다이소·이마트 78,680원이 다이소 49,000 + 이마트 38,500과 겹치는지 확인이 필요합니다.',
        messages: [
          { id: 'm1', from: 'user', to: 'pickle', text: '전기세 37170이야. 아직 미결제야.', t: '오후 2:28' },
          { id: 'm2', from: 'user', to: 'pickle', text: '작업내역이라던지 생활비, 전기세 월세 이런 거 다 시트에도 올려야 해.', t: '오후 2:43' },
          { id: 'm3', from: 'pickle', to: 'admin', text: '월세·관리비 탭 2026-12 전기세 칸에 {전기세} · 1인 {전기세1인} · 미확인으로 넣었습니다. 생활비 현황판도 새로고침했습니다.', t: '오늘' }
        ],
        activity: [
          { t: '오후 2:28', text: '관리자가 12월 전기세 37,170원을 알려 줬습니다.', kind: 'acc' },
          { t: '오늘', text: '월세·관리비 탭 2026-12 전기세 칸 반영 (미확인)', kind: '' },
          { t: '오늘', text: '10/29 78,680원 중복 확인 대기', kind: '' }
        ],
        deliverables: [
          { id: 'd1', name: '생활비 정산 시트 · 2026-12 전기세 {전기세} 반영', meta: '크몽·정산 워커 · 오늘', badge: '반영 완료' },
          { id: 'd2', name: '생활비 요약 · 총 {생활비총} / 1인 {생활비1인}', meta: '생활비 정산!G1:H10', badge: '시트' }
        ]
      },
      {
        id: 'r-kmong', title: '크몽·숨고 실시간 의뢰 감시', tone: 't-violet',
        status: '진행 중', stage: 4, agent: 'pickle',
        desc: '크몽·숨고 새 의뢰를 1시간 주기로 감시하고 있습니다. 소액 미끼 의뢰 #874457은 제출 가격을 골라야 지원이 나갑니다.',
        approve: '확인 후 진행', deliver: '채팅 · 시트',
        notes: '감시 워커는 계속 돌고 있습니다. #874457과 새로 잡힌 의뢰는 가격을 고른 뒤 제안을 보냅니다.',
        messages: [
          { id: 'm1', from: 'pickle', to: 'admin', text: '1시간 주기 감시를 돌리고 있습니다. #874457 소액 미끼 의뢰가 제출 가격을 기다립니다.', t: '오늘' }
        ],
        activity: [
          { t: '오늘', text: '크몽·숨고 감시 조회 완료', kind: '' },
          { t: '오늘', text: '소액 미끼 #874457 제출 가격 선택 대기', kind: '' }
        ],
        deliverables: []
      },
      {
        id: 'r-story', title: 'Storytoob · 딩톡 매장 웹앱', tone: 't-teal',
        status: '진행 중', stage: 4, agent: 'pickle',
        desc: 'Storytoob 알리페이 매장 지도 601곳을 현장용 웹앱으로 배포했습니다. 딩톡 점검 목록과 대조되지 않은 523건이 남았습니다.',
        approve: '확인 후 진행', deliver: '지도 웹앱 · 시트',
        notes: '현장에서 매장명·주소를 다시 입력하지 않게 만든 지도입니다. 미매칭 523건은 현장 확인 뒤 목록에 붙입니다.',
        messages: [
          { id: 'm1', from: 'pickle', to: 'admin', text: '매장 지도 601곳을 배포했습니다. 딩톡 목록과 맞지 않는 523건은 현장 확인이 필요합니다.', t: '오늘' }
        ],
        activity: [
          { t: '오늘', text: '현장용 매장 지도 601곳 배포', kind: 'acc' },
          { t: '오늘', text: '미매칭 523건 목록 정리', kind: '' }
        ],
        deliverables: [
          { id: 'd1', name: '현장용 매장 지도 · 601곳', meta: 'Storytoob · 배포 완료', badge: '배포' }
        ]
      },
      {
        id: 'r-aws', title: 'AWS·보안·계정 점검', tone: 't-blue',
        status: '완료', stage: 4, agent: 'pickle',
        desc: 'AWS 계정 192274357347 요금 27,451원 납부 완료. PAYCO 유출 조회와 gslee0103@gmail.com 휴면 연장도 확인했습니다.',
        approve: '확인 후 진행', deliver: '채팅',
        notes: '세 건 모두 처리했습니다. 다음 요금일 전날 확인 일정만 남겨 두면 됩니다.',
        messages: [
          { id: 'm1', from: 'dots', to: 'admin', text: 'AWS 27,451원 납부, PAYCO 유출 조회, gslee0103@gmail.com 휴면 연장까지 끝났습니다.', t: '오늘' }
        ],
        activity: [
          { t: '오늘', text: 'AWS 요금 27,451원 납부', kind: 'acc' },
          { t: '오늘', text: 'PAYCO 유출 조회 · gslee0103@gmail.com 휴면 연장 확인', kind: 'acc' }
        ],
        deliverables: [
          { id: 'd1', name: 'AWS 192274357347 · 27,451원 납부 확인', meta: '줴줴이야 · 오늘', badge: '완료' },
          { id: 'd2', name: 'PAYCO 유출 조회 · gslee0103@gmail.com 휴면 연장', meta: '줴줴이야 · 오늘', badge: '완료' }
        ]
      }
    ],
    cards: [
      { id: 'c-jeongi', title: '12월 전기세 {전기세} 결제자 지정', desc: '1인 {전기세1인}. 결제자가 정해지면 월세·관리비 탭 상태를 정산 완료로 바꿉니다.', priority: 'high', col: 'review', roomId: 'r-living', tag: '생활비 정산', due: '', agent: 'pickle', status: 'approve', external: true },
      { id: 'c-dup', title: '10/29 78,680원 중복 확인', desc: '다이소·이마트 78,680원이 다이소 49,000 + 이마트 38,500과 겹치는지 확인이 필요합니다.', priority: 'mid', col: 'todo', roomId: 'r-living', tag: '생활비 정산', due: '', agent: 'pickle', status: 'wait', external: true },
      { id: 'c-herin', title: '해린봇 집 PC 반영 · 실방 확인', desc: '69a7327을 집 PC에 .업데이트하고 run_forever.bat 재실행. .화제던지기와 광고 #33/#31/#26 확인.', priority: 'urgent', col: 'doing', roomId: 'r-herin', tag: '해린봇', due: '', agent: 'muse', status: 'work', external: true },
      { id: 'c-herin2', title: '해린봇 69a7327 CI 통과', desc: '2,867개 테스트 통과 (run 49070364460, 4m22s). 집 PC 반영 전 단계.', priority: 'mid', col: 'done', roomId: 'r-herin', tag: '해린봇', due: '', agent: 'muse', status: 'done', external: true },
      { id: 'c-nam', title: '남건욱 님 연락처 문의 응대', desc: '지원자 시트 대구 5명 중 한 분. 문의에 답하고 면접 일정을 잡습니다.', priority: 'high', col: 'doing', roomId: 'r-jetti', tag: '제티 구인', due: '', agent: 'pickle', status: 'work', external: true },
      { id: 'c-alba', title: '알바천국 기업가입 확인', desc: '제티 사업자등록(658-77-00591)으로 기업회원 가입 승인 여부 확인.', priority: 'mid', col: 'todo', roomId: 'r-jetti', tag: '제티 구인', due: '', agent: 'pickle', status: 'wait', external: true },
      { id: 'c-appl', title: '지원자 명단 {지원자} 반영', desc: '대구 {대구} · 부산 {부산}. 지원자 명단 시트와 같은 값입니다.', priority: 'mid', col: 'done', roomId: 'r-jetti', tag: '제티 구인', due: '', agent: 'pickle', status: 'done', external: true },
      { id: 'c-kmong', title: '크몽 #874457 제출 가격 선택', desc: '소액 미끼 의뢰. 제출 가격을 골라야 지원이 나갑니다.', priority: 'urgent', col: 'todo', roomId: 'r-kmong', tag: '크몽·숨고', due: '', agent: 'pickle', status: 'wait', external: true },
      { id: 'c-kmong2', title: '크몽·숨고 1시간 감시 유지', desc: '감시 워커가 1시간 주기로 새 의뢰를 확인합니다.', priority: 'low', col: 'doing', roomId: 'r-kmong', tag: '크몽·숨고', due: '', agent: 'pickle', status: 'work', external: true },
      { id: 'c-story', title: 'Storytoob 미매칭 523건 처리', desc: '딩톡 점검 목록과 대조되지 않은 523건. 현장에서 매장명·주소를 확인합니다.', priority: 'high', col: 'doing', roomId: 'r-story', tag: 'Storytoob', due: '', agent: 'pickle', status: 'work', external: true },
      { id: 'c-story2', title: 'Storytoob 매장 지도 601곳 배포', desc: '내 위치·반경·하단 리스트가 있는 현장용 지도 웹앱.', priority: 'mid', col: 'done', roomId: 'r-story', tag: 'Storytoob', due: '', agent: 'pickle', status: 'done', external: true },
      { id: 'c-work', title: '작업 내역 시트 최신화', desc: '누적 {작업건수} · {작업비}. 새 작업이 있으면 작업 내역 탭에 추가합니다.', priority: 'mid', col: 'todo', roomId: 'r-living', tag: '작업비 정산', due: '', agent: 'pickle', status: 'wait', external: true },
      { id: 'c-aws', title: 'AWS 192274357347 요금 27,451원 납부', desc: '납부 완료. 연체 없이 정리했습니다.', priority: 'high', col: 'done', roomId: 'r-aws', tag: 'AWS·보안', due: '', agent: 'pickle', status: 'done', external: true },
      { id: 'c-aws2', title: 'PAYCO 유출 조회 · 휴면 연장', desc: 'PAYCO 유출 조회와 gslee0103@gmail.com 휴면 연장 확인.', priority: 'low', col: 'done', roomId: 'r-aws', tag: 'AWS·보안', due: '', agent: 'pickle', status: 'done', external: true }
    ],
    approvals: [
      { id: 'ap1', cardId: 'c-jeongi', roomId: 'r-living', title: '12월 전기세 {전기세} 결제자 지정', by: 'pickle', desc: '1인 {전기세1인}. 결제자를 정하면 월세·관리비 탭 상태를 정산 완료로 바꿉니다.', t: '오늘', done: false },
      { id: 'ap2', cardId: 'c-dup', roomId: 'r-living', title: '10/29 78,680원 중복 여부', by: 'pickle', desc: '다이소·이마트 78,680원과 다이소 49,000 + 이마트 38,500이 겹칩니다. 중복이면 한 줄을 지웁니다.', t: '오늘', done: false },
      { id: 'ap3', cardId: 'c-kmong', roomId: 'r-kmong', title: '크몽 #874457 제출 가격', by: 'pickle', desc: '소액 미끼 의뢰입니다. 제출 가격을 고르면 지원을 보냅니다.', t: '오늘', done: false },
      { id: 'ap4', cardId: 'c-herin', roomId: 'r-herin', title: '해린봇 실방 확인 결과', by: 'muse', desc: '집 PC .업데이트 뒤 .화제던지기와 광고 #33/#31/#26이 정상인지 알려 주세요.', t: '오늘', done: false }
    ],
    inbox: [
      { id: 'ib1', roomId: 'r-living', agent: 'pickle', title: '생활비 시트 확인 · 2026-12 전기세 {전기세}', desc: '미결제 상태로 올렸습니다. 결제자를 정하면 정산 완료로 바꿉니다.', t: '오늘', done: false },
      { id: 'ib2', roomId: 'r-kmong', agent: 'pickle', title: '크몽 #874457 가격 선택 대기', desc: '제출 가격을 고르면 제안을 보냅니다.', t: '오늘', done: false },
      { id: 'ib3', roomId: 'r-herin', agent: 'muse', title: '해린봇 실방 확인 · 광고 3건', desc: '69a7327을 집 PC에 올린 뒤 .화제던지기와 광고 #33/#31/#26을 확인해 주세요.', t: '오늘', done: false },
      { id: 'ib4', roomId: 'r-jetti', agent: 'pickle', title: '제티 지원자 명단 반영 완료', desc: '총 {지원자}(대구 {대구} · 부산 {부산}) 반영했습니다. 남건욱 님 문의가 남았습니다.', t: '오늘', done: true }
    ],
    channels: {
      work: [
        { id: 'w1', from: 'dots', text: '오늘 안건: 해린봇 69a7327 CI 통과(집 PC 반영 대기) · 제티 지원자 {지원자} 반영 · 12월 전기세 {전기세} 미결제 · 크몽 #874457 가격 대기.', t: '오늘' }
      ],
      free: []
    },
    floors: [
      {
        id: 7, code: '7F', name: '대표실 · 비서실', en: 'EXECUTIVE & SECRETARY', badge: '결제 2건', tone: 'pay',
        desc: '결제·승인 안건을 모읍니다. 12월 전기세는 {전기세}로 미결제, AWS 27,451원은 납부 완료.',
        done: [{ t: 'AWS 27,451원 납부 확인', m: '오늘' }, { t: 'gslee0103@gmail.com 휴면 연장', m: '오늘' }],
        live: [{ t: '12월 전기세 {전기세} 결제자 지정', m: '미결제' }, { t: '10/29 78,680원 중복 확인', m: '대기' }],
        agenda: [
          { id: 'a71', title: '12월 전기세 {전기세} 결제자 지정', tag: '결제', tone: 'pay', due: '미결제', done: false },
          { id: 'a72', title: '10/29 78,680원 중복 확인', tag: '결제', tone: 'pay', due: '대기', done: false },
          { id: 'a73', title: 'AWS 다음 요금 확인 일정', tag: '결제', tone: 'pay', due: '요금일 전날', done: false }
        ]
      },
      {
        id: 6, code: '6F', name: '사업실 · 구인', en: 'BUSINESS & HIRING', badge: '사업 3건', tone: 'biz',
        desc: '제티 구인과 크몽·숨고 외주를 돌립니다. 지원자 {지원자}(대구 {대구} · 부산 {부산}).',
        done: [{ t: '지원자 3명 시트 추가', m: '오늘 05:10' }, { t: '크몽·숨고 감시 유지', m: '오늘' }],
        live: [{ t: '남건욱 님 연락처 문의', m: '진행 중' }, { t: '크몽 #874457 제출 가격', m: '대기' }],
        agenda: [
          { id: 'a61', title: '남건욱 님 연락처 문의 응대', tag: '구인', tone: 'biz', due: '진행 중', done: false },
          { id: 'a62', title: '알바천국 기업가입 확인', tag: '구인', tone: 'biz', due: '대기', done: false },
          { id: 'a63', title: '크몽 #874457 제출 가격 선택', tag: '외주', tone: 'biz', due: '대기', done: false }
        ]
      },
      {
        id: 5, code: '5F', name: '소통방 · 해린봇', en: 'CHAT ROOM & BOT', badge: '실방 확인 대기', tone: 'cool',
        desc: '텔레그램 소통방 봇을 집 PC에서 돌립니다. 69a7327 CI 통과, 실방 확인만 남았습니다.',
        done: [{ t: '69a7327 CI 2,867개 통과', m: '오늘' }],
        live: [{ t: 'run_forever.bat 재실행', m: '집 PC' }, { t: '광고 #33/#31/#26 확인', m: '실방 대기' }],
        agenda: [
          { id: 'a51', title: '집 PC .업데이트 · run_forever.bat 재실행', tag: '자동화', tone: 'auto', due: '오늘', done: false },
          { id: 'a52', title: '.화제던지기 · 광고 #33/#31/#26 실방 확인', tag: '자동화', tone: 'auto', due: '오늘', done: false },
          { id: 'a53', title: '프리미엄 이모지 출력 확인', tag: '자동화', tone: 'auto', due: '대기', done: false }
        ]
      },
      {
        id: 4, code: '4F', name: '현장 · 매장', en: 'FIELD & STORES', badge: '601곳 배포', tone: 'content',
        desc: 'Storytoob·딩톡 매장 지도를 현장에서 씁니다. 601곳 배포, 미매칭 523건 처리 대기.',
        done: [{ t: '매장 지도 601곳 배포', m: '오늘' }],
        live: [{ t: '미매칭 523건 현장 확인', m: '대기' }],
        agenda: [
          { id: 'a41', title: '미매칭 523건 처리', tag: '현장', tone: 'content', due: '진행 중', done: false },
          { id: 'a42', title: '현장 의견 반영', tag: '현장', tone: 'content', due: '대기', done: false }
        ]
      },
      {
        id: 3, code: '3F', name: '서버 · 자동화', en: 'SERVER & AUTOMATION', badge: '감시 가동', tone: 'auto',
        desc: '쿠마몬봇(오라클)과 크몽 감시, 해린봇 하트비트가 도는 층입니다.',
        done: [{ t: '크몽·숨고 감시 가동', m: '오늘' }],
        live: [{ t: '쿠마몬봇 @kumamon_1bot', m: '오라클' }, { t: '크몽·숨고 감시', m: '1시간 주기' }],
        agenda: [
          { id: 'a31', title: '쿠마몬봇 접속 확인', tag: '자동화', tone: 'auto', due: '수시', done: false },
          { id: 'a32', title: '감시 워커 로그 확인', tag: '자동화', tone: 'auto', due: '매일', done: false }
        ]
      },
      {
        id: 2, code: '2F', name: '생활 · 정산', en: 'LIVING & SETTLEMENT', badge: '1인 {생활비1인}', tone: 'pay',
        desc: '생활비 {생활비총}을 3인 1/3로 정산합니다. 12월 월세·관리비 합계 {월세합계}.',
        done: [{ t: '12월 전기세 {전기세} 시트 반영', m: '오늘' }],
        live: [{ t: '10월·11월 정산', m: '완료' }, { t: '12월 관리비·전기세', m: '미결제' }],
        agenda: [
          { id: 'a21', title: '12월 전기세 결제자 지정', tag: '정산', tone: 'pay', due: '대기', done: false },
          { id: 'a22', title: '10/29 78,680원 중복 확인', tag: '정산', tone: 'pay', due: '대기', done: false },
          { id: 'a23', title: '1월 관리비·가스비 입력', tag: '정산', tone: 'pay', due: '1월', done: false }
        ]
      },
      {
        id: 1, code: '1F', name: '관제실', en: 'CONTROL ROOM', badge: 'LIVE', tone: 'auto',
        desc: '오늘 돌아가는 일을 한눈에 봅니다. 작업 누적 {작업건수} · {작업비}.',
        done: [{ t: '작업 내역 시트 {작업건수}', m: '오늘' }],
        live: [{ t: '크몽·숨고 감시', m: '1시간 주기' }, { t: '해린봇 하트비트', m: '5분 주기' }],
        agenda: [
          { id: 'a11', title: '작업 내역 마감 전 입력', tag: '자동화', tone: 'auto', due: '매일', done: false },
          { id: 'a12', title: '감시 로그 확인', tag: '자동화', tone: 'auto', due: '매일', done: false }
        ]
      }
    ]
  };

  /* ---------------- 실제 시트 값 (실시간 백엔드가 덮어쓴다) ---------------- */
  var LIVE = {
    '전기세': '37,170원', '전기세1인': '12,390원', '전기세상태': '미결제',
    '관리비': '60,000원', '관리비1인': '20,000원', '인터넷': '27,000원',
    '월세합계': '124,170원', '월세1인합계': '41,390원',
    '생활비총': '2,485,050원', '생활비1인': '828,350원',
    '지원자': '9명', '대구': '5명', '부산': '4명',
    '작업건수': '6,277건', '작업비': '10,121,300원', '결제테스트': '198건', '작업최근': '12/12'
  };
  var SRC = { mode: 'static', at: '', raw: null };
  var SNAP_AT = '12-13';

  function lv(t) {
    return String(t == null ? '' : t).replace(/\{([가-힣A-Za-z0-9_]+)\}/g, function (m, k) {
      return LIVE[k] == null ? m : LIVE[k];
    });
  }
  function num(n) {
    var s = String(Math.round(Number(n)));
    return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function won(n) { return n == null ? null : num(n) + '원'; }
  function ea(n) { return n == null ? null : num(n) + '건'; }
  function hhmm(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var h = d.getHours(), m = d.getMinutes();
    return (h < 10 ? '0' + h : h) + ':' + (m < 10 ? '0' + m : m);
  }
  function srcText() {
    if (SRC.mode === 'live') return '실시간 연동' + (SRC.at ? ' · ' + SRC.at : '');
    if (SRC.mode === 'stale') return '캐시 값' + (SRC.at ? ' · ' + SRC.at : '');
    return '정적 스냅샷 · ' + SNAP_AT + ' 기준';
  }
  function srcShort() {
    return SRC.mode === 'live' ? '실시간' : SRC.mode === 'stale' ? '캐시' : '스냅샷';
  }
  function srcHTML(cls) {
    return '<span class="' + (cls || 'src') + ' ' + SRC.mode + '"><i></i>' + esc(srcText()) + '</span>';
  }

  function applyLive(d) {
    if (!d || !d.source) return false;
    var L = d.living || {}, R = d.rent || {}, W = d.work || {}, A = d.applicants || {};
    if (L.total != null) LIVE['생활비총'] = won(L.total);
    if (L.one_third != null) LIVE['생활비1인'] = won(L.one_third);
    (R.items || []).forEach(function (it) {
      if (!it || !it.item) return;
      var amt = it.amount != null ? won(it.amount) : '미입력';
      var share = it.share != null ? won(it.share) : '—';
      if (it.item.indexOf('전기') >= 0) {
        LIVE['전기세'] = amt;
        LIVE['전기세1인'] = share;
        LIVE['전기세상태'] = it.settled ? '정산 완료' : '미결제';
      } else if (it.item.indexOf('관리') >= 0) {
        LIVE['관리비'] = amt;
        LIVE['관리비1인'] = share;
      } else if (it.item.indexOf('인터넷') >= 0) {
        LIVE['인터넷'] = amt;
      }
    });
    if (R.total != null) LIVE['월세합계'] = won(R.total);
    if (R.share_total != null) LIVE['월세1인합계'] = won(R.share_total);
    var T = W.totals || {};
    var cnt = T.count != null ? T.count : (W.calc || {}).count;
    if (cnt != null) LIVE['작업건수'] = ea(cnt);
    if (T.paytest != null) LIVE['결제테스트'] = ea(T.paytest);
    if (T.amount != null) LIVE['작업비'] = won(T.amount);
    if (W.latest_date) LIVE['작업최근'] = String(W.latest_date).slice(5).replace('-', '/');
    if (A.total != null) LIVE['지원자'] = A.total + '명';
    var reg = A.regions || {};
    if (reg['대구'] != null) LIVE['대구'] = reg['대구'] + '명';
    if (reg['부산'] != null) LIVE['부산'] = reg['부산'] + '명';
    SRC.raw = d;
    return true;
  }

  function pullLive(force) {
    if (!window.fetch) return;
    fetch('api/refresh' + (force ? '?t=' + Date.now() : ''), { headers: { 'Accept': 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function (d) {
        if (!applyLive(d)) throw new Error('shape');
        SRC.mode = d.stale ? 'stale' : 'live';
        SRC.at = hhmm(d.as_of);
        render();
      })
      .catch(function () {
        if (SRC.mode !== 'live' && SRC.mode !== 'stale') { SRC.mode = 'static'; render(); }
      });
  }

  /* ---------------- store ---------------- */
  var S;
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return null;
      var d = JSON.parse(raw);
      if (!d || !d.rooms) return null;
      return d;
    } catch (e) { return null; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { }
  }
  S = load() || JSON.parse(JSON.stringify(SEED));
  // 새 필드 보정
  S.floors = S.floors || SEED.floors;
  S.channels = S.channels || SEED.channels;
  S.approvals = S.approvals || [];

  function room(id) { return S.rooms.filter(function (r) { return r.id === id; })[0]; }
  function curRoom() { return room(S.roomId) || S.rooms[0]; }
  function floorOf(id) { return S.floors.filter(function (f) { return f.id === id; })[0] || S.floors[0]; }
  function statusCls(st) {
    return st === '응답 대기' ? 'wait' : st === '승인 대기' ? 'wait' : st === '완료' ? 'done'
      : st === '진행 중' ? 'live' : st === '중단' ? 'stop' : 'wait';
  }
  function statusChip(st) {
    return '<span class="chip ' + statusCls(st) + '">' + esc(st) + '</span>';
  }
  function roomStatusChip(st) {
    return '<span class="rb-badge ' + statusCls(st) + '">' + esc(st) + '</span>';
  }
  function addActivity(r, text, kind) {
    r.activity = r.activity || [];
    r.activity.push({ t: tNow(), text: text, kind: kind || '' });
  }
  function syncCards(r) {
    S.cards.forEach(function (c) {
      if (c.roomId !== r.id) return;
      if (r.status === '완료') { c.col = 'done'; c.status = 'done'; }
      else if (r.status === '중단') { c.status = ''; }
      else if (r.status === '승인 대기') { c.col = 'review'; c.status = 'approve'; }
      else {
        if (c.col === 'todo' || c.col === 'done') c.col = 'doing';
        c.status = r.status === '응답 대기' ? 'wait' : 'work';
      }
    });
  }

  function toast(msg) {
    var el = $('#toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; document.body.appendChild(el); }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('show'); }, 2100);
  }

  /* ---------------- 실제 연동 도우미 ---------------- */
  var HKEY = 'agentsroom.handoff.v2';

  function promptLink(tplId, labelHTML) {
    var tpl = document.getElementById(tplId);
    var a = tpl && tpl.content && tpl.content.firstElementChild;
    if (!a) return '';
    var el = a.cloneNode(true);
    if (labelHTML) el.innerHTML = labelHTML;
    return el.outerHTML;
  }

  function saveHandoff(r, text, to) {
    try {
      localStorage.setItem(HKEY, JSON.stringify({
        roomId: r.id, room: r.title, to: AGENTS[to] ? AGENTS[to].name : '전체',
        text: text, at: new Date().toISOString()
      }));
    } catch (e) { }
  }

  function handoffHTML(r) {
    return '<div class="handoff"><div class="hd-h">' + ic('save', 13) + '앱에 저장한 메모</div>' +
      '<div class="hd-t">' + esc(lv(r.handoff.text)) + '</div>' +
      '<div class="hd-n">이 화면은 메모를 저장만 합니다. 에이전트가 자동으로 답하지 않아요. 아래 버튼으로 줴줴이야에게 보내면 커밋·시트·연락 같은 실제 처리가 이어집니다.</div>' +
      '<div class="hd-a">' + promptLink('promptTpl') + '</div></div>';
  }

  function sourceModal() {
    var d = SRC.raw || {};
    function row(k, v) { return '<div class="meta-row">' + esc(k) + '<span class="mv">' + esc(v || '—') + '</span></div>'; }
    var rows = row('생활비 총액', LIVE['생활비총']) +
      row('생활비 1인 부담', LIVE['생활비1인']) +
      row('12월 월세·관리비 합계', LIVE['월세합계']) +
      row('12월 전기세', LIVE['전기세'] + ' · 1인 ' + LIVE['전기세1인'] + ' · ' + LIVE['전기세상태']) +
      row('지원자', LIVE['지원자'] + ' · 대구 ' + LIVE['대구'] + ' · 부산 ' + LIVE['부산']) +
      row('작업 누적', LIVE['작업건수'] + ' · ' + LIVE['작업비'] + ' · 결제테스트 ' + LIVE['결제테스트']);
    openModal(mHead('데이터 출처') +
      '<div class="m-body">' +
      '<div class="m-note" style="color:#b9bacb">' + esc(srcText()) + '</div>' +
      '<div class="meta">' + rows + '</div>' +
      '<div class="m-note">시트: 생활비 정산 및 작업비 · 당근 지원자 관리명단 (xeoxeom1212@gmail.com)</div>' +
      (d.as_of ? '<div class="m-note">시트를 읽은 시각 ' + esc(String(d.as_of).slice(0, 16).replace('T', ' ')) + '</div>' : '') +
      '<div class="m-note">피클 앱에서 열면 열 때마다 시트를 다시 읽습니다. GitHub Pages처럼 백엔드가 없는 곳에서는 마지막 배포 시점 값(정적 스냅샷)으로 보입니다.</div>' +
      '<div class="m-note">작업방 메모·카드 이동은 이 앱에 저장되는 기록입니다. 에이전트가 자동으로 답하지 않고, 실제 처리는 줴줴이야 채팅에서 이어집니다.</div>' +
      '</div><div class="m-foot"><button class="btn" data-act="modal-close">닫기</button>' +
      '<button class="btn primary" data-act="refresh">시트에서 다시 읽기</button></div>');
  }

  /* ---------------- shell ---------------- */
  function sidebarHTML() {
    var v = S.view;
    var inboxN = S.inbox.filter(function (i) { return !i.done; }).length;
    var apprN = S.approvals.filter(function (a) { return !a.done; }).length;
    var h = '<aside class="sb">';
    h += '<div class="sb-head"><div class="sb-logo">' + ic('chat', 18) + '</div>' +
      '<div class="sb-brand">Agents Room<small>AI Office 통합 워크스페이스</small></div></div>';
    h += '<button class="sb-new" data-act="new-room">' + ic('plus', 16) + '<span>새 작업방</span><span class="kbd">⌘ N</span></button>';
    h += '<nav class="sb-nav">';
    h += navItem('office', 'building', 'AI 오피스', v === 'office' ? 'on' : '', '<span class="lead">7F</span>');
    h += navItem('inbox', 'inbox', 'Inbox', v === 'inbox' ? 'on' : '', inboxN ? '<span class="cnt">' + inboxN + '</span>' : '');
    h += navItem('kanban', 'board', '칸반 보드', v === 'kanban' ? 'on' : '', '<span class="cnt">' + S.cards.length + '</span>');
    h += navItem('rooms', 'grid', '모든 작업방', v === 'rooms' ? 'on' : '', '');
    h += navItem('approvals', 'checkc', '승인함', v === 'approvals' ? 'on' : '', apprN ? '<span class="cnt acc">' + apprN + '</span>' : '');
    h += navItem('agents', 'users', '에이전트', v === 'agents' ? 'on' : '', '');
    h += '</nav>';
    h += '<div class="sb-sec">채널<span class="plus" data-act="chan-add">' + ic('plus', 14) + '</span></div>';
    h += '<button class="sb-chan ' + (v === 'channel:work' ? 'on' : '') + '" data-view="channel:work"><span class="hash">#</span>업무</button>';
    h += '<button class="sb-chan ' + (v === 'channel:free' ? 'on' : '') + '" data-view="channel:free"><span class="hash">#</span>자유대화</button>';
    h += '<div class="sb-sec">최근 작업방</div><div class="sb-recent">';
    S.rooms.forEach(function (r) {
      var on = (v === 'room' && r.id === S.roomId) ? 'on' : '';
      h += '<button class="sb-room ' + on + '" data-room="' + r.id + '"><span class="ri">' + ic('doc', 15) + '</span>' +
        '<span class="nm">' + esc(r.title) + '</span><span class="st ' + r.tone + '"></span></button>';
    });
    h += '</div>';
    h += '<div class="sb-src-wrap"><button class="sb-src ' + SRC.mode + '" data-act="src"><i></i>' + esc(srcText()) + '</button></div>';
    h += '<div class="sb-foot"><button class="sb-user" data-act="profile"><span class="avatar">' + ic('users', 16) + '</span>' +
      '<span><span class="u1">관리자</span><br><span class="u2">내 Mac</span></span><span class="gear" data-act="profile">' + ic('gear', 16) + '</span></button></div>';
    h += '</aside>';
    return h;
    function navItem(view, icon, label, on, extra) {
      return '<button class="sb-item ' + on + '" data-view="' + view + '">' + ic(icon, 18) + '<span>' + label + '</span>' + (extra || '') + '</button>';
    }
  }

  function mobileTopHTML() {
    var title = S.view === 'room' ? 'Agents Room'
      : S.view === 'kanban' ? '칸반 보드'
        : S.view === 'office' ? 'AI 오피스'
          : S.view === 'inbox' ? 'Inbox'
            : S.view === 'rooms' ? '모든 작업방'
              : S.view === 'approvals' ? '승인함'
                : S.view === 'agents' ? '에이전트'
                  : S.view.indexOf('channel:') === 0 ? '#' + (S.view.split(':')[1] === 'work' ? ' 업무' : ' 자유대화') : 'Agents Room';
    var right = '<button class="mt-src ' + SRC.mode + '" data-act="src" aria-label="데이터 출처">' + srcShort() + '</button>';
    if (S.view === 'kanban') right += '<button class="mt-btn" data-act="new-card" aria-label="새 카드">' + ic('plus', 16) + '</button>';
    return '<div class="m-top"><button class="mt-btn" data-act="nav" aria-label="메뉴">' + ic('menu', 17) + '</button>' +
      '<div class="mt-title">' + esc(title) + '</div><div class="mt-right">' + right + '</div></div>';
  }

  function tabbarHTML() {
    function b(view, icon, label, on, badge) {
      return '<button class="' + (on ? 'on' : '') + '" data-view="' + view + '"><span class="ic">' + ic(icon, 21) +
        (badge ? '<span class="bdg">' + badge + '</span>' : '') + '</span><span>' + label + '</span></button>';
    }
    var apprN = S.approvals.filter(function (a) { return !a.done; }).length;
    return '<nav class="tabbar">' +
      b('room', 'chat', '작업방', S.view === 'room') +
      b('kanban', 'board', '칸반', S.view === 'kanban') +
      b('office', 'building', '오피스', S.view === 'office') +
      b('approvals', 'checkc', '승인함', S.view === 'approvals', apprN || '') +
      '<button data-act="nav"><span class="ic">' + ic('menu', 21) + '</span><span>더보기</span></button>' +
      '</nav>';
  }

  /* ---------------- room ---------------- */
  function pipelineHTML(r) {
    var h = '<div class="pipeline">';
    STAGES.forEach(function (s, i) {
      var active = (r.agent === s.key) || (r.stage === i + 1 && !r.agent);
      h += '<button class="stage ' + (active ? 'active' : '') + '" data-stage="' + (i + 1) + '" data-agent="' + s.key + '" aria-label="' + s.name + ' 단계">' +
        '<span class="av-wrap"><span class="av">' + charSVG(s.key, 66) + '</span>' +
        '<span class="role-chip">' + ic(s.icon, 12) + '</span></span>' +
        '<span class="stage-name">' + AGENTS[s.key].name + '</span>' +
        '<span class="stage-role">' + esc(AGENTS[s.key].role) + '</span></button>';
      if (i < 3) h += '<span class="link ' + (r.stage > i + 1 ? 'done' : '') + '"></span>';
    });
    return h + '</div>';
  }

  function messageHTML(m) {
    var isUser = m.from === 'user' || m.from === 'admin';
    var fromName = isUser ? '관리자' : AGENTS[m.from] ? AGENTS[m.from].name : m.from;
    var toName = m.to === 'admin' || m.to === 'user' ? '관리자' : AGENTS[m.to] ? AGENTS[m.to].name : '전체';
    var avKey = isUser ? 'user' : m.from;
    var avHTML = isUser ? '<span class="msg-av">' + ic('users', 15) + '</span>'
      : '<span class="msg-av a-' + m.from + '">' + charSVG(m.from, 24) + '</span>';
    return '<div class="msg ' + (isUser ? 'user' : 'agent') + '">' + avHTML +
      '<div class="msg-body"><div class="msg-head">' +
      '<span class="msg-from">' + esc(fromName) + '</span>' +
      '<span class="msg-arrow">→</span>' +
      '<span class="msg-to">' + esc(toName) + '</span>' +
      '<span class="msg-time">' + esc(m.t || '') + '</span></div>' +
      '<div class="msg-text">' + esc(lv(m.text)) + '</div></div></div>';
  }

  function feedHTML(r) {
    if (S.roomTab === 'deliv') {
      if (!r.deliverables || !r.deliverables.length) {
        return '<div class="feed"><div class="empty" style="margin:auto"><div class="ei">' + ic('folder', 24) + '</div>' +
          '<b>아직 결과물이 없어요</b><span>에이전트가 결과물을 올리면 여기에 모입니다.</span>' +
          '<div style="margin-top:14px"><button class="btn" data-act="ask-deliver">결과물 요청하기</button></div></div></div>';
      }
      return '<div class="feed"><div class="deliv">' + r.deliverables.map(function (d) {
        return '<button class="deliv-item" data-act="open-deliver"><span class="deliv-ic">' + ic('doc', 18) + '</span>' +
          '<span><span class="deliv-t">' + esc(lv(d.name)) + '</span><span class="deliv-m">' + esc(lv(d.meta)) + '</span></span>' +
          '<span class="deliv-b">' + esc(d.badge || '완료') + '</span></button>';
      }).join('') + '</div></div>';
    }
    if (S.roomTab === 'act') {
      return '<div class="feed"><div class="timeline">' + (r.activity || []).slice().reverse().map(function (a) {
        return '<div class="tl-item"><span class="tl-dot ' + (a.kind === 'acc' ? 'acc' : '') + '">' + ic('checkc', 11) + '</span>' +
          '<div class="tl-body"><div class="tl-t">' + esc(lv(a.text)) + '</div><div class="tl-w">' + esc(a.t) + '</div></div></div>';
      }).join('') + '</div></div>';
    }
    var msgs = r.messages || [];
    var body = msgs.length ? msgs.map(messageHTML).join('')
      : '<div class="feed-empty"><div class="ei">' + ic('chat', 24) + '</div>아직 대화가 없어요.<br>아래에 수정할 내용을 입력해 보세요.</div>';
    if (r.status === '중단') {
      body += '<div class="msg sys">작업이 중단되었습니다. 다시 시작하면 이어서 진행됩니다.</div>';
    }
    if (r.handoff) body += handoffHTML(r);
    return '<div class="feed" id="feed">' + body + '</div>';
  }

  function composerHTML(r) {
    var target = S.mentionTo || 'dots';
    var tName = target === 'all' ? '전체' : AGENTS[target] ? AGENTS[target].name : '줴줴이야';
    var menu = '<div class="mention-menu" id="mentionMenu">';
    Object.keys(AGENTS).forEach(function (k) {
      menu += '<button class="mention-item ' + (target === k ? 'on' : '') + '" data-act="mention" data-to="' + k + '">' +
        '<span class="mi">' + charSVG(k, 17) + '</span>' + AGENTS[k].name + '</button>';
    });
    menu += '<button class="mention-item ' + (target === 'all' ? 'on' : '') + '" data-act="mention" data-to="all"><span class="all">@</span>전체</button></div>';
    return '<div class="composer-wrap"><div class="composer">' +
      '<div class="mention"><button class="mention-btn" data-act="mention-toggle" aria-haspopup="true">@<span id="mentionLabel">' + esc(tName) + '</span><span class="caret">▼</span></button>' + menu + '</div>' +
      '<textarea class="cin" id="cin" rows="1" placeholder="담당에게 남길 메모" aria-label="메모 입력"></textarea>' +
      '<button class="send" id="sendBtn" data-act="send" aria-label="전송">' + ic('send', 16) + '</button>' +
      '</div><div class="composer-hint"><span>Enter 로 앱에 저장</span><span class="dotsep"></span><span>Shift + Enter 줄바꿈</span><span class="dotsep"></span><span>@ 로 담당 지정</span></div></div>';
  }

  function railHTML(r) {
    var agent = AGENTS[r.agent || 'dots'];
    var stWord = r.status;
    var head = r.status === '완료' ? '완료된 작업방' : agent.name + ' · ' + agent.role;
    var h = '<aside class="rail" id="rail">';
    h += '<div class="rail-title">작업 관리</div>';
    h += '<div class="status-card"><div class="sc-head">' + ic('chat', 16) + '<span>' + esc(head) + '</span></div>' +
      '<div class="sc-desc">' + esc(lv(r.notes || '')) + '</div><div class="sc-actions">' +
      (r.status === '완료'
        ? '<button class="btn primary" data-act="todeliv">' + ic('folder', 15) + '결과물 보기</button>'
        : promptLink('promptTpl', ic('chat', 15) + '이어서 처리 요청')) +
      '<button class="btn" data-act="copy">' + ic('copy', 15) + '요청문 복사</button></div></div>';

    h += '<div class="rail-block"><div class="rb-h"><span class="t">담당 에이전트</span><span class="v">' + esc(agent.name) + '</span></div><div class="steps">';
    STAGES.forEach(function (s, i) {
      var cls = r.agent === s.key ? 'on' : '';
      h += '<button class="step ' + cls + '" data-stage="' + (i + 1) + '">' +
        '<span class="si">' + ic(s.icon, 15) + '</span><span class="sname">' + s.name + '</span>' +
        '<span class="sagent">' + AGENTS[s.key].name + '<span class="chev">' + ic('chev', 11) + '</span></span></button>';
    });
    h += '</div></div>';

    h += '<div class="meta">' +
      '<div class="meta-row">' + ic('checkc', 14) + '확인 방식<span class="mv">' + esc(r.approve || '확인 후 진행') + '</span></div>' +
      '<div class="meta-row">' + ic('plane', 14) + '기록 방식<span class="mv">' + esc(r.deliver || '채팅 · 시트') + '</span></div>' +
      '<div class="meta-row">' + ic('info', 14) + '데이터 출처<span class="mv">' + esc(srcText()) + '</span></div>' +
      '</div>';

    h += '<div class="rail-actions"><button class="btn" data-view="inbox">' + ic('inbox', 15) + '수신함 열기</button>' +
      (r.status === '완료' ? '' : '<button class="stop-btn" data-act="stop"><span class="sc-ic">■</span>작업 중단</button>') +
      '</div></aside>';
    return h;
  }

  function roomHTML() {
    var r = curRoom();
    var h = '<div class="room"><div class="room-main">';
    h += '<div class="rb-head"><div class="rb-title">' + esc(lv(r.title)) + '</div>' + roomStatusChip(r.status) + '<span class="rb-src">' + srcHTML('src sm') + '</span>' +
      '<div class="rb-actions">' +
      '<button class="btn pause" data-act="pause">' + ic('pause', 14) + '<span>' + (r.paused ? '재개' : '일시 정지') + '</span></button>' +
      '<button class="win" data-act="window" aria-label="창 전환">' + ic('win', 16) + '</button>' +
      '<button class="rail-open win" data-act="rail" aria-label="작업 관리">' + ic('sliders', 16) + '</button>' +
      '<button class="more" data-act="room-menu" aria-label="더보기">' + ic('more', 18) + '</button></div></div>';
    h += pipelineHTML(r);
    h += '<div class="rtabs">' +
      '<button class="rtab ' + (S.roomTab === 'talk' ? 'on' : '') + '" data-act="rtab" data-tab="talk">팀 대화</button>' +
      '<button class="rtab ' + (S.roomTab === 'deliv' ? 'on' : '') + '" data-act="rtab" data-tab="deliv">결과물 <span class="n">' + (r.deliverables ? r.deliverables.length : 0) + '</span></button>' +
      '<button class="rtab ' + (S.roomTab === 'act' ? 'on' : '') + '" data-act="rtab" data-tab="act">활동 기록</button></div>';
    h += feedHTML(r);
    if (S.roomTab === 'talk') h += composerHTML(r);
    h += '</div>' + railHTML(r) + '</div>';
    return h;
  }

  /* ---------------- kanban ---------------- */
  function cardHTML(c) {
    var p = PRI[c.priority] || PRI.mid;
    var statusMap = { wait: '대기', approve: '확인 대기', done: '완료', work: '작업 중' };
    var h = '<div class="kcard" draggable="true" data-card="' + c.id + '" tabindex="0" role="button" aria-label="카드: ' + esc(c.title) + '">';
    h += '<div class="kcard-top"><span class="pri ' + p.cls + '">' + p.label + '</span>' +
      '<span class="grip">' + ic('grip', 14) + '</span>' +
      '<button class="kmore" data-act="card-menu" data-id="' + c.id + '" aria-label="카드 메뉴">' + ic('more', 15) + '</button></div>';
    h += '<div class="kc-title">' + esc(lv(c.title)) + '</div>';
    if (c.desc) h += '<div class="kc-desc">' + esc(lv(c.desc)) + '</div>';
    if (c.tag || c.due) {
      h += '<div class="kc-meta">';
      if (c.tag) h += '<div class="r">' + ic('tag', 12) + esc(lv(c.tag)) + '</div>';
      if (c.due) h += '<div class="r">' + ic('cal', 12) + esc(c.due) + '</div>';
      h += '</div>';
    }
    if (c.roomId) {
      var linked = room(c.roomId);
      if (linked) {
        h += '<div class="kc-link">' + ic('link', 12) + '작업방 연결<span style="margin-left:auto;color:#9a9cad">' + esc(lv(linked.title)) + '</span></div>';
      } else {
        h += '<div class="kc-link">' + ic('link', 12) + '작업방 연결</div>';
      }
    }
    if (c.agent) {
      h += '<div class="kc-foot"><span class="kc-av">' + charSVG(c.agent, 19) + '</span><span class="kc-agent">' + AGENTS[c.agent].name + '</span>' +
        '<span class="kc-status ' + (c.status || '') + '">' + (statusMap[c.status] || '') + '</span></div>';
    }
    h += '<div class="kc-menu" data-menu="' + c.id + '">' +
      (c.roomId ? '<button data-act="card-open" data-id="' + c.id + '">' + ic('arrow', 13) + '작업방 열기</button>' : '') +
      '<button data-act="card-edit" data-id="' + c.id + '">' + ic('edit', 13) + '수정</button>' +
      PORTS.map(function (p2) {
        if (p2.key === c.col) return '';
        return '<button data-act="card-move" data-id="' + c.id + '" data-col="' + p2.key + '">' + ic('arrow', 13) + p2.name + '으로</button>';
      }).join('') +
      '<button class="del" data-act="card-del" data-id="' + c.id + '">' + ic('trash', 13) + '삭제</button></div>';
    h += '</div>';
    return h;
  }

  function kanbanHTML() {
    var q = (S.kanbanQuery || '').toLowerCase();
    var list = S.cards.filter(function (c) {
      if (S.kanbanExternal && !c.roomId) return false;
      if (q && (c.title + ' ' + (c.desc || '') + ' ' + (c.tag || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var h = '<div class="kb"><div class="kb-head">';
    h += '<div class="kb-title">칸반 보드 <span class="kb-count" id="kbCount">' + list.length + '</span></div>';
    h += '<div class="kb-tools">' +
      '<button class="switch ' + (S.kanbanExternal ? 'on' : '') + '" data-act="ext-toggle" role="switch" aria-checked="' + (S.kanbanExternal ? 'true' : 'false') + '"><span class="track"></span>외부 요청만</button>' +
      '<label class="search">' + ic('search', 15) + '<input id="kbSearch" placeholder="업무 검색" value="' + esc(S.kanbanQuery || '') + '" aria-label="업무 검색"></label>' +
      '<button class="btn primary" data-act="new-card">' + ic('plus', 15) + '새 카드</button></div></div>';
    h += '<div class="kb-sub">' + ic('info', 13) + '카드는 드래그로 옮깁니다. 작업방과 연결된 카드는 담당과 진행 상태를 따릅니다. ' + srcHTML('src sm') + '</div>';
    h += '<div class="board" id="board">';
    PORTS.forEach(function (p) {
      var items = list.filter(function (c) { return c.col === p.key; });
      h += '<section class="col ' + p.key + '" data-col="' + p.key + '"><div class="col-head">' +
        '<span class="col-ic">' + portIcon(p.key) + '</span><span class="cn">' + p.name + '</span>' +
        '<span class="cc">' + items.length + '</span>' +
        '<button class="cadd" data-act="col-add" data-col="' + p.key + '" aria-label="' + p.name + '에 카드 추가">' + ic('plus', 14) + '</button></div>' +
        '<div class="col-body" data-col="' + p.key + '" role="list" aria-label="' + p.name + ' 카드 목록">' +
        (items.length ? items.map(cardHTML).join('') : '<div class="col-empty">카드가 없습니다</div>') +
        '</div></section>';
    });
    return h + '</div></div>';
  }
  function portIcon(k) {
    if (k === 'todo') return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="8"/></svg>';
    if (k === 'doing') return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" stroke="none"/></svg>';
    if (k === 'review') return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 8 8h-8z" fill="currentColor" stroke="none"/></svg>';
    return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 12.5 3.6 3.6L18 7.5"/></svg>';
  }

  /* ---------------- office ---------------- */
  function officeHTML() {
    var f = floorOf(S.floor);
    var doneCount = f.agenda.filter(function (a) { return a.done; }).length;
    var openItems = f.agenda.filter(function (a) { return !S.hideDone || !a.done; });
    var remain = f.agenda.length - doneCount;
    var h = '<div class="office"><div class="of-top">' +
      '<button class="of-menu" data-act="nav" aria-label="메뉴">' + ic('menu', 15) + '</button>' +
      '<div class="of-brand"><span class="bl">🏢</span>Pray Office</div>' +
      '<span class="of-live"><i></i>운영 중</span><span class="of-src ' + SRC.mode + '" data-act="src">' + srcShort() + '</span><span class="of-seen" id="ofSeen">' + esc(srcText()) + '</span>' +
      '<div class="of-tools"><button class="of-refresh" data-act="of-refresh">새로고침</button>' +
      '<button class="of-dots" data-act="of-more" aria-label="더보기">' + ic('more', 18) + '</button></div></div>';

    h += '<div class="of-body"><div class="floors">';
    S.floors.slice().sort(function (a, b) { return b.id - a.id; }).forEach(function (fl) {
      var on = fl.id === f.id;
      var tone = fl.tone === 'pay' ? 'hot' : fl.tone === 'cool' ? 'cool' : '';
      h += '<button class="floor ' + (on ? 'on' : '') + '" data-floor="' + fl.id + '">' +
        '<span class="fl">' + fl.code + '</span><span class="fm"><span class="ft">' + esc(lv(fl.name)) + '</span>' +
        '<span class="fb ' + tone + '">' + esc(lv(fl.badge)) + '</span></span></button>';
    });
    h += '</div>';

    h += '<div class="of-main"><div class="of-head"><div>' +
      '<div class="of-crumb">' + f.code + ' · ' + f.en + '</div>' +
      '<h1 class="of-h1">' + f.code + ' ' + esc(lv(f.name)) + '</h1>' +
      '<p class="of-desc">' + esc(lv(f.desc)) + '</p></div>' +
      '<div class="of-pills">' +
      '<button class="pill ' + (S.officeMode === 'night' ? 'night' : 'live') + '" data-act="of-mode">' +
      (S.officeMode === 'night' ? '🌙 야경' : '☀️ 주간') + '</button>' +
      '<span class="pill count">' + esc(lv(f.badge)) + '</span></div></div>';

    h += '<div class="scene-wrap">' +
      '<div class="floaters">' +
      '<div class="fl-card"><div class="fl-h"><i class="d"></i>DONE 최근 처리한 일</div>' +
      (f.done.length ? f.done.map(function (d) {
        return '<div class="fl-row done"><span class="fl-t">' + esc(lv(d.t)) + '</span><span class="fl-m">' + esc(lv(d.m)) + '</span></div>';
      }).join('') : '<div class="fl-empty">최근 처리한 일이 없습니다</div>') + '</div>' +
      '<div class="fl-card"><div class="fl-h"><i class="l"></i>LIVE 실행·예정</div>' +
      (f.live.length ? f.live.map(function (d) {
        return '<div class="fl-row"><span class="fl-t">' + esc(lv(d.t)) + '</span><span class="fl-m">' + esc(lv(d.m)) + '</span></div>';
      }).join('') : '<div class="fl-empty">예정된 실행이 없습니다</div>') + '</div>' +
      '</div>' +
      (window.AOScene ? window.AOScene.render(f.id, S.officeMode) : '') +
      '<div class="scene-badge"><i></i>' + f.code + ' LIVE FLOOR · ' + (S.officeMode === 'night' ? '야간 조명' : '주간 조명') + '</div>' +
      '</div>';

    h += '<div class="agenda"><div class="ag-head"><span class="ag-title">' + f.code + ' 안건 · 할 일</span>' +
      '<button class="ag-toggle ' + (S.hideDone ? 'on' : '') + '" data-act="hide-done"><span class="cb">' + (S.hideDone ? ic('check', 9) : '') + '</span>완료 숨기기</button>' +
      '<span class="ag-count">' + remain + '건</span></div>' +
      '<div class="ag-list">' + openItems.map(function (a) {
        return '<button class="ag-item ' + (a.done ? 'done' : '') + '" data-act="agenda" data-agid="' + a.id + '">' +
          '<span class="cb">' + (a.done ? ic('check', 10) : '') + '</span>' +
          '<span style="min-width:0"><span class="at">' + esc(lv(a.title)) + '</span>' +
          '<span class="am"><span class="tag ' + a.tone + '">' + esc(lv(a.tag)) + '</span>' +
          (a.due ? '<span class="ag-due">' + esc(lv(a.due)) + '</span>' : '') + '</span></span></button>';
      }).join('') + '</div></div>';

    h += '</div></div></div>';
    return h;
  }

  /* ---------------- list views ---------------- */
  function inboxHTML() {
    var h = '<div class="vp"><div class="vp-head"><div class="vp-title">Inbox <span class="n">' + S.inbox.filter(function (i) { return !i.done; }).length + '</span></div>' +
      '<div class="vp-tools"><button class="btn" data-act="inbox-all">모두 확인</button></div></div>' +
      '<div class="vp-sub">에이전트가 확인을 기다리는 항목입니다. ' + srcHTML('src sm') + '</div><div class="vp-body">';
    if (!S.inbox.length) h += emptyHTML('inbox', '수신함이 비어 있어요', '새 요청이 오면 여기에 쌓입니다.');
    S.inbox.forEach(function (i) {
      var r = room(i.roomId);
      h += '<button class="row-card" data-act="inbox-open" data-id="' + i.id + '">' +
        '<span class="row-ic ' + (i.done ? 'green' : 'amber') + '">' + ic(i.done ? 'checkc' : 'inbox', 17) + '</span>' +
        '<span class="row-main"><span class="row-t">' + esc(lv(i.title)) + '</span><span class="row-d">' + esc(lv(i.desc)) + '</span>' +
        '<span class="row-m">' + esc(i.t) + (r ? ' · ' + esc(lv(r.title)) : '') + '</span></span>' +
        '<span class="row-side">' + (i.done ? '<span class="chip done">확인함</span>' : '<span class="chip wait">대기</span>') + '</span></button>';
    });
    return h + '</div></div>';
  }

  function roomsHTML() {
    var h = '<div class="vp"><div class="vp-head"><div class="vp-title">모든 작업방 <span class="n">' + S.rooms.length + '</span></div>' +
      '<div class="vp-tools"><button class="btn primary" data-act="new-room">' + ic('plus', 15) + '새 작업방</button></div></div>' +
      '<div class="vp-sub">작업방마다 담당 에이전트와 실제 진행 상태를 봅니다. ' + srcHTML('src sm') + '</div><div class="vp-body"><div class="rooms-grid">';
    S.rooms.forEach(function (r) {
      h += '<button class="room-card" data-room="' + r.id + '">' +
        '<span class="rc-top"><span class="rc-title">' + esc(lv(r.title)) + '</span>' +
        '<span style="margin-left:auto">' + statusChip(r.status) + '</span></span>' +
        '<span class="rc-desc">' + esc(lv(r.desc)) + '</span>' +
        '<span class="rc-pipe">';
      STAGES.forEach(function (s, i) {
        h += '<span class="rc-node ' + (r.stage === i + 1 ? 'on' : r.stage > i + 1 ? 'done' : '') + '">' + charSVG(s.key, 17) + '</span>';
        if (i < 3) h += '<span class="rc-line"></span>';
      });
      var n = (r.messages || []).length;
      h += '</span><span class="rc-foot">' + (r.activity && r.activity.length ? esc(r.activity[r.activity.length - 1].t) : '') +
        ' · 메시지 ' + n + '<span class="right">' + ic('chev', 13) + '</span></span></button>';
    });
    return h + '</div></div></div>';
  }

  function approvalsHTML() {
    var open = S.approvals.filter(function (a) { return !a.done; });
    var h = '<div class="vp"><div class="vp-head"><div class="vp-title">승인함 <span class="n">' + open.length + '</span></div></div>' +
      '<div class="vp-sub">에이전트가 올린 확인 요청입니다. 확인하면 카드가 완료로 이동하고, 실제 처리는 줴줴이야 채팅에서 이어집니다. ' + srcHTML('src sm') + '</div><div class="vp-body">';
    if (!S.approvals.length) h += emptyHTML('checkc', '승인할 항목이 없어요', '에이전트가 결과를 올리면 여기에 표시됩니다.');
    S.approvals.forEach(function (a) {
      var r = room(a.roomId);
      h += '<div class="row-card" style="align-items:flex-start">' +
        '<span class="row-ic ' + (a.done ? 'green' : 'amber') + '">' + ic('checkc', 17) + '</span>' +
        '<span class="row-main"><span class="row-t">' + esc(lv(a.title)) + '</span><span class="row-d">' + esc(lv(a.desc)) + '</span>' +
        '<span class="row-m">' + (AGENTS[a.by] ? AGENTS[a.by].name : a.by) + ' · ' + esc(a.t) + (r ? ' · ' + esc(lv(r.title)) : '') + '</span></span>' +
        '<span class="row-side" style="flex-direction:column;align-items:flex-end;gap:6px">' +
        (a.done ? '<span class="chip done">승인 완료</span>'
          : '<button class="btn sm primary" data-act="approve" data-id="' + a.id + '">확인</button>' +
          '<button class="btn sm" data-act="reject" data-id="' + a.id + '">나중에</button>') +
        '</span></div>';
    });
    return h + '</div></div>';
  }

  function agentsHTML() {
    var h = '<div class="vp"><div class="vp-head"><div class="vp-title">에이전트</div></div>' +
      '<div class="vp-sub">지금 함께 일하는 담당입니다. 실제 처리는 줴줴이야 채팅을 거칩니다.</div><div class="vp-body"><div class="agents-grid">';
    Object.keys(AGENTS).forEach(function (k) {
      var a = AGENTS[k];
      var doing = S.rooms.filter(function (r) { return r.agent === k && r.status !== '완료'; }).length;
      var done = S.cards.filter(function (c) { return c.agent === k && c.col === 'done'; }).length;
      h += '<div class="agent-card"><div class="agent-top"><span class="agent-av">' + charSVG(k, 40) + '</span>' +
        '<span><span class="agent-name">' + a.name + '</span><span class="agent-role">' + a.role + '</span></span>' +
        '<span style="margin-left:auto"><button class="btn sm" data-act="agent-open" data-agent="' + k + '">보기</button></span></div>' +
        '<div class="agent-bio">' + a.bio + '</div>' +
        '<div class="agent-stats"><span class="stat">진행 <b>' + doing + '</b></span><span class="stat">완료 <b>' + done + '</b></span>' +
        '<span class="stat">역할 <b>' + esc(a.role) + '</b></span></div></div>';
    });
    return h + '</div></div></div>';
  }

  function channelHTML(key) {
    var list = S.channels[key] || [];
    var name = key === 'work' ? '업무' : '자유대화';
    var h = '<div class="vp chan"><div class="vp-head"><div class="vp-title"><span style="color:#8a8c9e">#</span>' + name + '</div>' +
      '<div class="vp-tools"><span class="chip live">' + list.length + '개 메시지</span></div></div>' +
      '<div class="vp-sub">' + (key === 'work' ? '에이전트와 업무 이야기를 나누는 채널입니다.' : '잡담과 아이디어를 남기는 채널입니다.') + '</div>';
    h += '<div class="feed">' + list.map(function (m) {
      var nm = m.from === 'admin' ? '관리자' : (AGENTS[m.from] ? AGENTS[m.from].name : m.from);
      return '<div class="chan-msg"><span class="chan-av">' + esc(nm.slice(0, 1)) + '</span>' +
        '<span class="msg-body"><span class="msg-head"><span class="msg-from">' + esc(nm) + '</span><span class="msg-time">' + esc(m.t) + '</span></span>' +
        '<span class="msg-text">' + esc(lv(m.text)) + '</span></span></div>';
    }).join('') + '</div>';
    h += '<div class="composer-wrap"><div class="composer">' +
      '<textarea class="cin" id="chanIn" rows="1" placeholder="#' + name + '에 메시지 보내기" aria-label="메시지"></textarea>' +
      '<button class="send" data-act="chan-send" data-chan="' + key + '" aria-label="전송">' + ic('send', 16) + '</button></div></div>';
    return h + '</div>';
  }

  function emptyHTML(icon, title, sub) {
    return '<div class="empty"><div class="ei">' + ic(icon, 24) + '</div><b>' + title + '</b><span>' + sub + '</span></div>';
  }

  /* ---------------- render ---------------- */
  function viewHTML() {
    switch (S.view) {
      case 'kanban': return kanbanHTML();
      case 'office': return officeHTML();
      case 'inbox': return inboxHTML();
      case 'rooms': return roomsHTML();
      case 'approvals': return approvalsHTML();
      case 'agents': return agentsHTML();
      default:
        if (S.view.indexOf('channel:') === 0) return channelHTML(S.view.split(':')[1]);
        return roomHTML();
    }
  }

  function render() {
    var app = $('#app');
    if (!app) return;
    var draft = '';
    var cur = $('#cin');
    if (cur) draft = cur.value;
    app.className = 'app' + (S.navOpen ? ' nav-open' : '');
    app.setAttribute('data-current', S.view);
    app.innerHTML = sidebarHTML() + '<div class="main">' + mobileTopHTML() + '<div class="content">' + viewHTML() + '</div></div>' + tabbarHTML();
    if (S.navOpen) {
      var scrim = document.createElement('div');
      scrim.className = 'scrim';
      scrim.setAttribute('data-act', 'nav-close');
      app.appendChild(scrim);
    }
    // 스크롤 아래로
    if (S.view === 'room' && S.roomTab === 'talk') {
      var f = $('#feed');
      if (f) requestAnimationFrame(function () { f.scrollTop = f.scrollHeight; });
    }
    bindInputs();
    if (draft) {
      var ta2 = $('#cin');
      if (ta2) { ta2.value = draft; ta2.style.height = 'auto'; ta2.style.height = Math.min(ta2.scrollHeight, 132) + 'px'; var b2 = $('#sendBtn'); if (b2) b2.classList.add('on'); }
    }
    save();
  }

  function bindInputs() {
    var ta = $('#cin');
    if (ta) {
      ta.addEventListener('input', function () {
        ta.style.height = 'auto';
        ta.style.height = Math.min(ta.scrollHeight, 132) + 'px';
        var b = $('#sendBtn'); if (b) b.classList.toggle('on', !!ta.value.trim());
      });
      ta.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
      });
    }
    var ci = $('#chanIn');
    if (ci) {
      ci.addEventListener('input', function () {
        ci.style.height = 'auto';
        ci.style.height = Math.min(ci.scrollHeight, 132) + 'px';
      });
      ci.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChannel(ci.dataset.chan || S.view.split(':')[1]); }
      });
    }
    var s = $('#kbSearch');
    if (s) {
      s.addEventListener('input', function () {
        S.kanbanQuery = s.value;
        save();
        filterKanban();
      });
    }
  }

  function filterKanban() {
    var q = (S.kanbanQuery || '').toLowerCase();
    var n = 0;
    $$('[data-col]').forEach(function (el) { });
    S.cards.forEach(function (c) {
      var el = $('.kcard[data-card="' + c.id + '"]');
      if (!el) return;
      var show = (!S.kanbanExternal || c.roomId) && (!q || (c.title + ' ' + (c.desc || '') + ' ' + (c.tag || '')).toLowerCase().indexOf(q) >= 0);
      el.style.display = show ? '' : 'none';
    });
    $$('.col').forEach(function (col) {
      var vis = $$('.kcard', col).filter(function (k) { return k.style.display !== 'none'; }).length;
      var cc = $('.cc', col); if (cc) cc.textContent = vis;
      n += vis;
    });
    var kc = $('#kbCount'); if (kc) kc.textContent = n;
  }

  /* ---------------- actions ---------------- */
  function go(view) {
    S.view = view;
    S.navOpen = false;
    render();
    var c = $('.content'); if (c) c.scrollTop = 0;
  }

  function openRoomById(id) {
    if (!room(id)) return;
    S.roomId = id;
    S.view = 'room';
    S.roomTab = 'talk';
    S.navOpen = false;
    render();
  }

  function sendMessage() {
    var ta = $('#cin');
    if (!ta) return;
    var text = ta.value.trim();
    if (!text) return;
    var r = curRoom();
    var to = S.mentionTo || 'dots';
    r.messages.push({ id: uid('m'), from: 'user', to: to === 'all' ? 'admin' : to, text: text, t: tNow() });
    addActivity(r, '메모를 남겼습니다. 실제 처리는 줴줴이야 채팅에서 이어집니다.', 'acc');
    r.handoff = { text: text, at: tNow(), to: to };
    saveHandoff(r, text, to);
    ta.value = '';
    ta.style.height = 'auto';
    render();
  }

  function sendChannel(key) {
    var ta = $('#chanIn');
    if (!ta) return;
    var text = ta.value.trim();
    if (!text) return;
    S.channels[key] = S.channels[key] || [];
    S.channels[key].push({ id: uid('c'), from: 'admin', text: text, t: tNow() });
    render();
    var box = $('.chan .feed'); if (box) requestAnimationFrame(function () { box.scrollTop = box.scrollHeight; });
  }

  function appendMention() { }

  /* ---------------- modal ---------------- */
  function openModal(html, wide) {
    closeModal();
    var ov = document.createElement('div');
    ov.className = 'overlay';
    ov.id = 'overlay';
    ov.innerHTML = '<div class="modal ' + (wide ? 'wide' : '') + '">' + html + '</div>';
    ov.addEventListener('mousedown', function (e) { if (e.target === ov) closeModal(); });
    document.body.appendChild(ov);
    var first = ov.querySelector('input,textarea');
    if (first) setTimeout(function () { first.focus(); }, 60);
    return ov;
  }
  function closeModal() {
    var ov = $('#overlay');
    if (ov) ov.remove();
  }
  function mHead(title) {
    return '<div class="m-head"><span class="m-title">' + title + '</span>' +
      '<button class="m-close" data-act="modal-close" aria-label="닫기">' + ic('x', 16) + '</button></div>';
  }

  function newRoomModal() {
    openModal(mHead('새 작업방') +
      '<div class="m-body">' +
      '<div class="field"><label for="nrTitle">작업방 이름</label><input id="nrTitle" placeholder="예: 1월 크몽 견적 정리" /></div>' +
      '<div class="field"><label for="nrDesc">요청 내용</label><textarea id="nrDesc" placeholder="담당 에이전트에게 전달할 요청을 적어 주세요."></textarea></div>' +
      '<div class="field"><label for="nrAgent">담당 에이전트</label><select id="nrAgent">' +
      STAGES.map(function (s) { return '<option value="' + s.key + '">' + AGENTS[s.key].name + ' · ' + AGENTS[s.key].role + '</option>'; }).join('') +
      '</select></div>' +
      '<div class="m-note">작업방에 남긴 메모는 이 앱에 저장됩니다. 실제 처리는 줴줴이야 채팅에서 이어집니다.</div>' +
      '</div><div class="m-foot"><button class="btn" data-act="modal-close">취소</button><button class="btn primary" data-act="create-room">작업방 만들기</button></div>');
  }
  function createRoom() {
    var title = ($('#nrTitle') || {}).value || '';
    var desc = ($('#nrDesc') || {}).value || '';
    var agent = ($('#nrAgent') || {}).value || 'dots';
    if (!title.trim()) { toast('작업방 이름을 입력해 주세요'); return; }
    var r = {
      id: uid('r'), title: title.trim(), tone: 't-blue', status: '진행 중', stage: 1, agent: agent,
      desc: desc.trim() || '새 작업방이 만들어졌습니다.',
      approve: '확인 후 진행', deliver: '채팅 · 시트',
      notes: '남긴 메모는 앱에 저장됩니다. 실제 처리는 줴줴이야 채팅에서 이어집니다.',
      messages: [], activity: [{ t: tNow(), text: '작업방을 만들었습니다.', kind: 'acc' }],
      deliverables: []
    };
    if (desc.trim()) {
      r.messages.push({ id: uid('m'), from: 'user', to: agent, text: desc.trim(), t: tNow() });
      r.activity.push({ t: tNow(), text: AGENTS[agent].name + '에게 요청을 보냈습니다.', kind: '' });
    }
    S.rooms.unshift(r);
    S.roomId = r.id; S.view = 'room'; S.roomTab = 'talk';
    closeModal(); render(); toast('작업방을 만들었어요');
  }

  function cardModal(id) {
    var c = id ? S.cards.filter(function (x) { return x.id === id; })[0] : null;
    var editing = !!c;
    if (!c) c = { id: '', title: '', desc: '', priority: 'mid', col: 'todo', tag: '', due: '', roomId: '', agent: '', status: '' };
    openModal(mHead(editing ? '카드 수정' : '새 카드') +
      '<div class="m-body">' +
      '<div class="field"><label for="cdTitle">제목</label><input id="cdTitle" value="' + esc(c.title) + '" placeholder="무엇을 할지 한 줄로" /></div>' +
      '<div class="field"><label for="cdDesc">설명</label><textarea id="cdDesc" placeholder="요청 내용이나 참고 사항">' + esc(c.desc) + '</textarea></div>' +
      '<div class="field-row"><div class="field"><label>우선순위</label><div class="seg" id="cdPri">' +
      ['urgent', 'high', 'mid', 'low'].map(function (k) {
        return '<button type="button" data-pri="' + k + '" class="' + (c.priority === k ? 'on' : '') + '">' + PRI[k].label + '</button>';
      }).join('') + '</div></div>' +
      '<div class="field"><label>상태</label><div class="seg" id="cdCol">' +
      PORTS.map(function (p) { return '<button type="button" data-pcol="' + p.key + '" class="' + (c.col === p.key ? 'on' : '') + '">' + p.name + '</button>'; }).join('') +
      '</div></div></div>' +
      '<div class="field-row"><div class="field"><label for="cdTag">프로젝트</label><input id="cdTag" value="' + esc(c.tag) + '" placeholder="예: 생활비 정산" /></div>' +
      '<div class="field"><label for="cdDue">마감일</label><input id="cdDue" type="date" value="' + esc(c.due) + '" /></div></div>' +
      '<div class="field"><label for="cdRoom">작업방 연결</label><select id="cdRoom"><option value="">연결 안 함</option>' +
      S.rooms.map(function (r) { return '<option value="' + r.id + '" ' + (c.roomId === r.id ? 'selected' : '') + '>' + esc(r.title) + '</option>'; }).join('') +
      '</select><span class="hint">작업방에 연결하면 카드가 진행 상태를 따라갑니다.</span></div>' +
      '</div><div class="m-foot"><button class="btn" data-act="modal-close">취소</button>' +
      '<button class="btn primary" data-act="save-card" data-id="' + c.id + '">' + (editing ? '저장' : '카드 만들기') + '</button></div>', true);
    var pri = 'mid', col = c.col;
    $$('#cdPri button').forEach(function (b) {
      b.addEventListener('click', function () {
        pri = b.getAttribute('data-pri');
        $$('#cdPri button').forEach(function (x) { x.classList.toggle('on', x === b); });
      });
    });
    $$('#cdCol button').forEach(function (b) {
      b.addEventListener('click', function () {
        col = b.getAttribute('data-pcol');
        $$('#cdCol button').forEach(function (x) { x.classList.toggle('on', x === b); });
      });
    });
    $('#cdPri')._get = function () { return pri; };
    $('#cdCol')._get = function () { return col; };
  }
  function saveCard(id) {
    var title = ($('#cdTitle') || {}).value || '';
    if (!title.trim()) { toast('카드 제목을 입력해 주세요'); return; }
    var pri = $('#cdPri')._get();
    var col = $('#cdCol')._get();
    var rid = ($('#cdRoom') || {}).value || '';
    var data = {
      title: title.trim(),
      desc: ($('#cdDesc') || {}).value || '',
      tag: ($('#cdTag') || {}).value || '',
      due: ($('#cdDue') || {}).value || '',
      priority: pri, col: col, roomId: rid || null
    };
    if (rid) {
      var rr = room(rid);
      if (rr) {
        data.agent = rr.agent;
        data.status = col === 'done' ? 'done' : col === 'review' ? 'approve' : col === 'doing' ? 'work' : 'wait';
        data.external = true;
      }
    } else { data.agent = null; data.status = ''; data.external = false; }
    if (id) {
      S.cards.forEach(function (c) { if (c.id === id) Object.assign(c, data); });
      toast('카드를 저장했어요');
    } else {
      data.id = uid('c');
      S.cards.unshift(data);
      toast('카드를 만들었어요');
    }
    closeModal(); render();
  }

  function stopModal() {
    openModal(mHead('작업 중단') +
      '<div class="m-body"><div class="m-note">지금 중단하면 이 작업방의 대화와 결과물은 그대로 남고, 진행만 멈춥니다. 언제든 다시 시작할 수 있어요.</div></div>' +
      '<div class="m-foot"><button class="btn" data-act="modal-close">계속 진행</button><button class="btn danger" data-act="stop-yes">작업 중단</button></div>');
  }

  function agentModal(key) {
    var a = AGENTS[key];
    if (!a) return;
    var doing = S.rooms.filter(function (r) { return r.agent === key && r.status !== '완료'; });
    openModal('<div class="m-head"><span class="agent-av" style="width:36px;height:36px;flex-basis:36px">' + charSVG(key, 32) + '</span>' +
      '<span><span class="m-title">' + a.name + '</span><div style="font-size:11px;color:#8b8d9f">' + a.role + ' · 파이프라인 ' + (STAGES.map(function (s) { return s.key; }).indexOf(key) + 1) + '/4</div></span>' +
      '<button class="m-close" data-act="modal-close">' + ic('x', 16) + '</button></div>' +
      '<div class="m-body"><div class="agent-bio">' + a.bio + '</div>' +
      '<div class="field"><label>맡고 있는 작업방</label>' +
      (doing.length ? doing.map(function (r) {
        return '<button class="row-card" style="padding:9px 10px" data-room="' + r.id + '"><span class="row-ic" style="width:28px;height:28px;flex-basis:28px">' + ic('doc', 14) + '</span>' +
          '<span class="row-main"><span class="row-t" style="font-size:12px">' + esc(r.title) + '</span></span>' + statusChip(r.status) + '</button>';
      }).join('') : '<div class="m-note">지금 맡은 작업방이 없습니다.</div>') +
      '</div></div>', true);
  }

  function roomMenu() {
    var r = curRoom();
    openModal(mHead('작업방 설정') +
      '<div class="m-body">' +
      '<div class="field"><label for="rmTitle">이름</label><input id="rmTitle" value="' + esc(r.title) + '" /></div>' +
      '<div class="field"><label>승인 방식</label><div class="seg" id="rmApprove">' +
      ['확인 후 진행', '자동 진행', '직접 확인'].map(function (x) {
        return '<button type="button" data-ap="' + x + '" class="' + (r.approve === x ? 'on' : '') + '" style="font-size:10.5px">' + x + '</button>';
      }).join('') + '</div></div>' +
      '<div class="field"><label>기록 방식</label><div class="seg" id="rmDeliver">' +
      ['채팅 · 시트', '시트', '채팅'].map(function (x) {
        return '<button type="button" data-dl="' + x + '" class="' + (r.deliver === x ? 'on' : '') + '">' + x + '</button>';
      }).join('') + '</div></div>' +
      '<div class="m-note">작업방 이름과 승인·전달 방식을 바꿀 수 있어요.</div></div>' +
      '<div class="m-foot"><button class="btn" data-act="modal-close">취소</button><button class="btn primary" data-act="save-room">저장</button></div>');
    var ap = r.approve, dl = r.deliver;
    $$('#rmApprove button').forEach(function (b) {
      b.addEventListener('click', function () {
        ap = b.getAttribute('data-ap');
        $$('#rmApprove button').forEach(function (x) { x.classList.toggle('on', x === b); });
      });
    });
    $$('#rmDeliver button').forEach(function (b) {
      b.addEventListener('click', function () {
        dl = b.getAttribute('data-dl');
        $$('#rmDeliver button').forEach(function (x) { x.classList.toggle('on', x === b); });
      });
    });
    $('#rmApprove')._get = function () { return ap; };
    $('#rmDeliver')._get = function () { return dl; };
  }

  function railModal() {
    var r = curRoom();
    var ov = openModal('<div class="m-head"><span class="m-title">작업 관리 · ' + esc(r.title) + '</span>' +
      '<button class="m-close" data-act="modal-close">' + ic('x', 16) + '</button></div>' +
      '<div class="m-body" id="railBody" style="padding-bottom:22px">' + railHTML(r).replace('<aside class="rail" id="rail">', '').replace('</aside>', '') + '</div>', true);
    ov.querySelector('.modal').classList.add('rail-modal');
  }

  /* ---------------- event delegation ---------------- */
  var dragId = null, justDragged = false;

  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!(t instanceof Element)) return;
    if (t.closest('input,textarea,select')) return;

    var actEl = t.closest('[data-act]');
    if (actEl) {
      var act = actEl.getAttribute('data-act');
      if (handleAction(act, actEl, e)) return;
    }
    var viewEl = t.closest('[data-view]');
    if (viewEl) { go(viewEl.getAttribute('data-view')); return; }
    var roomEl = t.closest('[data-room]');
    if (roomEl) { closeModal(); openRoomById(roomEl.getAttribute('data-room')); return; }
    var floorEl = t.closest('[data-floor]');
    if (floorEl) {
      S.floor = parseInt(floorEl.getAttribute('data-floor'), 10);
      render(); return;
    }
    var cardEl = t.closest('[data-card]');
    if (cardEl && !justDragged) {
      var cid = cardEl.getAttribute('data-card');
      var c = S.cards.filter(function (x) { return x.id === cid; })[0];
      if (c && c.roomId) { openRoomById(c.roomId); } else if (c) { cardModal(cid); }
      return;
    }
    var stageEl = t.closest('[data-stage]');
    if (stageEl) { setStage(parseInt(stageEl.getAttribute('data-stage'), 10)); return; }
  });

  function setStage(n) {
    var r = curRoom();
    r.stage = n;
    r.agent = STAGES[n - 1].key;
    r.notes = AGENTS[r.agent].name + '을 담당으로 지정했습니다. 남긴 메모는 저장되고 실제 처리는 줴줴이야 채팅에서 이어집니다.';
    addActivity(r, '담당을 ' + AGENTS[r.agent].name + '로 바꿨습니다.', '');
    closeModal(); render(); toast('담당을 ' + AGENTS[r.agent].name + '로 바꿨어요');
  }

  function handleAction(act, el, e) {
    var id = el.getAttribute('data-id');
    switch (act) {
      case 'new-room': e.preventDefault(); newRoomModal(); return true;
      case 'create-room': createRoom(); return true;
      case 'modal-close': closeModal(); return true;
      case 'nav': S.navOpen = !S.navOpen; render(); return true;
      case 'nav-close': S.navOpen = false; render(); return true;
      case 'pause': {
        var r = curRoom();
        r.paused = !r.paused;
        addActivity(r, r.paused ? '작업을 일시 정지했습니다.' : '작업을 다시 시작했습니다.', 'acc');
        render(); toast(r.paused ? '일시 정지했어요' : '다시 시작했어요'); return true;
      }
      case 'stop': stopModal(); return true;
      case 'stop-yes': {
        var rr = curRoom();
        rr.status = '중단';
        rr.notes = '작업이 중단되었습니다. 대화와 결과물은 그대로 남아 있어요.';
        addActivity(rr, '작업을 중단했습니다.', 'acc');
        syncCards(rr);
        closeModal(); render(); toast('작업을 중단했어요'); return true;
      }
      case 'copy': {
        var r2 = curRoom();
        var txt = '[' + lv(r2.title) + '] ' + lv(r2.desc || '') +
          '\n담당: ' + AGENTS[r2.agent || 'dots'].name + ' · ' + AGENTS[r2.agent || 'dots'].role +
          '\n상태: ' + r2.status + ' · 확인: ' + (r2.approve || '확인 후 진행') +
          '\n출처: ' + srcText() +
          '\n메모: ' + lv(r2.notes || '');
        var copied = false;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(txt); copied = true; }
        } catch (err) { copied = false; }
        openModal(mHead('요청문 복사') +
          '<div class="m-body"><div class="m-note">' +
          (copied ? '클립보드에 넣었어요. 복사가 안 되는 화면이라면 아래 내용을 길게 눌러 복사하세요.' : '아래 내용을 길게 눌러 복사한 뒤 에이전트 앱에 붙여넣으세요.') +
          '</div>' +
          '<div class="field"><textarea id="copyBox" readonly style="min-height:118px">' + esc(txt) + '</textarea></div>' +
          '<div class="m-note">' + esc(lv(r2.title)) + ' · ' + esc(AGENTS[r2.agent || 'dots'].name) + ' · ' + esc(srcText()) + '</div></div>' +
          '<div class="m-foot"><button class="btn primary" data-act="modal-close">닫기</button></div>');
        return true;
      }
      case 'rtab': S.roomTab = el.getAttribute('data-tab'); render(); return true;
      case 'todeliv': S.roomTab = 'deliv'; render(); return true;
      case 'ask-deliver': S.roomTab = 'talk'; S.mentionTo = 'dots'; render(); setTimeout(function () { var ta = $('#cin'); if (ta) ta.focus(); }, 50); return true;
      case 'open-deliver': toast('결과물 이름과 상태만 기록돼 있어요. 내용은 채팅에서 확인해 주세요.'); return true;
      case 'rail': railModal(); return true;
      case 'mention-toggle': {
        var mm = $('#mentionMenu');
        if (mm) mm.classList.toggle('open');
        return true;
      }
      case 'mention': {
        S.mentionTo = el.getAttribute('data-to');
        var lab = $('#mentionLabel');
        if (lab) lab.textContent = S.mentionTo === 'all' ? '전체' : AGENTS[S.mentionTo].name;
        var mm2 = $('#mentionMenu');
        if (mm2) {
          $$('.mention-item', mm2).forEach(function (x) { x.classList.toggle('on', x === el); });
          mm2.classList.remove('open');
        }
        var ta = $('#cin'); if (ta) ta.focus();
        save(); return true;
      }
      case 'send': sendMessage(); return true;
      case 'room-menu': roomMenu(); return true;
      case 'save-room': {
        var r3 = curRoom();
        var nt = ($('#rmTitle') || {}).value || '';
        if (nt.trim()) r3.title = nt.trim();
        r3.approve = $('#rmApprove')._get();
        r3.deliver = $('#rmDeliver')._get();
        closeModal(); render(); toast('작업방 설정을 저장했어요'); return true;
      }
      case 'ext-toggle': S.kanbanExternal = !S.kanbanExternal; render(); return true;
      case 'new-card': cardModal(null); return true;
      case 'col-add': cardModal(null); return true;
      case 'card-menu': {
        var menu = el.closest('.kcard').querySelector('.kc-menu');
        var open = menu.classList.contains('open');
        $$('.kc-menu.open').forEach(function (m) { m.classList.remove('open'); });
        if (!open) menu.classList.add('open');
        return true;
      }
      case 'card-edit': cardModal(id); return true;
      case 'card-open': {
        var cc = S.cards.filter(function (x) { return x.id === id; })[0];
        if (cc && cc.roomId) openRoomById(cc.roomId); return true;
      }
      case 'card-move': {
        var cd = S.cards.filter(function (x) { return x.id === id; })[0];
        if (cd) {
          cd.col = el.getAttribute('data-col');
          cd.status = cd.col === 'done' ? 'done' : cd.col === 'review' ? 'approve' : cd.col === 'doing' ? 'work' : 'wait';
          if (!cd.roomId) cd.status = '';
        }
        $$('.kc-menu.open').forEach(function (m) { m.classList.remove('open'); });
        render(); toast('카드를 옮겼어요'); return true;
      }
      case 'card-del': {
        S.cards = S.cards.filter(function (x) { return x.id !== id; });
        render(); toast('카드를 삭제했어요'); return true;
      }
      case 'save-card': saveCard(id); return true;
      case 'hide-done': S.hideDone = !S.hideDone; render(); return true;
      case 'of-mode': S.officeMode = S.officeMode === 'night' ? 'day' : 'night'; render(); toast(S.officeMode === 'night' ? '야경으로 바꿨어요' : '주간으로 바꿨어요'); return true;
      case 'of-refresh': pullLive(true); toast('시트에서 다시 읽는 중…'); return true;
      case 'of-more': sourceModal(); return true;
      case 'src': sourceModal(); return true;
      case 'refresh': closeModal(); pullLive(true); toast('시트에서 다시 읽는 중…'); return true;
      case 'agenda': {
        var f = floorOf(S.floor);
        f.agenda.forEach(function (a) { if (a.id === el.getAttribute('data-agid')) a.done = !a.done; });
        render(); return true;
      }
      case 'inbox-open': {
        var ib = S.inbox.filter(function (x) { return x.id === id; })[0];
        if (ib) { ib.done = true; openRoomById(ib.roomId); }
        return true;
      }
      case 'inbox-all': S.inbox.forEach(function (i) { i.done = true; }); render(); toast('모두 확인했어요'); return true;
      case 'approve': {
        var ap = S.approvals.filter(function (x) { return x.id === id; })[0];
        if (ap) {
          ap.done = true;
          var cr = S.cards.filter(function (c) { return c.id === ap.cardId; })[0];
          if (cr) { cr.col = 'done'; cr.status = 'done'; }
          var rl = room(ap.roomId);
          if (rl) {
            rl.status = '완료'; rl.stage = 4; rl.agent = 'pickle';
            rl.notes = '확인했습니다. 실제 처리는 줴줴이야 채팅에서 이어집니다.';
            rl.deliverables = rl.deliverables || [];
            rl.deliverables.push({ id: uid('d'), name: lv(rl.title) + ' 확인 기록', meta: '줴줴이야 · ' + tNow(), badge: '확인' });
            addActivity(rl, '관리자가 승인해 작업방을 완료했습니다.', 'acc');
            syncCards(rl);
          }
        }
        render(); toast('확인했어요'); return true;
      }
      case 'reject': {
        var ap2 = S.approvals.filter(function (x) { return x.id === id; })[0];
        if (ap2) ap2.done = true;
        render(); toast('나중에 볼 항목으로 뒀어요'); return true;
      }
      case 'agent-open': agentModal(el.getAttribute('data-agent')); return true;
      case 'chan-send': sendChannel(el.getAttribute('data-chan')); return true;
      case 'chan-add': toast('새 채널은 준비 중이에요'); return true;
      case 'profile': toast('Pray L · 무료 플랜 · iPhone'); return true;
      case 'window': toast('미니앱은 한 화면으로 열립니다'); return true;
      default: return false;
    }
  }

  /* drag & drop */
  document.addEventListener('dragstart', function (e) {
    var c = e.target.closest ? e.target.closest('[data-card]') : null;
    if (!c) return;
    dragId = c.getAttribute('data-card');
    justDragged = true;
    c.classList.add('dragging');
    try { e.dataTransfer.setData('text/plain', dragId); e.dataTransfer.effectAllowed = 'move'; } catch (err) { }
  });
  document.addEventListener('dragend', function (e) {
    $$('.kcard.dragging').forEach(function (x) { x.classList.remove('dragging'); });
    $$('.col-body.drop').forEach(function (x) { x.classList.remove('drop'); });
    setTimeout(function () { justDragged = false; }, 60);
  });
  document.addEventListener('dragover', function (e) {
    var col = e.target.closest ? e.target.closest('[data-col]') : null;
    if (!col) return;
    e.preventDefault();
    try { e.dataTransfer.dropEffect = 'move'; } catch (err) { }
    $$('.col-body.drop').forEach(function (x) { if (x !== col) x.classList.remove('drop'); });
    if (col.classList.contains('col-body')) col.classList.add('drop');
  });
  document.addEventListener('dragleave', function (e) {
    var col = e.target.closest ? e.target.closest('[data-col]') : null;
    if (col && !col.contains(e.relatedTarget)) col.classList.remove('drop');
  });
  document.addEventListener('drop', function (e) {
    var col = e.target.closest ? e.target.closest('[data-col]') : null;
    if (!col || !dragId) return;
    e.preventDefault();
    var key = col.getAttribute('data-col');
    var c = S.cards.filter(function (x) { return x.id === dragId; })[0];
    if (c) {
      c.col = key;
      c.status = key === 'done' ? 'done' : key === 'review' ? 'approve' : key === 'doing' ? 'work' : 'wait';
      if (!c.roomId) c.status = '';
      if (c.roomId) {
        var r = room(c.roomId);
        if (r) {
          if (key === 'review') { r.status = '승인 대기'; addActivity(r, '카드가 검토로 이동했습니다.', ''); }
          if (key === 'done') { r.status = '완료'; r.stage = 4; addActivity(r, '카드가 완료로 이동했습니다.', 'acc'); }
        }
      }
    }
    dragId = null;
    render();
    toast('카드를 ' + PORTS.filter(function (p) { return p.key === key; })[0].name + '으로 옮겼어요');
  });

  /* keyboard */
  document.addEventListener('keydown', function (e) {
    var meta = e.metaKey || e.ctrlKey;
    if (meta && e.key.toLowerCase() === 'n') { e.preventDefault(); newRoomModal(); }
    if (meta && e.key.toLowerCase() === 'k') {
      e.preventDefault(); go('kanban');
      setTimeout(function () { var s = $('#kbSearch'); if (s) s.focus(); }, 80);
    }
    if (e.key === 'Escape') {
      closeModal();
      var mm = $('#mentionMenu'); if (mm) mm.classList.remove('open');
      $$('.kc-menu.open').forEach(function (m) { m.classList.remove('open'); });
      if (S.navOpen) { S.navOpen = false; render(); }
    }
  });

  /* init */
  if (window.initialData && applyLive(window.initialData)) {
    SRC.mode = window.initialData.stale ? 'stale' : 'live';
    SRC.at = hhmm(window.initialData.as_of);
  }
  render();
  pullLive(false);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) pullLive(true);
  });
})();
