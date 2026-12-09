// 서버 주소 · 로그인 토큰 (app.js · admin.js 가 함께 씀)
// GitHub Pages(github.io)에서 열면 Render 서버로, 그 밖(컴퓨터 · 터널)에서는 같은 주소로 요청
(() => {
  const RENDER_API = 'https://angel-invitation-occupations-measure.trycloudflare.com';
  const API = location.hostname.endsWith('github.io') ? RENDER_API : '';
  const KEY = 'paylo_token';
  const getToken = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
  const setToken = t => { try { t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY); } catch {} };

  // fetch('/api' + url) 대신 쓰는 공통 요청: 토큰을 붙이고, 로그인 응답의 토큰은 저장, 로그아웃이면 지움
  async function request(method, url, body, extraHeaders = {}) {
    const headers = { 'Content-Type': 'application/json', ...extraHeaders };
    const t = getToken();
    if (t) headers.Authorization = 'Bearer ' + t;
    const res = await fetch(API + '/api' + url, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data && data.token) setToken(data.token);
    if (url.endsWith('/logout')) setToken('');
    return { res, data };
  }
  const streamUrl = () => { const t = getToken(); return API + '/api/stream' + (t ? '?token=' + encodeURIComponent(t) : ''); };

  window.PayloConfig = { API, request, streamUrl, getToken, setToken };
})();
