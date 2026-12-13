/* =========================================================
   AI Office — isometric room renderer
   의존성 없이 SVG 한 장으로 그리는 아이소메트릭 오피스 씬
   ========================================================= */
(function () {
  'use strict';

  var IX = 0.8660254;
  var W = 440, D = 330, H = 176;

  function P(x, y, z) { return [(x - y) * IX, (x + y) * 0.5 - z]; }
  function n(v) { return Math.round(v * 100) / 100; }
  function pt(p) { return n(p[0]) + ',' + n(p[1]); }
  function polygon(pts, fill, extra) {
    return '<polygon points="' + pts.map(pt).join(' ') + '" fill="' + fill + '"' + (extra || '') + '/>';
  }
  function pathOf(pts, close) {
    var d = 'M' + pts.map(pt).join('L');
    return close === false ? d : d + 'Z';
  }
  function shade(hex, amt) {
    var c = hex.replace('#', '');
    if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
    var r = parseInt(c.slice(0, 2), 16), g = parseInt(c.slice(2, 4), 16), b = parseInt(c.slice(4, 6), 16);
    function f(v) { return Math.max(0, Math.min(255, Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt)))); }
    return '#' + [f(r), f(g), f(b)].map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('');
  }
  function lerp(a, b, t) { return a + (b - a) * t; }

  /* --- 기본 상자 --- */
  function box(x, y, z, w, d, h, color, o) {
    o = o || {};
    var st = o.stroke === false ? '' : ' stroke="rgba(70,52,32,.10)" stroke-width=".8" stroke-linejoin="round"';
    var top = o.top || shade(color, 0.2);
    var left = o.left || color;
    var right = o.right || shade(color, -0.16);
    var s = '';
    s += polygon([P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x, y + d, z + h)], left, st);
    s += polygon([P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x + w, y, z + h)], right, st);
    s += polygon([P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)], top, st);
    return s;
  }

  /* --- 벽면 위 사각형 (y=const 평면) --- */
  function faceY(x1, x2, y, z1, z2, fill, extra) {
    return polygon([P(x1, y, z1), P(x2, y, z1), P(x2, y, z2), P(x1, y, z2)], fill, (extra || ' stroke="rgba(70,52,32,.10)" stroke-width=".8"'));
  }
  function faceX(y1, y2, x, z1, z2, fill, extra) {
    return polygon([P(x, y1, z1), P(x, y2, z1), P(x, y2, z2), P(x, y1, z2)], fill, (extra || ' stroke="rgba(70,52,32,.10)" stroke-width=".8"'));
  }
  function line(p1, p2, color, w, dash) {
    return '<line x1="' + n(p1[0]) + '" y1="' + n(p1[1]) + '" x2="' + n(p2[0]) + '" y2="' + n(p2[1]) +
      '" stroke="' + color + '" stroke-width="' + (w || 1) + '"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + ' stroke-linecap="round"/>';
  }

  /* --- 캐릭터 --- */
  function figure(x, y, c, pose) {
    var p = P(x, y, 0);
    var skin = c.skin || '#e7c3a1', hair = c.hair || '#4c3d31', shirt = c.shirt || '#7ea9cb';
    var pants = c.pants || '#3f4754', shoe = c.shoe || '#2c3038';
    var s = '<g transform="translate(' + n(p[0]) + ',' + n(p[1]) + ')">';
    s += '<ellipse cx="0" cy="1" rx="15" ry="5.6" fill="rgba(58,44,28,.20)"/>';
    if (pose === 'sit') {
      s += '<rect x="-8" y="-15" width="7" height="15" rx="3.2" fill="' + pants + '"/>';
      s += '<rect x="1" y="-15" width="7" height="15" rx="3.2" fill="' + shade(pants, .08) + '"/>';
      s += '<rect x="-8.5" y="-2" width="9" height="4.4" rx="2.1" fill="' + shoe + '"/>';
      s += '<rect x="0.5" y="-2" width="9" height="4.4" rx="2.1" fill="' + shade(shoe, .1) + '"/>';
      s += '<path d="M-10,-39 q0,-13 10,-13 q10,0 10,13 l0,13 q0,8 -10,8 q-10,0 -10,-8 z" fill="' + shirt + '" stroke="rgba(0,0,0,.06)" stroke-width=".7"/>';
      s += '<path d="M-9,-39 q9,-5 18,0" stroke="rgba(0,0,0,.09)" stroke-width="1" fill="none"/>';
      s += '<rect x="-12" y="-37" width="4.6" height="14" rx="2.3" fill="' + shade(shirt, -.1) + '"/>';
      s += '<rect x="7.4" y="-37" width="4.6" height="14" rx="2.3" fill="' + shade(shirt, -.14) + '"/>';
      s += head(c, 0, -52);
    } else {
      s += '<rect x="-7.5" y="-17" width="6.4" height="17" rx="3.1" fill="' + pants + '"/>';
      s += '<rect x="1.1" y="-17" width="6.4" height="17" rx="3.1" fill="' + shade(pants, .08) + '"/>';
      s += '<rect x="-8" y="-2.4" width="8.4" height="4.2" rx="2" fill="' + shoe + '"/>';
      s += '<rect x="0.4" y="-2.4" width="8.4" height="4.2" rx="2" fill="' + shade(shoe, .1) + '"/>';
      s += '<path d="M-9,-41 q0,-13 9,-13 q9,0 9,13 l0,16 q0,8 -9,8 q-9,0 -9,-8 z" fill="' + shirt + '" stroke="rgba(0,0,0,.06)" stroke-width=".7"/>';
      s += '<rect x="-11.4" y="-39" width="4.6" height="15" rx="2.3" fill="' + shade(shirt, -.1) + '"/>';
      s += '<rect x="6.8" y="-39" width="4.6" height="15" rx="2.3" fill="' + shade(shirt, -.14) + '"/>';
      if (c.point) {
        s += '<rect x="-16" y="-34" width="4" height="13" rx="2" fill="' + shade(shirt, -.08) + '" transform="rotate(22 -14 -30)"/>';
      }
      s += head(c, 0, -54);
    }
    if (c.clip) {
      s += '<rect x="-3" y="-34" width="13" height="15" rx="1.6" fill="#f1e7d3" stroke="rgba(0,0,0,.08)" stroke-width=".6" transform="rotate(-7 3 -27)"/>';
      s += '<line x1="-1" y1="-29" x2="8" y2="-30" stroke="#b9a98c" stroke-width="1.1"/>';
      s += '<line x1="-1" y1="-25" x2="8" y2="-26" stroke="#cfc0a5" stroke-width="1.1"/>';
    }
    if (c.cup) {
      s += '<rect x="10" y="-30" width="6" height="6" rx="1.4" fill="#f6f1e6" stroke="rgba(0,0,0,.08)" stroke-width=".5"/>';
    }
    s += '</g>';
    return s;
  }
  function head(c, x, y) {
    var skin = c.skin || '#e7c3a1', hair = c.hair || '#4c3d31';
    var s = '<circle cx="' + x + '" cy="' + y + '" r="11.6" fill="' + skin + '"/>';
    s += '<path d="M' + (x - 11.6) + ',' + (y - 1.6) + ' a11.6,11.6 0 0 1 23.2,0 q-4.4,-8.2 -11.6,-7.6 q-7.2,-.6 -11.6,7.6 z" fill="' + hair + '"/>';
    s += '<circle cx="' + (x + 4.6) + '" cy="' + (y + 3.2) + '" r="1.15" fill="rgba(60,44,30,.55)"/>';
    s += '<circle cx="' + (x - 4.6) + '" cy="' + (y + 3.2) + '" r="1.15" fill="rgba(60,44,30,.55)"/>';
    if (c.glasses) {
      s += '<circle cx="' + (x - 4.6) + '" cy="' + (y + 3) + '" r="3.4" fill="none" stroke="#4a4038" stroke-width=".9"/>';
      s += '<circle cx="' + (x + 4.6) + '" cy="' + (y + 3) + '" r="3.4" fill="none" stroke="#4a4038" stroke-width=".9"/>';
    }
    return s;
  }

  /* --- 소품 --- */
  function plant(x, y, sc) {
    sc = sc || 1;
    var s = '';
    s += box(x, y, 0, 26, 26, 20, '#c8b9a3');
    var p = P(x + 13, y + 13, 20);
    var g = '<g transform="translate(' + n(p[0]) + ',' + n(p[1]) + ') scale(' + sc + ')">';
    g += '<ellipse cx="0" cy="-6" rx="16" ry="9" fill="#7fa068"/>';
    g += '<ellipse cx="-7" cy="-16" rx="11" ry="8" fill="#8aae72"/>';
    g += '<ellipse cx="8" cy="-18" rx="10" ry="8" fill="#6e9459"/>';
    g += '<ellipse cx="0" cy="-27" rx="9" ry="9" fill="#83a86b"/>';
    g += '<ellipse cx="2" cy="-39" rx="6.6" ry="9" fill="#8fb476"/>';
    g += '</g>';
    return s + g;
  }
  function desk(x, y, w, d, h, color) {
    var s = '';
    var legH = h - 5;
    s += box(x + 3, y + 3, 0, 5, 5, legH, shade(color, -.32));
    s += box(x + w - 8, y + 3, 0, 5, 5, legH, shade(color, -.36));
    s += box(x + 3, y + d - 8, 0, 5, 5, legH, shade(color, -.28));
    s += box(x + w - 8, y + d - 8, 0, 5, 5, legH, shade(color, -.3));
    s += box(x, y, h - 5, w, d, 6, color);
    return s;
  }
  function monitor(x, y, z, sz, screen) {
    sz = sz || 1; screen = screen || '#dbe9f2';
    var s = '';
    s += box(x + 12 * sz, y + 8 * sz, z, 7 * sz, 5 * sz, 9 * sz, '#3b3f49');
    s += box(x, y, z + 9 * sz, 31 * sz, 4 * sz, 22 * sz, '#2f333c');
    var p = P(x + 2.2 * sz, y + 4.4 * sz, z + 27.5 * sz);
    s += '<g transform="translate(' + n(p[0]) + ',' + n(p[1]) + ') skewY(-30)">' +
      '<rect x="0" y="0" width="' + (27 * sz) + '" height="' + (17 * sz) + '" rx="1.6" fill="' + screen + '" opacity=".95"/>' +
      '<rect x="2" y="2.6" width="' + (15 * sz) + '" height="1.6" rx=".8" fill="rgba(70,100,130,.5)"/>' +
      '<rect x="2" y="6" width="' + (21 * sz) + '" height="1.5" rx=".75" fill="rgba(70,100,130,.32)"/>' +
      '<rect x="2" y="9.2" width="' + (11 * sz) + '" height="1.5" rx=".75" fill="rgba(70,100,130,.32)"/>' +
      '</g>';
    return s;
  }
  function chair(x, y, color) {
    color = color || '#5e6673';
    var s = '';
    s += box(x, y, 0, 6, 6, 20, shade(color, -.2));
    s += box(x + 20, y, 0, 6, 6, 20, shade(color, -.26));
    s += box(x, y, 20, 26, 26, 6, color);
    s += box(x, y, 26, 26, 5, 22, shade(color, .06));
    return s;
  }
  function partition(x, y, w, h, frame, panel) {
    var s = '';
    s += box(x, y, 0, 5, 5, h, frame);
    s += box(x + w - 5, y, 0, 5, 5, h, frame);
    s += box(x, y + 1, h - 4, w, 4, 5, frame);
    s += polygon([P(x + 3, y + 2, 6), P(x + w - 3, y + 2, 6), P(x + w - 3, y + 2, h - 8), P(x + 3, y + 2, h - 8)], panel, ' opacity=".82"');
    s += polygon([P(x + 3, y + 3, 6), P(x + w - 3, y + 3, 6), P(x + w - 3, y + 3, h - 8), P(x + 3, y + 3, h - 8)], panel, ' opacity=".3"');
    return s;
  }
  function shelf(x, y, w, d, h, color, books) {
    var s = box(x, y, 0, w, d, h, color);
    var yf = y + d + 0.4;
    for (var i = 1; i <= 3; i++) {
      var z = (h / 3.4) * i;
      s += polygon([P(x + 2, yf, z), P(x + w - 2, yf, z), P(x + w - 2, yf, z + 2.6), P(x + 2, yf, z + 2.6)], shade(color, -.42));
      if (books) {
        var pos = x + 5;
        var cols = ['#b9664f', '#7c8f6a', '#c9a86a', '#5f7288', '#a86a5c', '#8d7f99', '#c9b48a'];
        var k = i * 3;
        while (pos < x + w - 10) {
          var bw = 4 + (k % 3) * 2.4;
          var bh = 12 + (k % 4) * 3.2;
          s += polygon([P(pos, yf, z + 2.6), P(pos + bw, yf, z + 2.6), P(pos + bw, yf, z + 2.6 + bh), P(pos, yf, z + 2.6 + bh)], cols[k % cols.length], ' opacity=".92"');
          pos += bw + 2.2; k++;
        }
      }
    }
    return s;
  }
  function rug(x1, y1, x2, y2, color, border) {
    var s = polygon([P(x1, y1, 0.4), P(x2, y1, 0.4), P(x2, y2, 0.4), P(x1, y2, 0.4)], color, ' opacity=".94"');
    s += polygon([P(x1, y1, 0.4), P(x2, y1, 0.4), P(x2, y2, 0.4), P(x1, y2, 0.4)], 'none', ' stroke="' + border + '" stroke-width="2" opacity=".55"');
    s += polygon([P(x1 + 10, y1 + 10, 0.45), P(x2 - 10, y1 + 10, 0.45), P(x2 - 10, y2 - 10, 0.45), P(x1 + 10, y2 - 10, 0.45)], 'none', ' stroke="' + border + '" stroke-width=".9" opacity=".35"');
    return s;
  }
  function lampTable(x, y, color) {
    var p = P(x, y, 0);
    var s = '<ellipse cx="' + n(p[0]) + '" cy="' + n(p[1]) + '" rx="21" ry="9" fill="rgba(58,44,28,.16)"/>';
    s += box(x - 2, y - 2, 0, 4, 4, 22, '#4a4038');
    var top = P(x, y, 22);
    s += '<ellipse cx="' + n(top[0]) + '" cy="' + n(top[1]) + '" rx="22" ry="10.5" fill="' + color + '" stroke="rgba(0,0,0,.10)" stroke-width=".7"/>';
    s += '<ellipse cx="' + n(top[0]) + '" cy="' + (n(top[1]) - 2) + '" rx="20" ry="9" fill="' + shade(color, .18) + '" opacity=".5"/>';
    // 램프
    var lp = P(x, y, 24);
    s += '<g transform="translate(' + n(lp[0]) + ',' + n(lp[1]) + ')">' +
      '<ellipse cx="0" cy="0" rx="22" ry="18" fill="url(#lampGlow)"/>' +
      '<path d="M-6,0 L-9,-14 Q0,-18 9,-14 L6,0 Z" fill="#f2e4c8" stroke="rgba(120,90,50,.25)" stroke-width=".7"/>' +
      '<ellipse cx="0" cy="-14" rx="9" ry="3" fill="#fff3d8"/>' +
      '</g>';
    return s;
  }
  function crateStack(x, y, color) {
    var s = box(x, y, 0, 26, 26, 14, color);
    s += box(x + 4, y + 2, 14, 22, 22, 12, shade(color, .1));
    s += line(P(x + 4, y + 2, 20), P(x + 26, y + 2, 20), 'rgba(90,70,45,.28)', 1);
    return s;
  }
  function rugRound(x, y, r, color) {
    var p = P(x, y, 0.5);
    return '<ellipse cx="' + n(p[0]) + '" cy="' + n(p[1]) + '" rx="' + (r * 1.35) + '" ry="' + (r * 0.62) + '" fill="' + color + '" opacity=".85"/>';
  }
  function sofa(x, y, w, color) {
    var s = '';
    s += box(x, y, 0, w, 46, 15, shade(color, -.15));
    s += box(x, y + 26, 0, w, 20, 34, color);
    s += box(x, y, 15, 12, 46, 14, shade(color, .04));
    s += box(x + w - 12, y, 15, 12, 46, 14, shade(color, .04));
    s += box(x + 14, y + 8, 15, w - 28, 18, 6, shade(color, .16));
    return s;
  }
  function screenWall(x, y, w, h, z, color, frame) {
    var s = box(x, y, z, w, 4, h, frame || '#3a3f47');
    var p = P(x + 2, y + 4.4, z + h - 2.5);
    s += '<g transform="translate(' + n(p[0]) + ',' + n(p[1]) + ') skewY(-30)">' +
      '<rect x="0" y="0" width="' + (w - 4) + '" height="' + (h - 5) + '" fill="' + color + '"/>';
    for (var i = 0; i < 3; i++) {
      s += '<rect x="4" y="' + (5 + i * 7) + '" width="' + (w * 0.45 - i * 6) + '" height="2.4" rx="1.2" fill="rgba(255,255,255,.35)"/>';
    }
    s += '</g>';
    return s;
  }
  function rack(x, y, color, leds) {
    var s = box(x, y, 0, 34, 26, 66, color);
    for (var i = 0; i < 6; i++) {
      var yy = y + 26.4;
      s += polygon([P(x + 4, yy, 10 + i * 9), P(x + 30, yy, 10 + i * 9), P(x + 30, yy, 14 + i * 9), P(x + 4, yy, 14 + i * 9)], shade(color, -.35));
    }
    if (leds) {
      for (var j = 0; j < 8; j++) {
        var lx = x + 8 + (j % 2) * 4, lz = 12 + Math.floor(j / 2) * 9;
        s += polygon([P(lx, y + 26.5, lz), P(lx + 2.4, y + 26.5, lz), P(lx + 2.4, y + 26.5, lz + 2.2), P(lx, y + 26.5, lz + 2.2)], j % 3 === 0 ? '#7ce0a8' : '#f2d27a');
      }
    }
    return s;
  }
  function cameraRig(x, y) {
    var p = P(x, y, 0);
    var s = '<g transform="translate(' + n(p[0]) + ',' + n(p[1]) + ')">';
    s += '<ellipse cx="0" cy="0" rx="16" ry="6" fill="rgba(58,44,28,.16)"/>';
    s += '<line x1="0" y1="0" x2="-13" y2="-8" stroke="#4a4f58" stroke-width="2.4"/>';
    s += '<line x1="0" y1="0" x2="13" y2="-8" stroke="#3f444c" stroke-width="2.4"/>';
    s += '<line x1="0" y1="0" x2="0" y2="-12" stroke="#4a4f58" stroke-width="2.4"/>';
    s += '<rect x="-1.6" y="-52" width="3.2" height="42" fill="#565c66"/>';
    s += '<rect x="-15" y="-66" width="30" height="17" rx="3.5" fill="#3a3f48"/>';
    s += '<circle cx="12" cy="-57.5" r="6.4" fill="#2b3038"/><circle cx="12" cy="-57.5" r="3.4" fill="#8fb6d6"/>';
    s += '<rect x="-13" y="-74" width="10" height="8" rx="2" fill="#e8e4da"/>';
    s += '</g>';
    return s;
  }
  function robotArm(x, y) {
    var p = P(x, y, 0);
    var s = '<g transform="translate(' + n(p[0]) + ',' + n(p[1]) + ')">';
    s += '<ellipse cx="0" cy="0" rx="20" ry="8" fill="rgba(58,44,28,.16)"/>';
    s += '<rect x="-16" y="-12" width="32" height="12" rx="4" fill="#5d6570"/>';
    s += '<rect x="-4" y="-44" width="9" height="34" rx="4.5" fill="#9aa3ae"/>';
    s += '<rect x="0" y="-60" width="34" height="8" rx="4" fill="#b3bcc6" transform="rotate(-18 4 -56)"/>';
    s += '<circle cx="4" cy="-44" r="6" fill="#6f7884"/><circle cx="4" cy="-44" r="2.4" fill="#dfe6ec"/>';
    s += '<rect x="26" y="-66" width="9" height="14" rx="2.5" fill="#c98a5a" transform="rotate(-18 30 -59)"/>';
    s += '</g>';
    return s;
  }
  function papers(x, y) {
    return polygon([P(x, y, 52), P(x + 24, y, 52), P(x + 24, y + 16, 52), P(x, y + 16, 52)], '#f6f1e6', ' stroke="rgba(0,0,0,.07)" stroke-width=".7"') +
      polygon([P(x + 4, y + 3, 52.6), P(x + 24, y + 3, 52.6), P(x + 24, y + 13, 52.6), P(x + 4, y + 13, 52.6)], '#ffffff', ' opacity=".7"');
  }

  /* --- 창문 --- */
  function windowWall(x1, x2, mode, opts) {
    opts = opts || {};
    var z1 = opts.z1 || 40, z2 = opts.z2 || 158;
    var s = '';
    // 벽 오목
    s += faceY(x1 - 6, x2 + 6, 0, z1 - 6, z2 + 6, '#e3d9c8');
    s += faceY(x1, x2, 0.2, z1, z2, 'url(#sky)');
    // 스카이라인
    var night = mode === 'night';
    var bcol = night ? '#16233a' : '#b9c7d2';
    var bcol2 = night ? '#1e2f4c' : '#c8d5de';
    var seed = 7;
    function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    var bx = x1 + 3;
    while (bx < x2 - 12) {
      var bw = 10 + rnd() * 26;
      var bh = 30 + rnd() * 58;
      s += faceY(bx, Math.min(bx + bw, x2), 0.3, z1, z1 + bh, rnd() > .5 ? bcol : bcol2, '');
      if (night) {
        for (var wy = z1 + 6; wy < z1 + bh - 6; wy += 9) {
          for (var wx = bx + 3; wx < bx + bw - 4; wx += 7) {
            if (rnd() > .55) s += faceY(wx, wx + 3.2, 0.32, wy, wy + 3.4, '#f6d98a', ' opacity=".85"');
          }
        }
      }
      bx += bw + 2.5;
    }
    if (night) {
      var mp = P(x2 - 22, 0.5, z2 - 22);
      s += '<circle cx="' + n(mp[0]) + '" cy="' + n(mp[1]) + '" r="7.5" fill="#f7edc9" opacity=".92"/>';
      s += '<circle cx="' + n(mp[0] - 3) + '" cy="' + n(mp[1] - 2) + '" r="6.6" fill="#1b2942" opacity=".9"/>';
      for (var st = 0; st < 9; st++) {
        var sp = P(x1 + (st * 17) % (x2 - x1 - 8), 0.4, z1 + 20 + (st * 31) % (z2 - z1 - 30));
        s += '<circle cx="' + n(sp[0]) + '" cy="' + n(sp[1]) + '" r="' + (st % 3 === 0 ? 1.2 : .8) + '" fill="#e9eef7" opacity=".7"/>';
      }
    } else {
      for (var cl = 0; cl < 3; cl++) {
        var cp = P(x1 + 34 + cl * 52, 0.4, z2 - 26 - cl * 14);
        s += '<g opacity=".8"><ellipse cx="' + n(cp[0]) + '" cy="' + n(cp[1]) + '" rx="16" ry="5.6" fill="#fff"/><ellipse cx="' + n(cp[0] + 10) + '" cy="' + n(cp[1] - 3) + '" rx="11" ry="4.6" fill="#fff"/></g>';
      }
    }
    // 창틀
    var fr = '#8d8577';
    s += faceY(x1, x2, 0.15, z1 - 3, z1, fr);
    s += faceY(x1, x2, 0.15, z2, z2 + 3, fr);
    s += faceY(x1 - 3, x1, 0.15, z1, z2, fr);
    s += faceY(x2, x2 + 3, 0.15, z1, z2, fr);
    s += faceY((x1 + x2) / 2 - 1.6, (x1 + x2) / 2 + 1.6, 0.15, z1, z2, fr);
    s += faceY(x1, x2, 0.15, (z1 + z2) / 2 - 1.3, (z1 + z2) / 2 + 1.3, fr);
    // 반사
    s += polygon([P(x1 + 8, 0.25, z1 + 10), P(x1 + 40, 0.25, z1 + 10), P(x1 + 22, 0.25, z2 - 10), P(x1 + 12, 0.25, z2 - 10)], '#fff', ' opacity=".08"');
    return s;
  }

  function pictureWall(y1, y2, z1, z2, art) {
    var s = '';
    s += faceX(y1 - 4, y2 + 4, 0.3, z1 - 4, z2 + 4, '#c9bda6');
    s += faceX(y1, y2, 0.5, z1, z2, art || '#eae2d1');
    // 추상 아트
    s += faceX(y1 + 6, y2 - 14, 0.6, z1 + 14, z2 - 10, '#4f5f78', ' opacity=".55"');
    s += faceX(y1 + (y2 - y1) * .55, y2 - 4, 0.6, z1 + 6, z1 + 26, '#c9a05e', ' opacity=".7"');
    s += '<circle cx="0" cy="0" r="0" fill="none"/>';
    return s;
  }

  /* --- 공통 셸 --- */
  function shell(pal, mode) {
    var s = '';
    // 바닥
    s += polygon([P(0, 0, 0), P(W, 0, 0), P(W, D, 0), P(0, D, 0)], 'url(#floor)');
    // 바닥 판자선
    for (var gy = 30; gy < D; gy += 26) {
      s += line(P(0, gy, 0.2), P(W, gy, 0.2), 'rgba(96,70,40,.10)', .8);
    }
    for (var gx = 44; gx < W; gx += 68) {
      s += line(P(gx, 0, 0.2), P(gx, D, 0.2), 'rgba(255,255,255,.05)', .8);
    }
    // 벽
    s += polygon([P(0, 0, 0), P(W, 0, 0), P(W, 0, H), P(0, 0, H)], 'url(#wallR)');
    s += polygon([P(0, 0, 0), P(0, D, 0), P(0, D, H), P(0, 0, H)], 'url(#wallL)');
    // 벽 하단 몰딩
    s += polygon([P(0, 0, 0), P(W, 0, 0), P(W, 0, 7), P(0, 0, 7)], shade(pal.wall, -.08));
    s += polygon([P(0, 0, 0), P(0, D, 0), P(0, D, 7), P(0, 0, 7)], shade(pal.wall2, -.1));
    // 벽 모서리
    s += line(P(0, 0, 0), P(0, 0, H), 'rgba(120,100,70,.16)', 1.2);
    return s;
  }

  function lights() {
    return '<ellipse cx="-60" cy="-40" rx="420" ry="300" fill="url(#warmLight)" opacity=".55"/>' +
      '<ellipse cx="300" cy="250" rx="240" ry="180" fill="url(#coolLight)" opacity=".35"/>';
  }

  /* --- 층별 씬 --- */
  function sceneExec(mode) {
    var pal = { wall: '#ece4d5', wall2: '#e4dbc9' };
    var s = shell(pal, mode);
    s += windowWall(232, 392, mode);
    s += pictureWall(52, 118, 66, 132, '#efe7d4');
    s += rug(44, 146, 306, 302, '#d9d6ce', '#c2beb4');

    // 왼쪽 책상 + 의자 + 인물
    s += desk(40, 66, 132, 62, 52, '#c69f70');
    s += monitor(72, 78, 52, 1);
    s += papers(120, 74);
    s += chair(58, 138, '#5b6373');
    s += figure(76, 152, { shirt: '#7fa6c4', hair: '#57453a' }, 'sit');

    // 파티션
    s += partition(196, 152, 138, 96, '#4b5058', '#f2efe9');

    // 오른쪽 책상
    s += desk(272, 118, 138, 64, 54, '#c69f70');
    s += monitor(316, 132, 54, 1.06, '#e2edf4');
    s += papers(386, 128);
    s += chair(300, 196, '#5b6373');
    s += figure(318, 210, { shirt: '#8fa9c9', hair: '#3f342b', glasses: true }, 'sit');

    // 서가
    s += shelf(398, 18, 34, 62, 150, '#a97c4f', true);

    // 화분
    s += plant(178, 22, 1.05);

    // 라운드 테이블 + 램프
    s += lampTable(160, 262, '#a97c4f');
    s += crateStack(206, 276, '#cbb58f');

    // 서 있는 인물
    s += figure(140, 292, { shirt: '#8aa06d', hair: '#5a4635', clip: true, point: true, pants: '#5d5a4c' }, 'stand');

    s += lights();
    return s;
  }

  function sceneMaker(mode) {
    var pal = { wall: '#e8e3d8', wall2: '#ded8ca' };
    var s = shell(pal, mode);
    s += windowWall(268, 424, mode);
    s += pictureWall(56, 120, 70, 130, '#e9e5da');
    s += rug(30, 140, 340, 312, '#cfd2c8', '#b6bbb0');

    // 작업대
    s += desk(36, 62, 168, 78, 56, '#b8946a');
    s += monitor(60, 74, 56, .95, '#e6edf2');
    s += papers(140, 70);
    s += crateStack(40, 158, '#c2a67e');
    s += crateStack(72, 162, '#b79a72');
    s += figure(112, 158, { shirt: '#6f8fa8', hair: '#4a3d32' }, 'stand');

    // 3D 프린터 느낌의 장비
    s += box(228, 60, 0, 60, 52, 66, '#a9adb4');
    s += box(236, 68, 66, 44, 36, 10, '#7f858d');
    s += polygon([P(240, 70, 70), P(276, 70, 70), P(276, 100, 70), P(240, 100, 70)], '#9fd4c4', ' opacity=".8"');
    s += box(242, 72, 76, 10, 10, 14, '#c9b58f');

    // 공구 선반
    s += shelf(392, 16, 40, 64, 142, '#8f7454', false);
    s += box(398, 26, 60, 24, 20, 10, '#8b929b');
    s += box(400, 30, 92, 20, 18, 8, '#b06b52');

    s += plant(352, 96, .9);

    // 공유 테이블
    s += desk(196, 208, 150, 64, 48, '#b8946a');
    s += chair(214, 274, '#566070');
    s += figure(232, 290, { shirt: '#9a8f6e', hair: '#3e342b' }, 'sit');
    s += figure(300, 286, { shirt: '#7d93ab', hair: '#4c3d31', clip: true }, 'stand');

    s += lights();
    return s;
  }

  function scenePublish(mode) {
    var pal = { wall: '#ece5d7', wall2: '#e3dbca' };
    var s = shell(pal, mode);
    s += windowWall(210, 380, mode);
    s += pictureWall(50, 116, 68, 128, '#e7e0d1');
    s += rug(28, 150, 320, 310, '#d6cfc1', '#bdb5a4');

    // 책장 벽면
    s += shelf(18, 20, 34, 210, 148, '#a07c52', true);
    // 책상
    s += desk(76, 84, 150, 70, 52, '#c19a6d');
    s += monitor(104, 96, 52, .96, '#e4ecf2');
    s += papers(178, 92);
    s += chair(104, 168, '#5b6373');
    s += figure(124, 182, { shirt: '#8697a8', hair: '#4a3b2f', glasses: true }, 'sit');

    // 책 더미
    s += box(252, 210, 0, 34, 26, 10, '#b6895c');
    s += box(256, 214, 10, 30, 22, 9, '#c9a06c');
    s += box(258, 216, 19, 26, 20, 8, '#9c7649');
    s += plant(292, 236, .85);

    // 독서용 소파
    s += sofa(196, 268, 116, '#c9bda4');
    s += figure(232, 286, { shirt: '#8f9d86', hair: '#4c3d31' }, 'sit');
    s += figure(126, 288, { shirt: '#a5906f', hair: '#3f342b', clip: true }, 'stand');

    // 큰 스크린
    s += screenWall(376, 90, 58, 72, 0, '#3f4a58', '#4b4438');
    s += lights();
    return s;
  }

  function sceneContent(mode) {
    var pal = { wall: '#e9e5de', wall2: '#dfdad0' };
    var s = shell(pal, mode);
    s += windowWall(258, 420, mode);
    s += pictureWall(54, 124, 66, 130, '#e6e1d6');
    s += rugRound(180, 232, 92, '#d2d1cb');

    // 촬영 세트
    s += cameraRig(150, 168);
    s += box(196, 150, 0, 44, 44, 34, '#b7a888');
    s += box(202, 156, 34, 32, 32, 18, '#cbbd9d');
    s += lampTable(96, 200, '#a9865f');

    // 모니터 편집 데스크
    s += desk(34, 62, 150, 66, 54, '#bfa079');
    s += monitor(58, 74, 54, 1.12, '#dfeaf4');
    s += chair(56, 140, '#59616f');
    s += figure(76, 154, { shirt: '#8a7f9e', hair: '#463930' }, 'sit');
    s += box(188, 78, 0, 34, 46, 88, '#8d9299');
    s += polygon([P(192, 82, 4), P(192, 120, 4), P(192, 120, 84), P(192, 82, 84)], '#3c434c');

    s += plant(242, 96, 1);
    s += figure(276, 214, { shirt: '#7fa6c4', hair: '#4a3b2f', clip: true, point: true }, 'stand');
    s += screenWall(370, 200, 62, 62, 0, '#40505e', '#4b4438');

    s += lights();
    return s;
  }

  function sceneRnd(mode) {
    var pal = { wall: '#e5e7e4', wall2: '#dbddd9' };
    var s = shell(pal, mode);
    s += windowWall(240, 412, mode);
    s += pictureWall(52, 118, 66, 128, '#e3e6e4');
    s += rug(26, 146, 336, 312, '#ccd0cb', '#b2b7b2');

    // 연구 데스크
    s += desk(34, 60, 158, 66, 54, '#b9b4a8');
    s += monitor(56, 72, 54, 1.05, '#dceaf0');
    s += monitor(96, 72, 54, 1.05, '#e8eef2');
    s += chair(60, 138, '#5a616c');
    s += figure(80, 152, { shirt: '#86919e', hair: '#4a3b2f' }, 'sit');

    // 로봇 팔
    s += robotArm(280, 122);
    s += box(330, 100, 0, 40, 34, 22, '#8f959e');
    s += box(338, 108, 22, 24, 18, 8, '#b9bfc7');

    // 장비 선반
    s += shelf(398, 20, 34, 60, 140, '#8b8d8a', false);
    s += rack(360, 196, '#7d838c', true);

    // 화이트보드
    s += screenWall(96, 300, 84, 58, 0, '#f7f7f2', '#5c5f64');
    s += figure(212, 268, { shirt: '#7c8f82', hair: '#3f342b', point: true, clip: true }, 'stand');
    s += plant(236, 62, .9);

    s += lights();
    return s;
  }

  function scenePersonal(mode) {
    var pal = { wall: '#f0e7da', wall2: '#e7ddcd' };
    var s = shell(pal, mode);
    s += windowWall(250, 408, mode);
    s += pictureWall(58, 128, 70, 138, '#efe8d9');
    s += rug(30, 150, 330, 314, '#e2d8c8', '#cdc0ab');

    // 소파 + 커피 테이블
    s += sofa(34, 74, 134, '#b9c3b0');
    s += lampTable(104, 206, '#a9865f');
    s += plant(196, 70, 1.1);
    s += crateStack(212, 100, '#c3ab82');

    // 책상
    s += desk(268, 62, 128, 60, 52, '#c19a6d');
    s += monitor(296, 74, 52, .9, '#e4ecf2');
    s += chair(292, 132, '#5b6373');
    s += figure(310, 146, { shirt: '#98a98f', hair: '#4a3b2f' }, 'sit');

    // 침대 느낌의 라운지
    s += box(58, 232, 0, 118, 62, 20, '#cfc4b0');
    s += box(58, 232, 20, 118, 20, 22, '#dbd1bd');
    s += figure(112, 274, { shirt: '#a89a86', hair: '#3f342b' }, 'sit');
    s += figure(216, 268, { shirt: '#8fa06f', hair: '#4c3d31', cup: true }, 'stand');

    s += lights();
    return s;
  }

  function sceneAuto(mode) {
    var pal = { wall: '#e2e5e6', wall2: '#d8dcdd' };
    var s = shell(pal, mode);
    s += windowWall(260, 420, mode);
    s += pictureWall(54, 120, 66, 128, '#e0e4e5');
    s += rug(24, 148, 344, 314, '#c5cacb', '#aeb3b4');

    // 서버 랙 벽
    s += rack(18, 26, '#5f666f', true);
    s += rack(58, 26, '#666d76', true);
    s += rack(18, 70, '#5a616a', true);

    // 관제 데스크
    s += desk(120, 92, 190, 70, 54, '#9aa0a6');
    s += monitor(140, 104, 54, 1.05, '#cfe6ee');
    s += monitor(184, 104, 54, 1.05, '#dbeaf1');
    s += monitor(228, 104, 54, 1.05, '#e3edf2');
    s += chair(154, 172, '#525a66');
    s += figure(174, 186, { shirt: '#7f93a6', hair: '#4a3b2f', glasses: true }, 'sit');

    // 대형 현황 스크린
    s += screenWall(304, 62, 96, 66, 0, '#2f4652', '#4b4640');

    // 로봇 / 장비
    s += robotArm(338, 168);
    s += rack(398, 132, '#767d86', true);
    s += plant(300, 262, .9);
    s += figure(248, 268, { shirt: '#8b9baa', hair: '#3f342b', clip: true }, 'stand');

    s += lights();
    return s;
  }

  var SCENES = {
    7: sceneExec, 6: sceneMaker, 5: scenePublish, 4: sceneContent,
    3: sceneRnd, 2: scenePersonal, 1: sceneAuto
  };

  var DEFS = [
    '<linearGradient id="wallR" x1="0" y1="0" x2="0" y2="1">',
    '<stop offset="0" stop-color="#f7f0e2"/><stop offset=".55" stop-color="#efe6d5"/><stop offset="1" stop-color="#e6dbc7"/>',
    '</linearGradient>',
    '<linearGradient id="wallL" x1="0" y1="0" x2="0" y2="1">',
    '<stop offset="0" stop-color="#eee5d4"/><stop offset="1" stop-color="#ddd1bb"/>',
    '</linearGradient>',
    '<linearGradient id="floor" x1=".2" y1="0" x2=".8" y2="1">',
    '<stop offset="0" stop-color="#cdb08a"/><stop offset=".5" stop-color="#bfa074"/><stop offset="1" stop-color="#b08d60"/>',
    '</linearGradient>',
    '<linearGradient id="sky" x1="0" y1="1" x2="0" y2="0">',
    '<stop offset="0" stop-color="#20304f"/><stop offset=".6" stop-color="#152442"/><stop offset="1" stop-color="#0d1730"/>',
    '</linearGradient>',
    '<radialGradient id="warmLight" cx=".5" cy=".5" r=".5">',
    '<stop offset="0" stop-color="#ffd9a0" stop-opacity=".55"/><stop offset="1" stop-color="#ffd9a0" stop-opacity="0"/>',
    '</radialGradient>',
    '<radialGradient id="coolLight" cx=".5" cy=".5" r=".5">',
    '<stop offset="0" stop-color="#bfd6ef" stop-opacity=".5"/><stop offset="1" stop-color="#bfd6ef" stop-opacity="0"/>',
    '</radialGradient>',
    '<radialGradient id="lampGlow" cx=".5" cy=".5" r=".5">',
    '<stop offset="0" stop-color="#ffe9b8" stop-opacity=".85"/><stop offset=".55" stop-color="#ffd99a" stop-opacity=".3"/><stop offset="1" stop-color="#ffd99a" stop-opacity="0"/>',
    '</radialGradient>',
    '<linearGradient id="stageBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8f3e8"/><stop offset=".62" stop-color="#efe7d7"/><stop offset="1" stop-color="#e8dfcd"/></linearGradient>',
    '<radialGradient id="vignette" cx=".5" cy=".45" r=".72">',
    '<stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#4a3a26" stop-opacity=".16"/>',
    '</radialGradient>'
  ].join('');

  function render(floorId, mode) {
    var fn = SCENES[floorId] || sceneExec;
    var inner = fn(mode);
    var sky = mode === 'day'
      ? '<linearGradient id="sky" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#cfe3ee"/><stop offset=".65" stop-color="#dfeef4"/><stop offset="1" stop-color="#eef7fa"/></linearGradient>'
      : '<linearGradient id="sky" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#243a5e"/><stop offset=".6" stop-color="#16264a"/><stop offset="1" stop-color="#0d1730"/>';
    var defs = '<defs>' + sky + DEFS.replace(/<linearGradient id="sky"[\s\S]*?<\/linearGradient>/, '') + '</defs>';
    return '<svg viewBox="0 0 800 640" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="AI 오피스 3D 뷰">' +
      defs +
      '<rect x="0" y="0" width="800" height="640" fill="url(#stageBg)"/>' +
      '<g transform="translate(347,205) scale(1.12)">' + inner + '</g>' +
      '<rect x="0" y="0" width="800" height="640" fill="url(#vignette)" pointer-events="none"/>' +
      '</svg>';
  }

  window.AOScene = { render: render };
})();
