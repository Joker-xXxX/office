/* ============================================================
   AI-HQ 코지 오피스 v2
   - 4인(줴줴·Codex·Gemini·Muse) 아이소메트릭 코지 사무실 캔버스
   - Joker-xXxX/office GitHub 이슈·댓글 실시간 업무·승인·지시 콘솔
   ============================================================ */
(function () {
  'use strict';

  /* ---------------------------------------------------------
     config
     --------------------------------------------------------- */
  var CFG = {
    owner: 'Joker-xXxX',
    repo: 'office',
    api: 'https://api.github.com',
    patKey: 'agentsroom.gh_pat.v1',
    prefsKey: 'cozy.v2.prefs',
    cacheKey: 'cozy.v2.cache.v1'
  };
  var PROXY = (typeof window.initialData !== 'undefined');

  var AIS = {
    PICKLE: {
      id: 'PICKLE', name: '줴줴', sub: '피클', handle: '@PICKLE', role: '총괄 사령탑',
      full: '총괄 사령탑 · 피클 · @PICKLE · 수동 공유',
      color: '#ff9db6', soft: 'rgba(255,157,182,.18)',
      colorsLine: '핑크 · 안경/서류첩 (ㅈ 모티브)',
      idleBubble: '"다음 지시는 뭐야?"',
      workBubble: '"회의록 정리 중이야."',
      approvalBubble: '결재 대기 {n}건',
      walkLine: '서류첩을 안고 회의실과 사무실 사이를 오가며',
      home: 'c1'
    },
    CODEX: {
      id: 'CODEX', name: 'Codex', sub: '아스트라', handle: '@CODEX', role: '전략·개발실',
      full: '전략·개발실 · @CODEX · GPT-6.3-Astra 자동 워커',
      color: '#7aa7ff', soft: 'rgba(122,167,255,.18)',
      colorsLine: '차콜/블루 · 헤드셋',
      idleBubble: '"다음 작업 지시 대기 중."',
      workBubble: '"전략·코드 검토 중이야."',
      approvalBubble: '승인 대기 {n}건',
      walkLine: '헤드셋을 낀 채 노트북을 들고 책상 사이를 오가며',
      home: 'a1'
    },
    GEMINI: {
      id: 'GEMINI', name: 'Gemini', sub: '제미', handle: '@GEMINI', role: '조사·분석실',
      full: '조사·분석실 · @GEMINI · 자동 워커',
      color: '#f2c94c', soft: 'rgba(242,201,76,.18)',
      colorsLine: '옐로우 · 비타민 음료/노트',
      idleBubble: '"조사할 거 있으면 말해."',
      workBubble: '"리서치·비교 분석 중."',
      approvalBubble: '승인 대기 {n}건',
      walkLine: '비타민 음료를 한 손에 들고 휴식존을 지나며',
      home: 'a3'
    },
    MUSE: {
      id: 'MUSE', name: 'Muse', sub: '뮤즈', handle: '@MUSE', role: '부사수·리뷰실',
      full: '부사수·리뷰실 · @MUSE · 수동 공유',
      color: '#c1a6ff', soft: 'rgba(193,166,255,.18)',
      colorsLine: '라벤더/민트 · 노트/배낭',
      idleBubble: '"리뷰 필요하면 불러줘."',
      workBubble: '"리뷰 의견 정리 중."',
      approvalBubble: '승인 대기 {n}건',
      walkLine: '배낭을 메고 회의실 쪽으로 느긋하게',
      home: 'b1'
    }
  };
  var AI_ORDER = ['PICKLE', 'CODEX', 'GEMINI', 'MUSE'];

  var ZONES = {
    A: { id: 'A', name: '업무 존', desc: 'CODEX 관여 이슈', color: '#7aa7ff', cx: 905, cy: 440, rx: 215, ry: 145 },
    B: { id: 'B', name: '회의 존', desc: '열린 회의 이슈', color: '#f2c94c', cx: 590, cy: 590, rx: 190, ry: 140 },
    C: { id: 'C', name: '중앙 이동 존', desc: '전체 이슈', color: '#ff9db6', cx: 640, cy: 485, rx: 185, ry: 125 },
    D: { id: 'D', name: '휴식 존', desc: '완료 이슈', color: '#7ed6a5', cx: 270, cy: 500, rx: 215, ry: 145 },
    E: { id: 'E', name: '지원 존', desc: '승인 대기 이슈', color: '#ffb86b', cx: 985, cy: 300, rx: 200, ry: 195 },
    F: { id: 'F', name: '출입 존', desc: '최근 24시간 활동', color: '#c1a6ff', cx: 1170, cy: 455, rx: 130, ry: 135 }
  };
  var ZONE_ORDER = ['A', 'B', 'C', 'D', 'E', 'F'];

  var STATUS_META = {
    approval: { label: '승인 대기', cls: 'approval' },
    done: { label: '완료', cls: 'done' },
    progress: { label: '진행·대기', cls: 'progress' },
    rejected: { label: '반려됨', cls: 'progress' }
  };

  /* ---------------------------------------------------------
     state
     --------------------------------------------------------- */
  var S = {
    token: '',
    status: 'connecting',           // connecting | live | cached | error | auth | rate
    statusText: 'GitHub 연결 중…',
    error: '',
    loadedAt: 0,
    fromCache: false,
    analyzed: [],
    commentsBy: {},
    rate: null,
    loading: false,
    ui: {
      zone: null, assignee: null, bucket: null, selected: null,
      cmdTgt: 'new', sending: false, deciding: false
    },
    prefs: { light: 'auto', collision: false, sound: false }
  };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  /* ---------------------------------------------------------
     storage
     --------------------------------------------------------- */
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { } }
  function lsJson(k, d) { var raw = lsGet(k, null); if (!raw) return d; try { return JSON.parse(raw); } catch (e) { return d; } }

  function loadPrefs() {
    var p = lsJson(CFG.prefsKey, null);
    if (p && typeof p === 'object') {
      if (['auto', 'day', 'night'].indexOf(p.light) >= 0) S.prefs.light = p.light;
      S.prefs.collision = !!p.collision;
      S.prefs.sound = !!p.sound;
    }
  }
  function savePrefs() { lsSet(CFG.prefsKey, JSON.stringify(S.prefs)); }

  function getPat() { return (lsGet(CFG.patKey, '') || '').trim(); }
  function setPat(v) { if (v) lsSet(CFG.patKey, v); else lsDel(CFG.patKey); S.token = v || ''; }

  /* ---------------------------------------------------------
     format / toast / sound
     --------------------------------------------------------- */
  function kstParts(iso) {
    var d = iso instanceof Date ? iso : new Date(iso);
    if (isNaN(d.getTime())) return null;
    try {
      var f = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hour12: false
      });
      var p = {}; f.formatToParts(d).forEach(function (x) { p[x.type] = x.value; });
      if (p.hour === '24') p.hour = '00';
      return p;
    } catch (e) { return null; }
  }
  function fmtKST(iso, mode) {
    var p = kstParts(iso); if (!p) return '–';
    if (mode === 'full') return p.year + '.' + p.month + '.' + p.day + ' ' + p.hour + ':' + p.minute + ' KST';
    if (mode === 'mdhm') return p.month + '.' + p.day + ' ' + p.hour + ':' + p.minute + ' KST';
    return p.month + '.' + p.day + ' ' + p.hour + ':' + p.minute;
  }
  function kstHourNow() {
    try {
      var h = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', hour12: false }).format(new Date());
      var n = parseInt(h, 10); return isNaN(n) ? new Date().getHours() : (n === 24 ? 0 : n);
    } catch (e) { return new Date().getHours(); }
  }

  var toastTimer = null;
  function toast(msg, ms) {
    var t = $('toast'); if (!t) return;
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, ms || 2600);
  }

  var audioCtx = null;
  function beep(kind) {
    if (!S.prefs.sound) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      var now = audioCtx.currentTime;
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      var f1 = 660, f2 = 660, dur = 0.08;
      if (kind === 'ok') { f1 = 780; f2 = 1180; dur = 0.16; }
      else if (kind === 'no') { f1 = 330; f2 = 220; dur = 0.16; }
      else if (kind === 'send') { f1 = 560; f2 = 900; dur = 0.18; }
      o.type = 'sine';
      o.frequency.setValueAtTime(f1, now);
      o.frequency.exponentialRampToValueAtTime(Math.max(60, f2), now + dur);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.05, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(now); o.stop(now + dur + 0.02);
    } catch (e) { /* sound is optional */ }
  }

  /* ---------------------------------------------------------
     markdown (escape first, tiny, safe)
     --------------------------------------------------------- */
  function mdInline(s) {
    s = s.replace(/`([^`\n]+)`/g, function (m, c) { return '<code>' + c + '</code>'; });
    s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
    s = s.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    return s;
  }
  function mdSplitRow(line) {
    var t = line.trim();
    if (t.charAt(0) === '|') t = t.slice(1);
    if (t.charAt(t.length - 1) === '|') t = t.slice(0, -1);
    return t.split('|').map(function (c) { return c.trim(); });
  }
  function mdIsSep(line) {
    return /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line) && line.indexOf('-') > -1;
  }
  function md(src) {
    var text = String(src || '');
    text = text.replace(/<!--\s*oc:[\s\S]*?-->/gi, '')
      .replace(/<sub>[\s\S]*?<\/sub>/gi, '')
      .replace(/<[^>]+>/g, '')
      .replace(/\r\n/g, '\n').trim();
    if (!text) return '';
    var blocks = [];
    text = text.replace(/```([\w+#.-]*)\n([\s\S]*?)```/g, function (m, lang, code) {
      blocks.push('<pre><code>' + esc(code.replace(/\n$/, '')) + '</code></pre>');
      return '\u0000' + (blocks.length - 1) + '\u0000';
    });
    var lines = esc(text).split('\n');
    var out = [], i = 0;
    while (i < lines.length) {
      var line = lines[i], t = line.trim();
      if (!t) { i++; continue; }
      if (/^\u0000\d+\u0000$/.test(t)) { out.push(t); i++; continue; }
      if (t.indexOf('|') > -1 && i + 1 < lines.length && mdIsSep(lines[i + 1])) {
        var head = mdSplitRow(t), rows = [];
        i += 2;
        while (i < lines.length && lines[i].indexOf('|') > -1 && lines[i].trim() !== '') {
          rows.push(mdSplitRow(lines[i])); i++;
        }
        var tb = '<div class="tblwrap"><table><thead><tr>';
        head.forEach(function (h) { tb += '<th>' + mdInline(h) + '</th>'; });
        tb += '</tr></thead><tbody>';
        rows.forEach(function (r) {
          tb += '<tr>';
          for (var c = 0; c < head.length; c++) tb += '<td>' + mdInline(r[c] || '') + '</td>';
          tb += '</tr>';
        });
        out.push(tb + '</tbody></table></div>');
        continue;
      }
      var h = t.match(/^(#{1,4})\s+(.*)$/);
      if (h) { out.push('<h4>' + mdInline(h[2]) + '</h4>'); i++; continue; }
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(t)) { out.push('<hr />'); i++; continue; }
      if (t.charAt(0) === '&gt;') {
        var q = [];
        while (i < lines.length && lines[i].trim().charAt(0) === '&gt;') {
          q.push(lines[i].trim().replace(/^&gt;\s?/, '')); i++;
        }
        out.push('<blockquote>' + q.map(mdInline).join('<br />') + '</blockquote>');
        continue;
      }
      if (/^[-*+•]\s+/.test(t)) {
        var ul = [];
        while (i < lines.length && /^[-*+•]\s+/.test(lines[i].trim())) {
          ul.push(lines[i].trim().replace(/^[-*+•]\s+/, '')); i++;
        }
        out.push('<ul>' + ul.map(function (x) { return '<li>' + mdInline(x) + '</li>'; }).join('') + '</ul>');
        continue;
      }
      if (/^\d{1,2}[.)]\s+/.test(t)) {
        var ol = [];
        while (i < lines.length && /^\d{1,2}[.)]\s+/.test(lines[i].trim())) {
          ol.push(lines[i].trim().replace(/^\d{1,2}[.)]\s+/, '')); i++;
        }
        out.push('<ol>' + ol.map(function (x) { return '<li>' + mdInline(x) + '</li>'; }).join('') + '</ol>');
        continue;
      }
      var p = [];
      while (i < lines.length) {
        var cur = lines[i], ct = cur.trim();
        if (!ct) break;
        if (/^\u0000\d+\u0000$/.test(ct)) break;
        if (/^(#{1,4})\s+/.test(ct) || /^[-*+•]\s+/.test(ct) || /^\d{1,2}[.)]\s+/.test(ct) ||
          /^(-{3,}|\*{3,}|_{3,})$/.test(ct) || ct.charAt(0) === '&gt;') break;
        if (ct.indexOf('|') > -1 && i + 1 < lines.length && mdIsSep(lines[i + 1])) break;
        p.push(ct); i++;
      }
      if (p.length) out.push('<p>' + p.map(mdInline).join('<br />') + '</p>');
    }
    var html = out.join('\n');
    html = html.replace(/\u0000(\d+)\u0000/g, function (m, n) { return blocks[+n] || ''; });
    return html;
  }

  function plainExcerpt(text, max) {
    var s = String(text || '')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<sub>[\s\S]*?<\/sub>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\*\*|__|~~|`|#+\s?|>\s?/g, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\s+/g, ' ').trim();
    if (s.length > max) s = s.slice(0, max - 1) + '…';
    return s;
  }

  /* ---------------------------------------------------------
     GitHub API
     --------------------------------------------------------- */
  function ghUrl(path) {
    if (PROXY) return 'api/gh' + path;
    return CFG.api + path;
  }
  function ghFetch(path, opt) {
    opt = opt || {};
    var headers = { 'Accept': 'application/vnd.github+json' };
    var tok = (opt.token != null) ? opt.token : (S.token || getPat());
    if (PROXY) { if (tok) headers['X-GitHub-Token'] = tok; }
    else { if (tok) headers['Authorization'] = 'Bearer ' + tok; }
    var init = { method: opt.method || 'GET', headers: headers, cache: 'no-store' };
    if (opt.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(opt.body);
    }
    return fetch(ghUrl(path), init).then(function (res) {
      if (!PROXY) {
        var rem = res.headers.get('X-RateLimit-Remaining');
        var lim = res.headers.get('X-RateLimit-Limit');
        if (rem !== null) S.rate = { remaining: +rem, limit: lim ? +lim : 60 };
      }
      return res.text().then(function (txt) {
        var data = null;
        try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = null; }
        if (!res.ok) {
          var err = new Error((data && data.message) || ('HTTP ' + res.status));
          err.status = res.status; err.data = data;
          throw err;
        }
        return { status: res.status, data: data };
      });
    });
  }
  function apiErrText(e) {
    var st = e && e.status;
    if (st === 401) return 'GitHub 토큰이 유효하지 않아요. ⚙ 설정(PAT)에서 다시 넣어 주세요.';
    if (st === 403) {
      if (S.rate && S.rate.remaining === 0) return 'GitHub 조회 한도를 넘었어요. ⚙ 설정에서 토큰(PAT)을 넣으면 5,000회/시간으로 늘어요.';
      return 'GitHub 권한이 부족해요 (Issues: Read and write 필요) 또는 조회 한도 초과.';
    }
    if (st === 404) return '저장소나 이슈를 찾을 수 없어요.';
    if (st === 422) return 'GitHub가 요청을 거부했어요: ' + ((e && e.message) || '');
    if (!st) return 'GitHub에 연결하지 못했어요. 네트워크를 확인하고 잠시 뒤 다시 시도해 주세요.';
    return 'GitHub 오류 ' + st + (e && e.message ? ' · ' + e.message : '');
  }

  function slimIssue(it) {
    return {
      number: it.number, title: it.title || '', state: it.state || 'open',
      labels: (it.labels || []).map(function (l) { return typeof l === 'string' ? l : (l && l.name) || ''; }),
      created_at: it.created_at, updated_at: it.updated_at,
      body: String(it.body || '').slice(0, 8000),
      html_url: it.html_url || '',
      comments: it.comments || 0,
      user: { login: (it.user && it.user.login) || '' }
    };
  }
  function slimComment(c) {
    var u = c.user || {};
    return {
      id: c.id, user: { login: u.login || '?', type: u.type || '' },
      created_at: c.created_at, body: String(c.body || '').slice(0, 8000),
      html_url: c.html_url || '', author_association: c.author_association || ''
    };
  }

  function loadCache() {
    var c = lsJson(CFG.cacheKey, null);
    if (c && Array.isArray(c.issues)) return c;
    return null;
  }
  function saveCache(issues, commentsBy) {
    try {
      lsSet(CFG.cacheKey, JSON.stringify({ at: Date.now(), issues: issues, comments: commentsBy }));
    } catch (e) { /* quota */ }
  }

  function applyData(issues, commentsBy, at) {
    S.commentsBy = commentsBy || {};
    S.analyzed = issues.map(function (it) {
      return analyzeIssue(it, S.commentsBy[String(it.number)] || []);
    }).sort(function (a, b) {
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    });
    S.loadedAt = at || Date.now();
    var sel = S.ui.selected;
    if (!sel || !S.analyzed.some(function (n) { return n.num === sel; })) {
      var list = filteredIssues();
      S.ui.selected = list.length ? list[0].num : null;
    }
    renderAll();
  }

  function setStatus(kind, text) {
    S.status = kind; S.statusText = text;
    var dot = $('liveDot'), tx = $('liveText');
    if (dot) dot.className = 'dot' + (kind === 'live' ? ' live' : kind === 'cached' ? ' warn' : kind === 'connecting' ? '' : ' bad');
    if (tx) tx.textContent = text;
    renderFoot();
  }

  function loadData(force) {
    if (S.loading) return Promise.resolve();
    S.loading = true;
    S.token = getPat();
    var cache = loadCache();
    if (!force && cache && !S.analyzed.length) {
      var cachedComments = cache.comments || {};
      applyData(cache.issues.map(slimIssue), cachedComments, cache.at || Date.now());
      S.fromCache = true;
      setStatus('cached', '캐시 표시 · GitHub 확인 중…');
    }
    var path = '/repos/' + CFG.owner + '/' + CFG.repo + '/issues?state=all&per_page=100&sort=updated';
    return ghFetch(path).then(function (r) {
      var issues = (r.data || []).filter(function (x) { return x && !x.pull_request; }).map(slimIssue);
      var commentsBy = {};
      var nums = issues.filter(function (x) { return (x.comments || 0) > 0; }).map(function (x) { return x.number; });
      var idx = 0, errors = 0;
      function worker() {
        if (idx >= nums.length) return Promise.resolve();
        var n = nums[idx++];
        return ghFetch('/repos/' + CFG.owner + '/' + CFG.repo + '/issues/' + n + '/comments?per_page=100')
          .then(function (cr) {
            commentsBy[String(n)] = (cr.data || []).map(slimComment);
          })
          .catch(function () { errors++; commentsBy[String(n)] = []; })
          .then(worker);
      }
      var runners = [];
      for (var i = 0; i < 3; i++) runners.push(worker());
      return Promise.all(runners).then(function () {
        S.fromCache = false;
        applyData(issues, commentsBy, Date.now());
        saveCache(issues, commentsBy);
        S.loading = false;
        if (errors) setStatus('cached', 'GitHub 일부 댓글 누락 · ' + errors + '건');
        else setStatus('live', 'GitHub 연동 · 이슈 ' + issues.length + '건' + (S.token ? ' · 토큰' : ' · 비인증'));
        scheduleAuto();
      });
    }).catch(function (e) {
      S.loading = false;
      var kind = (e && e.status === 401) ? 'auth' : (e && e.status === 403 && S.rate && S.rate.remaining === 0) ? 'rate' : 'error';
      var msg = apiErrText(e);
      S.error = msg;
      if (S.analyzed.length) {
        S.fromCache = true;
        setStatus('cached', '캐시 값 · ' + (kind === 'auth' ? '토큰 오류' : kind === 'rate' ? '조회 한도' : 'GitHub 연결 실패'));
      } else {
        setStatus(kind === 'auth' ? 'auth' : kind === 'rate' ? 'rate' : 'error', '오프라인 · ' + msg);
      }
      renderAll();
      scheduleAuto();
    });
  }

  var autoTimer = null;
  function scheduleAuto() {
    clearTimeout(autoTimer);
    var ms = S.token ? 30000 : 300000;
    autoTimer = setTimeout(function () {
      if (!document.hidden) loadData(false);
      else scheduleAuto();
    }, ms);
  }

  /* ---------------------------------------------------------
     analysis from real GitHub data
     --------------------------------------------------------- */
  var AI_SPEAKERS = { PICKLE: 1, CODEX: 1, GEMINI: 1, MUSE: 1 };
  var TRUSTED_ASSOC = { OWNER: 1, MEMBER: 1, COLLABORATOR: 1 };

  function parseComment(c) {
    var body = c.body || '';
    var meta = null;
    var m = body.match(/<!--\s*oc:\s*(\{[\s\S]*?\})\s*-->/);
    if (m) { try { meta = JSON.parse(m[1]); } catch (e) { meta = null; } }
    var u = c.user || {};
    var login = u.login || '?';
    var isBot = (u.type === 'Bot') || /\[bot\]$/i.test(login);
    var sp = (meta && meta.s) ? String(meta.s).toUpperCase() : (isBot ? 'BOT' : 'USER');
    if (['USER', 'PICKLE', 'CODEX', 'GEMINI', 'MUSE', 'SYSTEM'].indexOf(sp) < 0) sp = 'USER';
    var assoc = String(c.author_association || '').toUpperCase();
    var trusted = !!(TRUSTED_ASSOC[assoc] || login.toLowerCase() === CFG.owner.toLowerCase());
    if (sp !== 'BOT' && !trusted) sp = 'BOT';
    var targets = (meta && Array.isArray(meta.to)) ? meta.to.map(function (x) { return String(x).toUpperCase(); }) : [];
    var text = body
      .replace(/<!--\s*oc:[\s\S]*?-->/g, '')
      .replace(/<sub>[\s\S]*?<\/sub>/gi, '')
      .trim();
    var decision = null;
    if (/\[APPROVED\]/i.test(body)) decision = 'approved';
    if (/\[REJECTED\]/i.test(body)) decision = 'rejected';
    return {
      id: c.id, login: login, bot: isBot, sp: sp, at: c.created_at, url: c.html_url || '',
      text: text, targets: targets, max: (meta && +meta.max) || 0, decision: decision
    };
  }

  function analyzeIssue(it, comments) {
    var parsed = (comments || []).map(parseComment);
    var labels = (it.labels || []).map(function (l) { return String(l).toLowerCase(); });
    var aiSpeak = {}, aiTgt = {};
    parsed.forEach(function (c) {
      if (AI_SPEAKERS[c.sp]) aiSpeak[c.sp] = 1;
      if (c.sp === 'USER') c.targets.forEach(function (t) { if (AI_SPEAKERS[t]) aiTgt[t] = 1; });
    });
    var aiSet = AI_ORDER.filter(function (a) { return aiSpeak[a] || aiTgt[a]; });
    var decision = null;
    parsed.forEach(function (c) { if (c.decision) decision = c.decision; });
    var lastUserIdx = -1;
    for (var i = parsed.length - 1; i >= 0; i--) { if (parsed[i].sp === 'USER') { lastUserIdx = i; break; } }
    var lastUser = lastUserIdx >= 0 ? parsed[lastUserIdx] : null;
    var lastComment = parsed.length ? parsed[parsed.length - 1] : null;
    var lastAI = null;
    for (var j = parsed.length - 1; j >= 0; j--) {
      if (AI_SPEAKERS[parsed[j].sp]) { lastAI = parsed[j]; break; }
    }
    var pendingReplies = false;
    if (lastUser && lastUser.max > 0 && it.state === 'open') {
      var after = parsed.slice(lastUserIdx + 1).filter(function (c) { return AI_SPEAKERS[c.sp]; });
      var enabled = lastUser.targets.filter(function (t) { return t === 'CODEX' || t === 'GEMINI'; });
      var cap = Math.min(lastUser.max, 8);
      if (enabled.length && after.length < cap) pendingReplies = true;
    }
    var scan = (it.title || '') + '\n' + (it.body || '') + '\n' + (lastComment ? lastComment.text : '');
    var approvalText = labels.indexOf('needs-approval') >= 0 || /\[승인\s*대기\]|승인\s*대기|needs-approval/i.test(scan);
    var status;
    if (it.state === 'closed' || decision === 'approved') status = 'done';
    else if (decision === 'rejected') status = 'rejected';
    else if (pendingReplies) status = 'progress';
    else if (it.state === 'open' && (approvalText || labels.indexOf('office-chat') >= 0)) status = 'approval';
    else status = 'progress';
    var updatedMs = new Date(it.updated_at).getTime();
    return {
      num: it.number, title: it.title || '', state: it.state || 'open', labels: labels,
      created_at: it.created_at, updated_at: it.updated_at, body: it.body || '', html_url: it.html_url || '',
      commentCount: (comments || []).length, parsed: parsed, aiSet: aiSet, decision: decision,
      lastUser: lastUser, lastComment: lastComment, lastAI: lastAI, pendingReplies: pendingReplies,
      approvalText: approvalText, status: status,
      recent24: !isNaN(updatedMs) && (Date.now() - updatedMs) < 24 * 3600 * 1000,
      excerpt: plainExcerpt((lastAI || lastComment || {}).text || it.body || '', 120)
    };
  }

  function bucketOf(n) { return n.status === 'done' ? 'done' : (n.status === 'approval' ? 'approval' : 'progress'); }
  function approvalEligible(n) { return n.state === 'open' && (n.status === 'approval' || n.status === 'rejected'); }

  function zoneMatch(n, z) {
    if (z === 'A') return n.aiSet.indexOf('CODEX') >= 0;
    if (z === 'B') return n.state === 'open' && n.labels.indexOf('office-chat') >= 0;
    if (z === 'C') return true;
    if (z === 'D') return n.status === 'done';
    if (z === 'E') return n.status === 'approval';
    if (z === 'F') return n.recent24;
    return true;
  }
  function filteredIssues() {
    var u = S.ui;
    var out = S.analyzed.filter(function (n) {
      if (u.zone && !zoneMatch(n, u.zone)) return false;
      if (u.assignee && n.aiSet.indexOf(u.assignee) < 0) return false;
      if (u.bucket && bucketOf(n) !== u.bucket) return false;
      return true;
    });
    return out;
  }
  function getIssue(num) {
    for (var i = 0; i < S.analyzed.length; i++) if (S.analyzed[i].num === num) return S.analyzed[i];
    return null;
  }
  function counts() {
    var c = { all: S.analyzed.length, done: 0, approval: 0, progress: 0 };
    S.analyzed.forEach(function (n) {
      var b = bucketOf(n);
      if (b === 'done') c.done++;
      else if (b === 'approval') c.approval++;
      else c.progress++;
    });
    return c;
  }
  function zoneCount(id) {
    return S.analyzed.filter(function (n) { return zoneMatch(n, id); }).length;
  }
  function aiStatus(ai) {
    var pending = 0, working = 0;
    S.analyzed.forEach(function (n) {
      if (n.aiSet.indexOf(ai) < 0) return;
      if (n.status === 'approval') pending++;
      if (n.pendingReplies) working++;
    });
    var state = working > 0 ? 'work' : (pending > 0 ? 'approval' : 'idle');
    return { state: state, pending: pending, working: working };
  }

  /* ---------------------------------------------------------
     render — header, counters, zones, cards, list, viewer
     --------------------------------------------------------- */
  function renderFoot() {
    var el = $('syncText'); if (!el) return;
    var txt = '동기화 ' + (S.loadedAt ? fmtKST(new Date(S.loadedAt), 'mdhm') : '–');
    if (S.status === 'cached') txt += ' · 캐시';
    if (S.error && S.status !== 'live') txt += ' · ' + (S.status === 'cached' ? '재시도 대기' : '오류');
    if (S.rate && !PROXY && S.status === 'live') txt += ' · API ' + S.rate.remaining + '/' + S.rate.limit;
    el.textContent = txt;
  }

  function renderCounters() {
    var c = counts();
    var loaded = S.analyzed.length > 0;
    $('cAll').textContent = loaded ? c.all : '–';
    $('cDone').textContent = loaded ? c.done : '–';
    $('cProgress').textContent = loaded ? c.progress : '–';
    $('cApproval').textContent = loaded ? c.approval : '–';
    $('tabApprovalN').textContent = loaded ? c.approval : '–';
    $('mBadge').textContent = loaded ? c.approval : '–';
    var bucket = S.ui.bucket;
    Array.prototype.forEach.call(document.querySelectorAll('.counter'), function (b) {
      var v = b.getAttribute('data-counter');
      var on = (v === 'all' && !bucket) || (v === bucket);
      b.classList.toggle('on', on);
    });
    var tabAll = $('tabAll'), tabAp = $('tabApproval');
    tabAll.classList.toggle('on', bucket !== 'approval');
    tabAp.classList.toggle('on', bucket === 'approval');
    tabAll.setAttribute('aria-selected', bucket !== 'approval' ? 'true' : 'false');
    tabAp.setAttribute('aria-selected', bucket === 'approval' ? 'true' : 'false');
  }

  function renderZones() {
    var box = $('zoneButtons'); if (!box) return;
    var html = '';
    ZONE_ORDER.forEach(function (id) {
      var z = ZONES[id], n = S.analyzed.length ? zoneCount(id) : '–';
      html += '<button type="button" class="zbtn' + (S.ui.zone === id ? ' on' : '') + '" data-zone="' + id + '" style="--zc:' + z.color + '" title="' + esc(z.name + ' · ' + z.desc) + '">' +
        '<span class="zk">' + id + '</span><span class="zn">' + esc(z.name) + '</span><span class="zc">' + n + '</span></button>';
    });
    box.innerHTML = html;
  }

  function renderCards() {
    var box = $('aiCards'); if (!box) return;
    var html = '';
    AI_ORDER.forEach(function (id) {
      var a = AIS[id], st = aiStatus(id);
      var stateLabel = st.state === 'work' ? '업무 중' : (st.state === 'approval' ? '승인 대기' : '대기');
      var invol = S.analyzed.filter(function (n) { return n.aiSet.indexOf(id) >= 0; }).length;
      var active = S.ui.assignee === id ? ' on' : '';
      var apprBubble = a.approvalBubble.replace('{n}', st.pending);
      html += '<button type="button" class="aicard' + active + '" data-ai="' + id + '" style="--ac:' + a.color + '" aria-pressed="' + (S.ui.assignee === id ? 'true' : 'false') + '">' +
        '<div class="aic-top">' +
          '<canvas class="mini-av" data-av="' + id + '" width="92" height="104" aria-hidden="true"></canvas>' +
          '<div class="aic-id"><div class="aic-name">' + esc(a.name) + ' <span class="aic-sub">' + esc(a.sub) + '</span></div>' +
          '<div class="aic-role">' + esc(a.role) + ' · ' + esc(a.handle) + '</div></div>' +
          '<div class="aic-state ' + st.state + '"><span class="st-dot"></span><span>' + stateLabel + '</span></div>' +
        '</div>' +
        '<div class="aic-line"><span class="k">색·소품</span><span class="v">' + esc(a.colorsLine) + '</span></div>' +
        '<div class="aic-line"><span class="k">대기</span><span class="v aic-quote">' + esc(a.idleBubble) + '</span></div>' +
        '<div class="aic-line"><span class="k">업무</span><span class="v aic-quote">' + esc(a.workBubble) + '</span></div>' +
        '<div class="aic-line"><span class="k">보행</span><span class="v">' + esc(a.walkLine) + '</span></div>' +
        '<div class="aic-foot">' +
          '<span class="pill">' + esc(a.role) + '</span>' +
          '<span class="pill">관여 ' + (S.analyzed.length ? invol + '건' : '–') + '</span>' +
          (st.pending ? '<span class="pill hot">' + esc(apprBubble) + '</span>' : '<span class="pill">대기</span>') +
        '</div>' +
      '</button>';
    });
    box.innerHTML = html;
    // draw mini avatars
    Array.prototype.forEach.call(box.querySelectorAll('canvas.mini-av'), function (cv) {
      var id = cv.getAttribute('data-av');
      var ctx = cv.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.save();
      ctx.translate(46, 98);
      ctx.scale(1.3, 1.3);
      drawCharSprite(ctx, id, 0.8, 0.4, false, 1, 0);
      ctx.restore();
    });
  }

  function renderAssigneeHead() {
    var dot = $('ahDot'), name = $('ahName'), role = $('ahRole'), badge = $('ahBadge');
    if (!dot) return;
    var u = S.ui, c = counts();
    var loaded = S.analyzed.length > 0;
    var n = loaded ? filteredIssues().length : 0;
    if (u.assignee) {
      var a = AIS[u.assignee];
      dot.style.background = a.color;
      dot.style.boxShadow = '0 0 0 4px ' + a.soft;
      name.textContent = a.name + ' (' + a.sub + ')';
      role.textContent = a.role + ' · ' + a.handle;
      var st = aiStatus(u.assignee);
      badge.textContent = st.state === 'approval' ? '승인 대기 ' + st.pending : st.state === 'work' ? '업무 중' : '대기';
      badge.className = 'badge ' + (st.state === 'approval' ? '' : st.state === 'work' ? 'progress' : 'done');
    } else if (u.zone) {
      var z = ZONES[u.zone];
      dot.style.background = z.color;
      dot.style.boxShadow = '0 0 0 4px color-mix(in srgb,' + z.color + ' 22%, transparent)';
      name.textContent = '존 ' + z.id + ' · ' + z.name;
      role.textContent = z.desc + ' · ' + n + '건';
      badge.textContent = z.id + ' ' + n + '건';
      badge.className = 'badge muted';
    } else if (u.bucket) {
      dot.style.background = u.bucket === 'approval' ? '#e9b96e' : u.bucket === 'done' ? '#7ed6a5' : '#7aa7ff';
      dot.style.boxShadow = '0 0 0 4px rgba(255,255,255,.08)';
      name.textContent = u.bucket === 'approval' ? '승인 대기 업무' : u.bucket === 'done' ? '완료 업무' : '진행·대기 업무';
      role.textContent = 'GitHub 이슈 · ' + n + '건';
      badge.textContent = n + '건';
      badge.className = 'badge ' + (u.bucket === 'approval' ? '' : u.bucket === 'done' ? 'done' : 'progress');
    } else {
      dot.style.background = '#ff9db6';
      dot.style.boxShadow = '0 0 0 4px rgba(255,157,182,.16)';
      name.textContent = '전체 담당자';
      role.textContent = loaded ? 'GitHub 이슈 ' + c.all + '건 기준' : (S.error ? 'GitHub에서 불러오지 못했어요' : 'GitHub 이슈 실시간');
      badge.textContent = loaded ? '승인 대기 ' + c.approval : '–';
      badge.className = 'badge';
    }
  }

  function aiTagsHtml(n) {
    return n.aiSet.map(function (id) {
      return '<span class="tag ai" style="color:' + AIS[id].color + '"><b>' + AIS[id].name + '</b></span>';
    }).join('');
  }

  function renderList() {
    var box = $('worklist'); if (!box) return;
    var keep = box.scrollTop;
    if (!S.analyzed.length) {
      if (S.status === 'connecting') {
        box.innerHTML = '<div class="empty">GitHub 이슈·댓글을 불러오는 중…</div>';
      } else {
        box.innerHTML = '<div class="empty">' + esc(S.error || '표시할 업무가 없어요.') +
          '<br><br><button type="button" class="btn-ghost" id="retryBtn">↻ 다시 시도</button></div>';
      }
      box.scrollTop = 0;
      return;
    }
    var list = filteredIssues();
    if (!list.length) {
      box.innerHTML = '<div class="empty">이 필터에 맞는 이슈가 없어요.<br>존 버튼이나 카드를 다시 눌러 전체로 돌아가세요.</div>';
      return;
    }
    var html = '';
    list.forEach(function (n) {
      var sm = STATUS_META[n.status] || STATUS_META.progress;
      var stateLabel = n.status === 'progress' && n.pendingReplies ? '응답 대기' : sm.label;
      var on = S.ui.selected === n.num ? ' on' : '';
      html += '<button type="button" class="workitem' + on + '" data-num="' + n.num + '">' +
        '<div class="wi-top"><span class="wi-num">#' + n.num + '</span>' + aiTagsHtml(n) +
          '<span class="tag ' + sm.cls + '">' + esc(stateLabel) + '</span>' +
          '<span style="margin-left:auto">댓글 ' + n.commentCount + '</span></div>' +
        '<div class="wi-title">' + esc(n.title) + '</div>' +
        '<div class="wi-ex">' + esc(n.excerpt || '(내용 없음)') + '</div>' +
        '<div class="wi-foot"><span>' + esc(fmtKST(n.updated_at, 'short')) + ' KST</span>' +
          '<span>' + (n.state === 'open' ? '열림' : '닫힘') + '</span>' +
          '<span>생성 ' + esc(fmtKST(n.created_at, 'short')) + '</span></div>' +
      '</button>';
    });
    box.innerHTML = html;
    box.scrollTop = keep;
  }

  function commentSpLabel(sp) {
    return sp === 'USER' ? '사용자' : sp === 'BOT' ? '외부 봇' : sp === 'SYSTEM' ? '봇' : sp;
  }

  function renderViewer() {
    var box = $('viewer'); if (!box) return;
    var bodyEl = box.querySelector('.v-body');
    var keepScroll = bodyEl ? bodyEl.scrollTop : 0;
    var n = S.ui.selected ? getIssue(S.ui.selected) : null;
    if (!n) {
      if (!S.analyzed.length) {
        box.innerHTML = '<div class="empty">' + (S.status === 'connecting' ? '결과 전문을 불러오는 중…' : esc(S.error || '선택된 이슈가 없어요.')) + '</div>';
      } else {
        box.innerHTML = '<div class="empty">왼쪽 목록에서 이슈를 선택하면 결과 전문이 여기에 보여요.</div>';
      }
      return;
    }
    var sm = STATUS_META[n.status] || STATUS_META.progress;
    var stateLabel = n.status === 'progress' && n.pendingReplies ? '응답 대기' : sm.label;
    var html = '';
    html += '<div class="v-head"><span class="v-title">#' + n.num + ' 결과 전문</span>' +
      '<span class="v-sub">생성 ' + esc(fmtKST(n.created_at, 'full')) + '</span>' +
      '<span style="flex:1"></span>' +
      '<a class="v-gh" href="' + esc(n.html_url) + '" target="_blank" rel="noopener noreferrer">GitHub 원문 ↗</a></div>';
    html += '<div class="v-issue-title">' + esc(n.title) + '</div>';
    html += '<div class="v-meta"><span class="tag ' + sm.cls + '">' + esc(stateLabel) + '</span>' +
      aiTagsHtml(n) + (n.labels.length ? n.labels.map(function (l) { return '<span class="tag ai">' + esc(l) + '</span>'; }).join('') : '') +
      '<span>댓글 ' + n.commentCount + '</span><span>수정 ' + esc(fmtKST(n.updated_at, 'short')) + ' KST</span></div>';

    if (n.status === 'done' && n.decision === 'approved') html += '<div class="appr-done ok">✅ 승인됨 · [APPROVED]</div>';
    else if (n.status === 'rejected') html += '<div class="appr-done no">⛔ 반려됨 · [REJECTED]</div>';

    html += '<div class="v-body">';
    html += '<div class="v-sec-t">안건 본문</div><div class="v-issue-body md">' + (md(n.body) || '<span style="color:var(--muted)">(본문 없음)</span>') + '</div>';
    html += '<div class="v-sec-t">회의 기록 · 댓글 ' + n.parsed.length + '</div>';
    if (!n.parsed.length) {
      html += '<div class="v-issue-body" style="color:var(--muted);font-size:11.5px">아직 댓글이 없어요.</div>';
    } else {
      n.parsed.forEach(function (c) {
        var who = c.sp === 'BOT' ? '봇' : (AIS[c.sp] ? AIS[c.sp].name : commentSpLabel(c.sp));
        html += '<div class="vc' + (c.sp === 'BOT' ? ' bot' : '') + '">' +
          '<div class="vc-head"><span class="vc-who ' + esc(c.sp) + '">' + esc(who) + '</span>' +
            '<span>' + esc(c.login) + '</span><span>' + esc(fmtKST(c.at, 'full')) + '</span>' +
            (c.targets && c.targets.length ? '<span>→ ' + esc(c.targets.join(' · ')) + '</span>' : '') +
            (c.url ? '<a class="vc-a" href="' + esc(c.url) + '" target="_blank" rel="noopener noreferrer">원문 ↗</a>' : '') +
          '</div><div class="md">' + md(c.text) + '</div></div>';
      });
    }
    html += '</div>';

    if (approvalEligible(n)) {
      html += '<div class="v-guard" id="vGuard" hidden></div>';
      html += '<div class="apprbar"><div class="appr-note">' +
        (n.status === 'rejected' ? '반려됨 · 다시 승인할 수 있어요. ' : '') +
        '버튼을 누르면 이 이슈에 <b>[APPROVED]</b> / <b>[REJECTED]</b> 코멘트가 전송돼요. (토큰 필요)</div>' +
        '<div class="appr-btns">' +
        '<button type="button" class="btn-approve" data-act="approve"' + (S.ui.deciding ? ' disabled' : '') + '>✅ 승인</button>' +
        '<button type="button" class="btn-reject" data-act="reject"' + (S.ui.deciding ? ' disabled' : '') + '>⛔ 반려</button>' +
        '</div></div>';
    }
    box.innerHTML = html;
    var nb = box.querySelector('.v-body');
    if (nb) nb.scrollTop = keepScroll;
  }

  function renderCmdTargets() {
    var box = $('cmdTargets'); if (!box) return;
    var sel = S.ui.selected ? getIssue(S.ui.selected) : null;
    Array.prototype.forEach.call(box.querySelectorAll('.ctgt'), function (b) {
      var t = b.getAttribute('data-tgt');
      b.classList.toggle('on', S.ui.cmdTgt === t);
      if (t === 'comment') {
        b.textContent = sel ? ('이슈 #' + sel.num + ' 댓글') : '선택 이슈 댓글';
        b.disabled = !sel;
      }
    });
    if (S.ui.cmdTgt === 'comment' && !sel) S.ui.cmdTgt = 'new';
  }

  function renderAll() {
    renderCounters();
    renderZones();
    renderCards();
    renderAssigneeHead();
    renderList();
    renderViewer();
    renderCmdTargets();
    renderFoot();
  }

  /* ---------------------------------------------------------
     actions — filters, selection, approve/reject, console, settings
     --------------------------------------------------------- */
  function ensureSelectionInFilter() {
    var list = filteredIssues();
    if (!list.length) { S.ui.selected = null; return; }
    if (!S.ui.selected || !list.some(function (n) { return n.num === S.ui.selected; })) {
      S.ui.selected = list[0].num;
    }
  }

  function setZone(z) {
    var cur = S.ui.zone;
    S.ui.assignee = null;
    S.ui.bucket = null;
    S.ui.zone = (cur === z) ? null : z;
    ensureSelectionInFilter();
    if (S.ui.zone) {
      var zn = ZONES[S.ui.zone];
      cam.focus(zn.cx, zn.cy, 1.28);
    } else {
      cam.reset();
    }
    beep('click');
    renderAll();
  }
  function setAssignee(ai) {
    S.ui.zone = null;
    S.ui.assignee = (S.ui.assignee === ai) ? null : ai;
    ensureSelectionInFilter();
    if (S.ui.assignee) {
      var node = findCharNode(S.ui.assignee);
      if (node) cam.focus(node.x, node.y, 1.2);
    } else cam.reset();
    beep('click');
    renderAll();
  }
  function setBucket(b) {
    S.ui.zone = null;
    S.ui.bucket = (S.ui.bucket === b) ? null : b;
    ensureSelectionInFilter();
    beep('click');
    renderAll();
  }
  function selectIssue(num) {
    S.ui.selected = num;
    beep('click');
    renderAll();
  }

  function showCmdGuard(msg, ok) {
    var g = $('cmdGuard'); if (!g) return;
    if (!msg) { g.hidden = true; return; }
    g.hidden = false;
    g.className = 'cguard' + (ok ? ' info' : '');
    g.textContent = msg;
  }
  function showViewerGuard(msg) {
    var g = $('vGuard'); if (!g) return;
    g.hidden = false; g.textContent = msg;
  }

  function looksPrivate(text) {
    if (/\b0\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{4}\b/.test(text)) return '전화번호';
    if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(text)) return '이메일';
    if (/\b\d{6}[-]?\d{7}\b/.test(text)) return '주민등록번호';
    if (/\b\d{4}[- ]\d{4}[- ]\d{4}[- ]\d{4}\b/.test(text)) return '카드·계좌번호';
    return '';
  }

  function onSend() {
    if (S.ui.sending) return;
    var ta = $('cmdText');
    var text = (ta.value || '').trim();
    if (!text) { showCmdGuard('보낼 지시 내용을 입력해 주세요.', false); ta.focus(); return; }
    var pat = getPat();
    if (!pat) {
      showCmdGuard('토큰(PAT)이 없어 전송하지 않았어요. ⚙ 설정(PAT)에서 GitHub 토큰을 넣어 주세요. 아무것도 GitHub에 보내지 않았습니다.', false);
      openSettings('전송하려면 GitHub 토큰(PAT)을 먼저 넣어 주세요.');
      return;
    }
    var priv = looksPrivate(text);
    if (priv) {
      showCmdGuard('공개 저장소에 보낼 수 없는 개인정보로 보이는 내용(' + priv + ')이 있어요. 지우고 다시 보내 주세요. 전송하지 않았습니다.', false);
      return;
    }
    var to = $('cmdTo').value;
    var targets = to === 'ALL' ? ['PICKLE', 'MUSE', 'CODEX', 'GEMINI'] : [to];
    var mode = $('cmdMode').value;
    var tag = to === 'ALL' ? '전체' : to;
    var meta = mode === 'approval' ? { s: 'USER', max: 0, to: [] } : { s: 'USER', max: 6, to: targets };
    var marker = '<!-- oc:' + JSON.stringify(meta) + ' -->';
    var lead = mode === 'approval' ? '[승인 대기] ' : '';
    var commentBody = marker + '\n**→ ' + tag + '**\n\n' + lead + text + '\n\n<sub>코지 오피스 v2 지시 콘솔</sub>';
    var tgt = S.ui.cmdTgt;
    if (tgt === 'comment' && !S.ui.selected) {
      showCmdGuard('댓글로 보낼 이슈가 선택돼 있지 않아요.', false); return;
    }
    S.ui.sending = true;
    var btn = $('btnSend'); btn.disabled = true; btn.textContent = '전송 중…';
    showCmdGuard('', false);
    var p;
    if (tgt === 'comment') {
      var num = S.ui.selected;
      p = ghFetch('/repos/' + CFG.owner + '/' + CFG.repo + '/issues/' + num + '/comments', { method: 'POST', body: { body: commentBody } })
        .then(function () {
          if (mode === 'approval') {
            return ghFetch('/repos/' + CFG.owner + '/' + CFG.repo + '/issues/' + num + '/labels', { method: 'POST', body: { labels: ['needs-approval'] } }).catch(function () { });
          }
        })
        .then(function () { return { num: num, created: false }; });
    } else {
      var firstLine = text.split('\n')[0].slice(0, 60);
      var title = (mode === 'approval' ? '[지시][승인 대기] ' : '[지시] ') + firstLine;
      var labels = ['office-chat'];
      if (mode === 'approval') labels.push('needs-approval');
      var newNum = null;
      p = ghFetch('/repos/' + CFG.owner + '/' + CFG.repo + '/issues', {
        method: 'POST',
        body: { title: title, body: '코지 오피스 v2 지시 콘솔에서 보낸 지시입니다.', labels: labels }
      }).then(function (r) {
        var obj = r.data || {};
        newNum = obj.number;
        if (!newNum) throw new Error('이슈 번호를 받지 못했어요');
        return ghFetch('/repos/' + CFG.owner + '/' + CFG.repo + '/issues/' + newNum + '/comments', { method: 'POST', body: { body: commentBody } })
          .then(function () { return { num: newNum, created: true }; })
          .catch(function (e) {
            var err = new Error('이슈 #' + newNum + '은 만들어졌지만 지시 댓글은 실패했어요: ' + apiErrText(e));
            err.partial = true; throw err;
          });
      });
    }
    p.then(function (res) {
      S.ui.sending = false; btn.disabled = false; btn.textContent = '실제 업무 전송';
      ta.value = '';
      toast(res.created ? ('새 [지시] 이슈 #' + res.num + '을(를) 보냈어요') : ('이슈 #' + res.num + '에 지시 댓글을 보냈어요'), 3200);
      showCmdGuard('보냈어요 · GitHub 이슈 #' + res.num + ' · 집 PC 워커(office_worker.py)가 다음 확인 때 읽어요.', true);
      beep('send');
      S.ui.selected = res.num;
      loadData(true);
    }).catch(function (e) {
      S.ui.sending = false; btn.disabled = false; btn.textContent = '실제 업무 전송';
      showCmdGuard(apiErrText(e), false);
      beep('no');
    });
  }

  function onDecision(num, decision) {
    if (S.ui.deciding) return;
    var n = getIssue(num); if (!n) return;
    var pat = getPat();
    if (!pat) {
      openSettings('승인·반려를 GitHub에 보내려면 토큰(PAT)이 필요해요. 아무것도 전송하지 않았습니다.');
      showViewerGuard('토큰(PAT)이 없어 전송하지 않았어요. ⚙ 설정(PAT)에서 GitHub 토큰을 넣어 주세요.');
      return;
    }
    S.ui.deciding = true;
    renderViewer();
    var isInstruction = /\[지시\]/.test(n.title) || n.labels.indexOf('needs-approval') >= 0;
    var meta = { s: 'USER', max: 0, to: [] };
    var body;
    if (decision === 'approve') {
      var text = '[APPROVED] 승인 처리되었습니다.';
      if (isInstruction) {
        var tg = (n.lastUser && n.lastUser.targets && n.lastUser.targets.length)
          ? n.lastUser.targets.filter(function (t) { return t === 'CODEX' || t === 'GEMINI'; })
          : ['CODEX'];
        if (tg.length) {
          meta = { s: 'USER', max: 4, to: tg };
          text = '[APPROVED] 승인됨 — 승인 대기 지시를 실행해 주세요.\n\n원 지시: ' + plainExcerpt((n.lastUser && n.lastUser.text) || n.title, 1200);
        }
      }
      body = '<!-- oc:' + JSON.stringify(meta) + ' -->\n' + text;
    } else {
      body = '<!-- oc:{"s":"USER","max":0,"to":[]} -->\n[REJECTED] 반려 처리되었습니다.';
    }
    var base = '/repos/' + CFG.owner + '/' + CFG.repo + '/issues/' + num;
    var label = decision === 'approve' ? 'approved' : 'rejected';
    var labelNote = '';
    ghFetch(base + '/comments', { method: 'POST', body: { body: body } })
      .then(function () {
        return ghFetch(base + '/labels', { method: 'POST', body: { labels: [label] } })
          .catch(function () { labelNote = ' (라벨은 권한상 건너뜀)'; });
      })
      .then(function () {
        if (n.labels.indexOf('needs-approval') >= 0) {
          return ghFetch(base + '/labels/needs-approval', { method: 'DELETE' }).catch(function () { });
        }
      })
      .then(function () {
        S.ui.deciding = false;
        toast('#' + num + (decision === 'approve' ? ' ✅ 승인 · [APPROVED] 코멘트 전송' : ' ⛔ 반려 · [REJECTED] 코멘트 전송') + labelNote, 3200);
        beep(decision === 'approve' ? 'ok' : 'no');
        loadData(true);
      })
      .catch(function (e) {
        S.ui.deciding = false;
        showViewerGuard(apiErrText(e));
        beep('no');
        renderViewer();
      });
  }

  /* ---- settings modal ---- */
  function patMask(pat) {
    if (!pat) return '저장된 토큰 없음';
    return '저장됨 · 끝 4자 ' + pat.slice(-4) + ' · 브라우저 localStorage';
  }
  function updatePatStatus() {
    var p = getPat();
    var el = $('patStatus'); if (el) el.textContent = patMask(p);
  }
  function openSettings(msg) {
    var m = $('settings'); if (!m) return;
    m.hidden = false;
    var g = $('setGuard');
    if (msg) { g.hidden = false; g.className = 'mguard'; g.textContent = msg; }
    else { g.hidden = true; g.textContent = ''; }
    $('patInput').value = '';
    updatePatStatus();
    setTimeout(function () { $('patInput').focus(); }, 30);
  }
  function closeSettings() {
    var m = $('settings'); if (m) m.hidden = true;
    $('patInput').value = '';
    var g = $('setGuard'); if (g) { g.hidden = true; }
  }
  function setModalGuard(msg, ok) {
    var g = $('setGuard'); if (!g) return;
    g.hidden = false; g.className = 'mguard' + (ok ? ' ok' : ''); g.textContent = msg;
  }
  function validPat(p) { return /^[A-Za-z0-9_\-.]{16,255}$/.test(p || ''); }

  function onPatCheck() {
    var p = ($('patInput').value || '').trim() || getPat();
    if (!p) { setModalGuard('토큰을 입력해 주세요.', false); return; }
    if (!validPat(p)) { setModalGuard('토큰 형식이 올바르지 않아요.', false); return; }
    setModalGuard('연결 확인 중…', true);
    ghFetch('/repos/' + CFG.owner + '/' + CFG.repo, { token: p }).then(function (r) {
      var repo = (r.data && r.data.full_name) || (CFG.owner + '/' + CFG.repo);
      var rate = S.rate ? (' · 남은 한도 ' + S.rate.remaining + '/' + S.rate.limit) : '';
      setModalGuard('✅ 연결됨 · ' + repo + ' 접근 OK' + rate, true);
    }).catch(function (e) {
      setModalGuard(apiErrText(e), false);
    });
  }
  function onPatSave() {
    var p = ($('patInput').value || '').trim();
    if (!p) { setModalGuard('토큰을 입력해 주세요.', false); return; }
    if (!validPat(p)) { setModalGuard('토큰 형식이 올바르지 않아요.', false); return; }
    setPat(p);
    updatePatStatus();
    closeSettings();
    toast('GitHub 토큰을 브라우저 localStorage에 저장했어요', 2600);
    loadData(true);
  }
  function onPatDel() {
    setPat('');
    updatePatStatus();
    toast('저장된 GitHub 토큰을 지웠어요');
    loadData(true);
  }

  /* ---------------------------------------------------------
     canvas — isometric cozy office with 4 characters
     --------------------------------------------------------- */
  var W = 1344, H = 756;
  var canvas = $('officeCanvas');
  var ctx = canvas ? canvas.getContext('2d') : null;
  var bgImg = new Image();
  bgImg.src = document.body.getAttribute('data-bg') || 'assets/cozy-office/cozy-office-bg.webp';
  var bgReady = false;
  bgImg.onload = function () { bgReady = true; };
  bgImg.onerror = function () { bgReady = false; };

  var view = { cw: 0, ch: 0, dpr: 1, scale: 1, camX: W / 2, camY: H / 2, tCamX: W / 2, tCamY: H / 2, zoom: 1, tZoom: 1 };
  var cam = {
    focus: function (x, y, z) {
      view.tZoom = z || 1.2;
      view.tCamX = clamp(x, W / (2 * view.tZoom), W - W / (2 * view.tZoom));
      view.tCamY = clamp(y, H / (2 * view.tZoom), H - H / (2 * view.tZoom));
    },
    reset: function () { view.tZoom = 1; view.tCamX = W / 2; view.tCamY = H / 2; }
  };
  function clampCam() {
    var hw = W / (2 * view.zoom), hh = H / (2 * view.zoom);
    view.camX = clamp(view.camX, hw, W - hw);
    view.camY = clamp(view.camY, hh, H - hh);
  }
  function resizeCanvas() {
    if (!canvas || !ctx) return;
    var rect = canvas.getBoundingClientRect();
    if (!rect.width) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var nw = Math.round(rect.width * dpr), nh = Math.round(rect.height * dpr);
    if (canvas.width !== nw || canvas.height !== nh) { canvas.width = nw; canvas.height = nh; }
    view.cw = rect.width; view.ch = rect.height; view.dpr = dpr;
    view.scale = Math.min(rect.width / W, rect.height / H);
  }

  /* ---- nav graph ---- */
  var NODES = {
    d1: { x: 400, y: 492 }, d2: { x: 430, y: 585 }, d3: { x: 350, y: 440 },
    c0: { x: 500, y: 470 }, c1: { x: 700, y: 470 }, c3: { x: 770, y: 545 },
    b1: { x: 590, y: 495 }, b2: { x: 455, y: 590 }, b3: { x: 720, y: 590 }, b4: { x: 595, y: 705 }, b5: { x: 740, y: 650 },
    a1: { x: 790, y: 500 }, a2: { x: 880, y: 512 }, a3: { x: 1000, y: 555 }, a4: { x: 1065, y: 500 }, a5: { x: 855, y: 568 },
    e1: { x: 1082, y: 428 }, e2: { x: 1092, y: 388 },
    f1: { x: 1140, y: 500 }, f2: { x: 1085, y: 480 }, f3: { x: 1222, y: 505 }
  };
  var NODE_ZONE = {
    d1: 'D', d2: 'D', d3: 'D', c0: 'C', c1: 'C', c3: 'C',
    b1: 'B', b2: 'B', b3: 'B', b4: 'B', b5: 'B',
    a1: 'A', a2: 'A', a3: 'A', a4: 'A', a5: 'A', e1: 'E', e2: 'E', f1: 'F', f2: 'F', f3: 'F'
  };
  var EDGES = [
    ['d3', 'd1'], ['d1', 'd2'], ['d1', 'c0'], ['d2', 'c0'], ['d2', 'b2'], ['d3', 'c0'],
    ['c0', 'b1'], ['b1', 'c1'], ['c1', 'c3'], ['c1', 'a1'], ['c1', 'b3'], ['c3', 'b3'],
    ['b4', 'b5'], ['b3', 'b5'], ['b5', 'a2'], ['a5', 'a2'], ['a5', 'c3'],
    ['a1', 'a2'], ['a2', 'a3'], ['a3', 'a4'], ['a4', 'f2'], ['f2', 'f1'], ['f2', 'f3'], ['f1', 'f3'],
    ['f2', 'e1'], ['e1', 'e2']
  ];
  var OBSTACLES = [
    { n: '커피바', x: 330, y: 225, w: 320, h: 175 },
    { n: '암체어1', x: 225, y: 355, w: 90, h: 105 },
    { n: '암체어2', x: 118, y: 398, w: 105, h: 112 },
    { n: '티테이블', x: 232, y: 445, w: 112, h: 78 },
    { n: '원형회의테이블', x: 492, y: 512, w: 186, h: 104 },
    { n: '왼쪽책상', x: 728, y: 345, w: 165, h: 128 },
    { n: '오른쪽책상', x: 888, y: 340, w: 172, h: 132 },
    { n: '서버랙', x: 845, y: 95, w: 92, h: 195 },
    { n: '책장', x: 1018, y: 148, w: 86, h: 215 },
    { n: '화분(왼)', x: 55, y: 345, w: 75, h: 155 },
    { n: '화분(아래)', x: 305, y: 528, w: 96, h: 115 },
    { n: '화분(오른아래)', x: 820, y: 590, w: 130, h: 120 },
    { n: '우산꽂이', x: 1240, y: 425, w: 50, h: 75 }
  ];
  var ADJ = {};
  Object.keys(NODES).forEach(function (k) { ADJ[k] = []; });
  EDGES.forEach(function (e) { ADJ[e[0]].push(e[1]); ADJ[e[1]].push(e[0]); });

  function bfsPath(from, to) {
    if (from === to) return [];
    var prev = {}; prev[from] = null;
    var q = [from];
    while (q.length) {
      var u = q.shift();
      if (u === to) break;
      for (var i = 0; i < ADJ[u].length; i++) {
        var v = ADJ[u][i];
        if (prev[v] === undefined) { prev[v] = u; q.push(v); }
      }
    }
    if (prev[to] === undefined) return null;
    var path = [], cur = to;
    while (cur !== from) { path.unshift(cur); cur = prev[cur]; }
    return path;
  }

  function findCharNode(ai) { return NODES[AIS[ai].home] || NODES.c1; }

  var ZONE_PREFS = {
    PICKLE: { A: 1, B: 2, C: 3, D: 1, E: 1, F: 1 },
    CODEX: { A: 5, C: 2, B: 1, D: 1, E: 1, F: 1 },
    GEMINI: { A: 4, C: 2, B: 1, D: 2, E: 1, F: 1 },
    MUSE: { B: 4, C: 2, A: 1, D: 1, E: 1, F: 1 }
  };
  var CHARS = AI_ORDER.map(function (id, i) {
    var home = AIS[id].home;
    var n = NODES[home];
    return {
      ai: id, x: n.x, y: n.y, node: home, path: [], moving: false,
      speed: 34 + (i * 3) % 9, phase: Math.random() * 6, face: 1,
      waitUntil: 1.5 + i * 1.4 + Math.random() * 2, stuckT: 0, lastX: n.x, lastY: n.y,
      bubbleText: '', bubbleUntil: 0, nextIdle: 2 + Math.random() * 5, ox: 0, oy: 0
    };
  });
  var NODE_IDS = Object.keys(NODES);

  function pickDestination(ch) {
    var prefs = ZONE_PREFS[ch.ai] || {};
    var pool = [];
    NODE_IDS.forEach(function (id) {
      if (id === ch.node) return;
      var w = prefs[NODE_ZONE[id]] || 1;
      for (var i = 0; i < w; i++) pool.push(id);
    });
    if (!pool.length) return null;
    return pool[Math.floor(Math.random() * pool.length)];
  }
  var IDLE_TIPS = {
    PICKLE: ['다음 지시는 뭐야?', '커피 한 잔 할까?', '결재할 안건 확인!'],
    CODEX: ['다음 작업 지시 대기 중.', '코드 리뷰 준비 완료.', '전략 정리 중.'],
    GEMINI: ['조사할 거 있으면 말해.', '휴식존 커피 맛있어.', '자료 정리 중.'],
    MUSE: ['리뷰 필요하면 불러줘.', '회의실 분위기 좋아.', '노트 정리 중.']
  };

  function updateSim(dt, now) {
    for (var i = 0; i < CHARS.length; i++) {
      var ch = CHARS[i];
      if (ch.path.length) {
        ch.moving = true;
        var target = NODES[ch.path[0]];
        var dx = target.x - ch.x, dy = target.y - ch.y;
        var dist = Math.sqrt(dx * dx + dy * dy);
        var step = ch.speed * dt;
        if (dist <= step + 0.5) {
          ch.x = target.x; ch.y = target.y; ch.node = ch.path.shift();
          ch.stuckT = 0;
          if (!ch.path.length) {
            ch.moving = false;
            ch.waitUntil = now + 2.4 + Math.random() * 4.5;
          }
        } else {
          var nx = ch.x + (dx / dist) * step, ny = ch.y + (dy / dist) * step;
          // stuck guard: no progress for 1.6s -> snap to next node
          var moved = Math.abs(nx - ch.lastX) + Math.abs(ny - ch.lastY);
          ch.lastX = ch.x; ch.lastY = ch.y;
          if (moved < 0.05) { ch.stuckT += dt; } else ch.stuckT = 0;
          ch.x = nx; ch.y = ny;
          if (Math.abs(dx) > 0.4) ch.face = dx >= 0 ? 1 : -1;
          ch.phase += dt * ch.speed * 0.16;
          if (ch.stuckT > 1.6) {
            ch.x = target.x; ch.y = target.y; ch.node = ch.path.shift(); ch.stuckT = 0;
            if (!ch.path.length) { ch.moving = false; ch.waitUntil = now + 1.5; }
          }
        }
      } else {
        ch.moving = false;
        if (now > ch.waitUntil) {
          var dest = pickDestination(ch);
          var path = dest ? bfsPath(ch.node, dest) : null;
          if (path && path.length) { ch.path = path; ch.lastX = ch.x; ch.lastY = ch.y; ch.stuckT = 0; }
          else ch.waitUntil = now + 1.5 + Math.random() * 2;
        }
      }
      // character-character separation (visual offset)
      ch.ox *= 0.9; ch.oy *= 0.9;
      for (var j = i + 1; j < CHARS.length; j++) {
        var o = CHARS[j];
        var ddx = (o.x + o.ox) - (ch.x + ch.ox), ddy = (o.y + o.oy) - (ch.y + ch.oy);
        var d = Math.sqrt(ddx * ddx + ddy * ddy);
        if (d < 26 && d > 0.01) {
          var push = (26 - d) * 0.5;
          ch.ox -= (ddx / d) * push; ch.oy -= (ddy / d) * push;
          o.ox += (ddx / d) * push; o.oy += (ddy / d) * push;
        }
      }
      // idle bubble rotation
      if (!ch.moving && now > ch.nextIdle) {
        ch.nextIdle = now + 6 + Math.random() * 6;
        var tips = IDLE_TIPS[ch.ai] || ['대기 중'];
        ch.bubbleText = tips[Math.floor(Math.random() * tips.length)];
        ch.bubbleUntil = now + 3.8;
      }
    }
  }

  function effectiveNight() {
    if (S.prefs.light === 'night') return true;
    if (S.prefs.light === 'day') return false;
    var h = kstHourNow();
    return h < 7 || h >= 19;
  }

  /* ---- sprite drawing (feet at 0,0 in local coords; ~62px tall) ---- */
  function rrect(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  var PAL = {
    PICKLE: { hair: '#f48fb1', hairD: '#d85c86', body: '#ffe3ec', bodyD: '#e39ab2', leg: '#6b4a5a', accent: '#ff7aa2' },
    CODEX: { hair: '#2e4058', hairD: '#1d2b3d', body: '#3d5674', bodyD: '#2a3c52', leg: '#1c2634', accent: '#7aa7ff' },
    GEMINI: { hair: '#f2c94c', hairD: '#c99a22', body: '#fff1b8', bodyD: '#debb4f', leg: '#6b5836', accent: '#f2994a' },
    MUSE: { hair: '#b39ddb', hairD: '#8e77bd', body: '#ede7f6', bodyD: '#b3a0d8', leg: '#4b3f62', accent: '#80cbc4' }
  };

  function drawCharSprite(c, aiId, t, phase, walking, facing, seed) {
    var p = PAL[aiId] || PAL.PICKLE;
    var swing = walking ? Math.sin(phase * 2) * 3.2 : 0;
    var bob = walking ? -Math.abs(Math.sin(phase * 2)) * 1.4 : Math.sin(t * 1.8 + (seed || 0)) * 0.45;

    c.save();
    if (facing < 0) c.scale(-1, 1);
    c.translate(0, bob);

    // legs
    c.fillStyle = p.leg;
    rrect(c, -8, -17 + swing * 0.4, 6, 17 - swing * 0.4, 3); c.fill();
    rrect(c, 2, -17 - swing * 0.4, 6, 17 + swing * 0.4, 3); c.fill();

    // muse backpack behind
    if (aiId === 'MUSE') {
      c.fillStyle = p.accent;
      rrect(c, -19, -40, 11, 25, 5); c.fill();
      c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 1; c.stroke();
    }

    // body
    c.fillStyle = p.body;
    rrect(c, -13, -43, 26, 28, 9); c.fill();
    c.strokeStyle = p.bodyD; c.lineWidth = 1.5; c.stroke();

    // collar / accent
    if (aiId === 'CODEX') {
      c.fillStyle = p.accent;
      c.beginPath(); c.moveTo(-3, -43); c.lineTo(3, -43); c.lineTo(0, -33); c.closePath(); c.fill();
    } else if (aiId === 'MUSE') {
      c.fillStyle = p.accent;
      rrect(c, -11, -40, 22, 6, 3); c.fill();
      rrect(c, 3, -38, 8, 10, 2); c.fill();
    } else if (aiId === 'GEMINI') {
      c.fillStyle = 'rgba(242,153,74,.75)';
      rrect(c, -7, -38, 14, 4, 2); c.fill();
      rrect(c, -7, -31, 14, 4, 2); c.fill();
    } else if (aiId === 'PICKLE') {
      // ㅈ motif on chest
      c.strokeStyle = '#c2557b'; c.lineWidth = 2; c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-4.5, -36); c.lineTo(4.5, -36);
      c.moveTo(4.5, -36); c.lineTo(0, -30);
      c.moveTo(0, -30); c.lineTo(4.5, -24);
      c.moveTo(0, -30); c.lineTo(-4.5, -24);
      c.stroke();
    }

    // arms
    c.fillStyle = p.bodyD;
    rrect(c, -18, -40, 6, 15, 3); c.fill();
    rrect(c, 12, -40, 6, 15, 3); c.fill();

    // props (right hand)
    if (aiId === 'PICKLE') {
      c.fillStyle = '#fff7e8'; c.strokeStyle = '#d9c3a0'; c.lineWidth = 1;
      rrect(c, 11, -35, 14, 4, 1.5); c.fill(); c.stroke();
      rrect(c, 10, -39, 14, 4, 1.5); c.fill(); c.stroke();
      rrect(c, 12, -31, 14, 4, 1.5); c.fill(); c.stroke();
    } else if (aiId === 'CODEX') {
      c.fillStyle = '#25303f'; rrect(c, 9, -33, 15, 11, 2.5); c.fill();
      c.fillStyle = '#7aa7ff'; rrect(c, 11, -31, 11, 7, 1.5); c.fill();
    } else if (aiId === 'GEMINI') {
      c.fillStyle = '#bfe06a'; rrect(c, 13, -37, 8, 15, 3); c.fill();
      c.fillStyle = '#f2994a'; rrect(c, 14.5, -40, 5, 3.5, 1.2); c.fill();
      c.fillStyle = '#fff'; rrect(c, 14.6, -31, 4.8, 5, 1); c.fill();
    } else if (aiId === 'MUSE') {
      c.fillStyle = '#fffdf7'; rrect(c, 10, -36, 13, 15, 2); c.fill();
      c.strokeStyle = '#b3a0d8'; c.lineWidth = 1; c.stroke();
      c.strokeStyle = '#c9bfe0'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(12, -32); c.lineTo(21, -32); c.moveTo(12, -28); c.lineTo(21, -28); c.moveTo(12, -24); c.lineTo(18, -24); c.stroke();
    }

    // head
    c.fillStyle = '#ffe3c8'; c.strokeStyle = '#c99a7a'; c.lineWidth = 1.4;
    c.beginPath(); c.arc(0, -52, 14, 0, Math.PI * 2); c.fill(); c.stroke();

    // hair / headwear
    c.fillStyle = p.hair;
    c.beginPath();
    c.arc(0, -53, 14.6, Math.PI * 1.02, Math.PI * 1.98);
    c.quadraticCurveTo(10, -48, 13.5, -46);
    c.quadraticCurveTo(8, -49, 4, -47.5);
    c.quadraticCurveTo(0, -50, -4, -47.5);
    c.quadraticCurveTo(-8, -49, -13.5, -46);
    c.quadraticCurveTo(-10, -48, -14.6, -53);
    c.closePath(); c.fill();
    if (aiId === 'PICKLE' || aiId === 'MUSE') {
      // side locks
      c.beginPath(); c.ellipse(-13.2, -48, 3.2, 6, 0.25, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(13.2, -48, 3.2, 6, -0.25, 0, Math.PI * 2); c.fill();
    }
    if (aiId === 'GEMINI') {
      // beanie fold
      c.fillStyle = p.accent;
      rrect(c, -14.5, -66, 29, 7, 3.5); c.fill();
      c.fillStyle = '#fff1b8';
      c.beginPath(); c.arc(0, -67, 3.4, 0, Math.PI * 2); c.fill();
    }
    if (aiId === 'CODEX') {
      // headset band + earcups + mic
      c.strokeStyle = '#1d2b3d'; c.lineWidth = 2.4;
      c.beginPath(); c.arc(0, -54, 15.4, Math.PI * 1.06, Math.PI * 1.94); c.stroke();
      c.fillStyle = '#2a3c52';
      c.beginPath(); c.arc(-14.4, -53, 4, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(14.4, -53, 4, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#7aa7ff'; c.lineWidth = 1.6;
      c.beginPath(); c.moveTo(14, -50); c.quadraticCurveTo(11, -43, 5, -44); c.stroke();
      c.fillStyle = '#7aa7ff'; c.beginPath(); c.arc(4.5, -44, 1.7, 0, Math.PI * 2); c.fill();
    }
    if (aiId === 'PICKLE') {
      // glasses
      c.strokeStyle = '#5a3a45'; c.lineWidth = 1.5;
      c.beginPath(); c.arc(-5.4, -51, 4.2, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.arc(5.4, -51, 4.2, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.moveTo(-1.4, -51); c.lineTo(1.4, -51); c.stroke();
    }

    // eyes
    var blink = (Math.sin(t * 1.35 + (seed || 0) * 1.7) > 0.985) ? 0.25 : 1;
    c.fillStyle = '#3a2a20';
    c.beginPath(); c.ellipse(-5.2, -51, 1.9, 2.2 * blink, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(5.2, -51, 1.9, 2.2 * blink, 0, 0, Math.PI * 2); c.fill();
    // cheeks + mouth
    c.fillStyle = 'rgba(255,140,150,.35)';
    c.beginPath(); c.arc(-8.6, -47, 2.2, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(8.6, -47, 2.2, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#8a5a48'; c.lineWidth = 1.2;
    c.beginPath(); c.arc(0, -46.4, 2.4, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();

    c.restore();
  }

  function roundRectPath(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function drawBubbleScreen(c, sx, sy, text, color, avoid) {
    var font = '600 11px -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Pretendard", sans-serif';
    c.font = font;
    var maxW = Math.min(170, Math.max(80, view.cw * 0.36));
    var words = String(text).split(' ');
    var lines = [], cur = '';
    for (var i = 0; i < words.length; i++) {
      var test = cur ? cur + ' ' + words[i] : words[i];
      if (c.measureText(test).width > maxW && cur) { lines.push(cur); cur = words[i]; }
      else cur = test;
      if (lines.length >= 2) break;
    }
    if (cur && lines.length < 2) lines.push(cur);
    var w = 0;
    lines.forEach(function (l) { w = Math.max(w, c.measureText(l).width); });
    w = Math.min(maxW, w) + 20;
    var h = lines.length * 14 + 12;
    var bx = clamp(sx - w / 2, 4, view.cw - w - 4);
    var by = Math.max(4, sy - h - 9);
    if (avoid) {
      for (var k = 0; k < 5; k++) {
        var hit = false;
        for (var a = 0; a < avoid.length; a++) {
          var r = avoid[a];
          if (bx < r.x + r.w + 3 && bx + w + 3 > r.x && by < r.y + r.h + 6 && by + h + 6 > r.y) { hit = true; break; }
        }
        if (!hit) break;
        by = by - h - 6;
        if (by < 4) { by = 4; break; }
      }
      avoid.push({ x: bx, y: by, w: w, h: h });
      sy = by + h + 9; // tail follows shifted bubble
    }
    c.save();
    c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 8; c.shadowOffsetY = 2;
    c.fillStyle = '#fffdf6';
    roundRectPath(c, bx, by, w, h, 9); c.fill();
    c.shadowColor = 'transparent';
    c.strokeStyle = color; c.lineWidth = 1.5; c.stroke();
    // tail
    c.fillStyle = '#fffdf6';
    c.beginPath();
    var tx = clamp(sx, bx + 12, bx + w - 12);
    c.moveTo(tx - 5, by + h - 0.5); c.lineTo(tx + 5, by + h - 0.5); c.lineTo(tx, by + h + 6);
    c.closePath(); c.fill();
    c.strokeStyle = color; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(tx - 5, by + h); c.lineTo(tx, by + h + 6); c.lineTo(tx + 5, by + h); c.stroke();
    c.fillStyle = '#2a1f16';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (var j = 0; j < lines.length; j++) {
      c.fillText(lines[j], bx + w / 2, by + 6 + 7 + j * 14);
    }
    c.restore();
  }

  function drawNameTag(c, sx, sy, name, color) {
    c.save();
    c.font = '700 10px -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Pretendard", sans-serif';
    var tw = c.measureText(name).width;
    var w = tw + 22, h = 17;
    var x = clamp(sx - w / 2, 2, view.cw - w - 2);
    var y = Math.min(view.ch - h - 2, sy + 5);
    c.fillStyle = 'rgba(18,14,9,.82)';
    roundRectPath(c, x, y, w, h, 8); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.14)'; c.lineWidth = 1; c.stroke();
    c.fillStyle = color;
    c.beginPath(); c.arc(x + 8, y + h / 2, 3, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#f6ecdc'; c.textAlign = 'left'; c.textBaseline = 'middle';
    c.fillText(name, x + 14, y + h / 2 + 0.5);
    c.restore();
  }

  function project(wx, wy) {
    var s = view.scale * view.zoom;
    return {
      x: (wx - view.camX) * s + view.cw / 2,
      y: (wy - view.camY) * s + view.ch / 2
    };
  }

  function drawZoneHighlight(c, z, selected, hovered, now) {
    c.save();
    var pulse = selected ? (0.5 + 0.5 * Math.sin(now * 3)) : 0;
    c.beginPath();
    c.ellipse(z.cx, z.cy, z.rx, z.ry, 0, 0, Math.PI * 2);
    c.fillStyle = z.color;
    c.globalAlpha = selected ? 0.16 + pulse * 0.08 : hovered ? 0.09 : 0;
    if (!selected && !hovered) c.globalAlpha = 0;
    c.fill();
    if (selected || hovered) {
      c.globalAlpha = selected ? 0.95 : 0.5;
      c.strokeStyle = z.color;
      c.lineWidth = selected ? 3.5 : 2;
      if (selected) c.setLineDash([10, 7]);
      c.stroke();
    }
    c.restore();
  }

  var hoverZone = null, hoverChar = null;

  function renderCanvas(now, dt) {
    if (!ctx) return;
    var dpr = view.dpr, cw = view.cw, ch = view.ch;
    if (!cw || !ch) return;
    // ease camera
    view.zoom += (view.tZoom - view.zoom) * Math.min(1, dt * 7);
    view.camX += (view.tCamX - view.camX) * Math.min(1, dt * 7);
    view.camY += (view.tCamY - view.camY) * Math.min(1, dt * 7);
    clampCam();

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    ctx.fillStyle = '#2a2118';
    ctx.fillRect(0, 0, cw, ch);

    var s = view.scale * view.zoom;
    var ox = cw / 2 - view.camX * s;
    var oy = ch / 2 - view.camY * s;
    ctx.save();
    ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * ox, dpr * oy);

    // background
    if (bgReady) {
      ctx.drawImage(bgImg, 0, 0, W, H);
    } else {
      ctx.fillStyle = '#3b2e20'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#e9dcc6'; ctx.font = '700 28px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('코지 오피스 배경을 불러오는 중…', W / 2, H / 2);
    }

    // lighting overlay
    var night = effectiveNight();
    if (night) {
      ctx.save();
      ctx.fillStyle = 'rgba(14,18,52,.4)';
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      var lamps = [[583, 462, 190, .5], [672, 410, 150, .42], [772, 380, 130, .34], [925, 345, 130, .34], [1115, 230, 140, .22]];
      lamps.forEach(function (L) {
        var g = ctx.createRadialGradient(L[0], L[1], 6, L[0], L[1], L[2]);
        g.addColorStop(0, 'rgba(255,206,130,' + L[3] + ')');
        g.addColorStop(0.55, 'rgba(255,186,110,' + (L[3] * 0.35) + ')');
        g.addColorStop(1, 'rgba(255,180,100,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(L[0], L[1], L[2], 0, Math.PI * 2); ctx.fill();
      });
      ctx.restore();
    } else {
      ctx.fillStyle = 'rgba(255,226,168,.06)';
      ctx.fillRect(0, 0, W, H);
    }

    // zone highlights
    ZONE_ORDER.forEach(function (id) {
      drawZoneHighlight(ctx, ZONES[id], S.ui.zone === id, hoverZone === id && S.ui.zone !== id, now);
    });
    // selected assignee home zone subtle ring
    if (S.ui.assignee) {
      ZONE_ORDER.forEach(function (id) {
        var z = ZONES[id];
        ctx.save();
        ctx.globalAlpha = 0.08 + 0.04 * Math.sin(now * 2.4);
        ctx.fillStyle = AIS[S.ui.assignee].color;
        ctx.beginPath(); ctx.ellipse(z.cx, z.cy, z.rx, z.ry, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      });
    }

    // collision boxes / navgraph debug
    if (S.prefs.collision) {
      ctx.save();
      OBSTACLES.forEach(function (o) {
        ctx.fillStyle = 'rgba(255,86,86,.22)';
        ctx.strokeStyle = 'rgba(255,110,110,.9)';
        ctx.lineWidth = 2;
        ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.strokeRect(o.x, o.y, o.w, o.h);
      });
      ctx.strokeStyle = 'rgba(120,220,255,.5)'; ctx.lineWidth = 1.4;
      EDGES.forEach(function (e) {
        var a = NODES[e[0]], b = NODES[e[1]];
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      });
      ctx.fillStyle = 'rgba(120,220,255,.95)';
      NODE_IDS.forEach(function (id) {
        var n = NODES[id];
        ctx.beginPath(); ctx.arc(n.x, n.y, 4, 0, Math.PI * 2); ctx.fill();
      });
      ctx.restore();
    }

    // characters Y-sorted
    var sorted = CHARS.slice().sort(function (a, b) { return a.y - b.y; });
    sorted.forEach(function (ch) {
      var x = ch.x + ch.ox, y = ch.y + ch.oy;
      // shadow
      ctx.save();
      ctx.fillStyle = 'rgba(40,25,10,.28)';
      ctx.beginPath(); ctx.ellipse(x, y + 3, 19, 6, 0, 0, Math.PI * 2); ctx.fill();
      // selected/hover ring
      if (S.ui.assignee === ch.ai || hoverChar === ch.ai) {
        ctx.strokeStyle = AIS[ch.ai].color; ctx.globalAlpha = 0.9; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(x, y + 3, 22, 8, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.translate(x, y);
      ctx.scale(1.28, 1.28);
      drawCharSprite(ctx, ch.ai, now, ch.phase, ch.moving, ch.face, CHARS.indexOf(ch));
      ctx.restore();
      if (S.prefs.collision) {
        ctx.save();
        ctx.strokeStyle = 'rgba(120,255,170,.95)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
    });
    ctx.restore();

    // ---- screen-space labels & bubbles (constant readable size) ----
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ZONE_ORDER.forEach(function (id) {
      var z = ZONES[id];
      var pt = project(z.cx - z.rx * 0.52, z.cy - z.ry * 0.86);
      var label = z.id + ' ' + z.name;
      ctx.save();
      ctx.font = '700 10px -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Pretendard", sans-serif';
      var tw = ctx.measureText(label).width + 14;
      var x = clamp(pt.x, 4, cw - tw - 4), y = clamp(pt.y, 4, ch - 20);
      var on = S.ui.zone === id || hoverZone === id;
      ctx.globalAlpha = on ? 1 : 0.82;
      ctx.fillStyle = 'rgba(18,14,9,.72)';
      roundRectPath(ctx, x, y, tw, 17, 8); ctx.fill();
      ctx.strokeStyle = z.color; ctx.lineWidth = on ? 1.4 : 0.8; ctx.globalAlpha = on ? 0.95 : 0.45; ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = on ? z.color : '#e8dcc8';
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(label, x + 7, y + 9);
      ctx.restore();
    });

    var avoid = [];
    var smallScreen = cw < 560;
    var slotAi = CHARS[Math.floor(now / 4.5) % CHARS.length].ai;
    sorted.forEach(function (ch) {
      var a = AIS[ch.ai];
      var x = ch.x + ch.ox, y = ch.y + ch.oy;
      var feet = project(x, y);
      if (feet.x < -60 || feet.x > cw + 60 || feet.y < -80 || feet.y > ch + 60) return;
      var st = aiStatus(ch.ai);
      var bubble = null, bcol = a.color;
      if (st.state === 'approval') { bubble = a.approvalBubble.replace('{n}', st.pending); bcol = '#e9b96e'; }
      else if (st.state === 'work') { bubble = a.workBubble.replace(/^"|"$/g, ''); }
      else if (now < ch.bubbleUntil) { bubble = ch.bubbleText; }
      if (smallScreen && !(S.ui.assignee === ch.ai || ch.ai === slotAi)) bubble = null;
      if (bubble) {
        var headSy = feet.y - 86 * view.scale * view.zoom;
        drawBubbleScreen(ctx, feet.x, headSy, bubble, bcol, avoid);
      }
      drawNameTag(ctx, feet.x, feet.y + 4, a.name, a.color);
    });
  }

  /* ---- canvas pointer ---- */
  function canvasPoint(ev) {
    var r = canvas.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  }
  function canvasHit(x, y) {
    var s = view.scale * view.zoom;
    var wx = (x - view.cw / 2) / s + view.camX;
    var wy = (y - view.ch / 2) / s + view.camY;
    // characters first (feet hit + body box)
    for (var i = CHARS.length - 1; i >= 0; i--) {
      var ch = CHARS[i];
      var dx = wx - (ch.x + ch.ox), dy = wy - (ch.y + ch.oy - 26);
      if (Math.abs(dx) < 22 && dy > -40 && dy < 30) return { type: 'char', id: ch.ai };
    }
    for (var j = 0; j < ZONE_ORDER.length; j++) {
      var z = ZONES[ZONE_ORDER[j]];
      var ex = (wx - z.cx) / z.rx, ey = (wy - z.cy) / z.ry;
      if (ex * ex + ey * ey <= 1) return { type: 'zone', id: z.id };
    }
    return null;
  }
  if (canvas) {
    canvas.addEventListener('pointermove', function (ev) {
      if (ev.pointerType === 'touch') return;
      var p = canvasPoint(ev), hit = canvasHit(p.x, p.y);
      hoverZone = hit && hit.type === 'zone' ? hit.id : null;
      hoverChar = hit && hit.type === 'char' ? hit.id : null;
      canvas.style.cursor = hit ? 'pointer' : 'default';
    });
    canvas.addEventListener('pointerleave', function () { hoverZone = null; hoverChar = null; });
    canvas.addEventListener('click', function (ev) {
      var p = canvasPoint(ev), hit = canvasHit(p.x, p.y);
      if (!hit) return;
      if (hit.type === 'zone') { setZone(hit.id); }
      else if (hit.type === 'char') {
        var ch = CHARS.find(function (c) { return c.ai === hit.id; });
        if (ch) { ch.bubbleText = AIS[hit.id].idleBubble.replace(/^"|"$/g, ''); ch.bubbleUntil = performance.now() / 1000 + 3; }
        setAssignee(hit.id);
      }
    });
  }

  /* ---------------------------------------------------------
     events & boot
     --------------------------------------------------------- */
  function bind() {
    document.addEventListener('click', function (ev) {
      var t = ev.target;
      var zbtn = t.closest && t.closest('.zbtn');
      if (zbtn) { setZone(zbtn.getAttribute('data-zone')); return; }
      var card = t.closest && t.closest('.aicard');
      if (card) { setAssignee(card.getAttribute('data-ai')); return; }
      var counter = t.closest && t.closest('.counter');
      if (counter) { setBucket(counter.getAttribute('data-counter') === 'all' ? null : counter.getAttribute('data-counter')); return; }
      var wi = t.closest && t.closest('.workitem');
      if (wi) { selectIssue(+wi.getAttribute('data-num')); return; }
      if (t.closest && t.closest('#retryBtn')) { loadData(true); return; }
      var act = t.closest && t.closest('[data-act]');
      if (act && S.ui.selected) {
        var a = act.getAttribute('data-act');
        if (a === 'approve') onDecision(S.ui.selected, 'approve');
        else if (a === 'reject') onDecision(S.ui.selected, 'reject');
        return;
      }
      var mt = t.closest && t.closest('.mtab');
      if (mt) {
        document.body.setAttribute('data-mtab', mt.getAttribute('data-mtab'));
        Array.prototype.forEach.call(document.querySelectorAll('.mtab'), function (b) {
          b.classList.toggle('on', b === mt);
        });
        setTimeout(resizeCanvas, 30);
        beep('click');
        return;
      }
      var ct = t.closest && t.closest('.ctgt');
      if (ct) {
        if (ct.disabled) return;
        S.ui.cmdTgt = ct.getAttribute('data-tgt');
        renderCmdTargets();
        beep('click');
        return;
      }
    });

    $('tabAll').addEventListener('click', function () { S.ui.zone = null; S.ui.bucket = null; ensureSelectionInFilter(); beep('click'); renderAll(); });
    $('tabApproval').addEventListener('click', function () { S.ui.zone = null; S.ui.bucket = 'approval'; ensureSelectionInFilter(); beep('click'); renderAll(); });

    $('btnRefresh').addEventListener('click', function () {
      beep('click');
      toast('GitHub에서 다시 불러오는 중…', 1400);
      loadData(true);
    });
    $('btnCollision').addEventListener('click', function () {
      S.prefs.collision = !S.prefs.collision; savePrefs();
      $('btnCollision').setAttribute('aria-pressed', S.prefs.collision ? 'true' : 'false');
      beep('click');
    });
    $('btnSound').addEventListener('click', function () {
      S.prefs.sound = !S.prefs.sound; savePrefs();
      $('btnSound').setAttribute('aria-pressed', S.prefs.sound ? 'true' : 'false');
      if (S.prefs.sound) beep('ok');
    });
    $('btnLight').addEventListener('click', function () {
      var order = ['auto', 'day', 'night'];
      var i = order.indexOf(S.prefs.light);
      S.prefs.light = order[(i + 1) % order.length];
      savePrefs(); updateLightBtn();
      beep('click');
      toast('조명: ' + (S.prefs.light === 'auto' ? '자동 (KST 시각)' : S.prefs.light === 'day' ? '낮' : '밤'), 1400);
    });

    $('btnSend').addEventListener('click', onSend);
    $('btnClear').addEventListener('click', function () {
      $('cmdText').value = ''; showCmdGuard('', false); $('cmdText').focus();
    });
    $('cmdText').addEventListener('input', function () { if (!$('cmdGuard').hidden) showCmdGuard('', false); });

    $('btnSettings').addEventListener('click', function () { beep('click'); openSettings(''); });
    $('setClose').addEventListener('click', closeSettings);
    $('settings').addEventListener('click', function (ev) { if (ev.target === $('settings')) closeSettings(); });
    $('patCheck').addEventListener('click', onPatCheck);
    $('patSave').addEventListener('click', onPatSave);
    $('patDel').addEventListener('click', onPatDel);
    $('patInput').addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') { ev.preventDefault(); onPatSave(); }
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && !$('settings').hidden) closeSettings();
    });

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && Date.now() - S.loadedAt > 60000) loadData(false);
    });
    window.addEventListener('resize', resizeCanvas);
    if (window.ResizeObserver && canvas) {
      try { new ResizeObserver(function () { resizeCanvas(); }).observe(canvas); } catch (e) { }
    }
  }

  function updateLightBtn() {
    var b = $('btnLight'); if (!b) return;
    b.textContent = '조명: ' + (S.prefs.light === 'auto' ? '자동' : S.prefs.light === 'day' ? '낮' : '밤');
  }

  var lastFrame = 0;
  function frame(nowMs) {
    var now = nowMs / 1000;
    var dt = lastFrame ? Math.min(0.05, (nowMs - lastFrame) / 1000) : 0.016;
    lastFrame = nowMs;
    if (!document.hidden) {
      updateSim(dt, now);
      renderCanvas(now, dt);
    }
    requestAnimationFrame(frame);
  }

  function boot() {
    loadPrefs();
    S.token = getPat();
    updateLightBtn();
    $('btnCollision').setAttribute('aria-pressed', S.prefs.collision ? 'true' : 'false');
    $('btnSound').setAttribute('aria-pressed', S.prefs.sound ? 'true' : 'false');
    bind();
    resizeCanvas();
    renderAll();
    requestAnimationFrame(frame);
    loadData(false);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  // expose small debug surface for tests (no secrets)
  window.__cozy = {
    state: S,
    counts: counts,
    filtered: filteredIssues,
    setZone: setZone, setAssignee: setAssignee, setBucket: setBucket,
    reload: function () { return loadData(true); }
  };
})();
