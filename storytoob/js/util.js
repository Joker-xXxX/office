/* 공용 유틸 */
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const nf = new Intl.NumberFormat('ko-KR');
export const fmt = (n) => nf.format(n | 0);
export const pct = (part, whole) => (whole ? ((part / whole) * 100) : 0);

export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => (
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;'
  ));
}

export function debounce(fn, ms = 90) {
  let t = 0;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

/** 텍스트 복사 — localhost/http 등 클립보드 API가 막힌 환경까지 처리 */
export async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fall through */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:-1000px;left:-1000px;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, ta.value.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function toast(message, ms = 2400) {
  const wrap = document.getElementById('toasts');
  if (!wrap) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), ms + 400);
}

const NAVER_SEARCH = 'https://map.naver.com/p/search/';
const KAKAO_SEARCH = 'https://map.kakao.com/link/search/';

/** 매장명+주소로 네이버지도 검색(장소) 링크 */
export function naverUrl(name, address, lat, lng) {
  const q = [name, address].filter(Boolean).join(' ');
  const base = NAVER_SEARCH + encodeURIComponent(q);
  if (lat && lng) return `${base}?c=${lng.toFixed(7)},${lat.toFixed(7)},17,0,0,0,dh`;
  return base;
}

/** 카카오맵 길찾기(도착지) 링크 — 좌표가 없으면 검색 링크로 대체 */
export function kakaoUrl(name, address, lat, lng) {
  if (lat && lng) {
    return `https://map.kakao.com/link/to/${encodeURIComponent(name || '매장')},${lat.toFixed(7)},${lng.toFixed(7)}`;
  }
  return KAKAO_SEARCH + encodeURIComponent([name, address].filter(Boolean).join(' '));
}

const GOOGLE_SEARCH = 'https://www.google.com/maps/search/?api=1&query=';

/** 구글맵 검색(장소) 링크 */
export function googleUrl(name, address, lat, lng) {
  const q = [name, address].filter(Boolean).join(' ');
  const base = GOOGLE_SEARCH + encodeURIComponent(q);
  return lat && lng ? `${base}&center=${lat.toFixed(7)},${lng.toFixed(7)}&zoom=18` : base;
}

/** 네이버 로드뷰(거리뷰) — 좌표가 있으면 해당 지점, 없으면 검색으로 대체 */
export function roadviewUrl(name, address, lat, lng) {
  if (lat && lng) {
    return `https://map.naver.com/p?c=${lng.toFixed(7)},${lat.toFixed(7)},17,0,0,0,dh&menu=roadview`;
  }
  const q = [name, address].filter(Boolean).join(' ');
  return `https://map.naver.com/p/search/${encodeURIComponent(q)}?menu=roadview`;
}

export function openExternal(url) {
  const w = window.open(url, '_blank', 'noopener');
  if (!w) toast('팝업이 차단되었습니다. 브라우저 설정을 확인해 주세요.');
}

export function stamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return {
    date: `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`,
    time: `${p(d.getHours())}${p(d.getMinutes())}`,
    iso: d.toISOString(),
    label: `${d.getMonth() + 1}월 ${d.getDate()}일 ${p(d.getHours())}:${p(d.getMinutes())}`,
  };
}

/** 파일 저장(다운로드) */
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 20000);
}
