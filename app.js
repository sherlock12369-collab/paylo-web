// Paylo 공통 뼈대: 도우미 함수 · 라우터 · 실시간 연결 · 레이아웃
// 각 화면은 pages-*.js 에서 Paylo.page('이름', { title, tab, render(el, params), onTick(data), onNews(news), onMe() }) 로 등록
(() => {
  // ---------- 도우미 ----------
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const P = n => (n < 0 ? '-' : '') + Math.abs(Math.round(n || 0)).toLocaleString('ko-KR') + 'P';
  const signP = n => (n > 0 ? '+' : '') + P(n);
  const pct = x => (x > 0 ? '+' : '') + (x || 0).toFixed(2) + '%';
  const cls = x => x > 0 ? 'up' : x < 0 ? 'down' : 'flat';
  const arrow = x => x > 0 ? '▲' : x < 0 ? '▼' : '';
  const dt = t => new Date(t).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const day = t => new Date(t).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' });
  const ago = t => { const s = (Date.now() - t) / 1000; if (s < 60) return '방금'; if (s < 3600) return Math.floor(s / 60) + '분 전'; if (s < 86400) return Math.floor(s / 3600) + '시간 전'; return dt(t); };
  const debounce = (fn, ms = 250) => { let h; return (...a) => { clearTimeout(h); h = setTimeout(() => fn(...a), ms); }; };

  const state = { me: null, market: null, viewAs: sessionStorage.getItem('viewAs') };

  // ---------- API ----------
  async function api(method, url, body) {
    const { res, data } = await PayloConfig.request(method, url, body, state.viewAs ? { 'x-view-as': state.viewAs } : {});
    if (!res.ok) { const e = new Error(data.error || '오류가 났어요'); e.status = res.status; throw e; }
    return data;
  }
  const get = url => api('GET', url);
  const post = (url, body) => api('POST', url, body || {});

  // ---------- 토스트 · 모달 ----------
  function toast(msg, type = '') {
    const el = document.createElement('div');
    el.className = 'toast ' + type; el.textContent = msg;
    el.onclick = () => el.remove();
    $('#toasts').appendChild(el);
    setTimeout(() => el.remove(), type === 'err' ? 4000 : 2600);
  }
  // modal(html) → { el, close }. el 안의 [data-close] 를 누르면 닫힘
  function modal(html, { onClose } = {}) {
    const bd = document.createElement('div');
    bd.className = 'backdrop';
    bd.innerHTML = `<div class="sheet">${html}</div>`;
    const close = () => { bd.remove(); onClose && onClose(); };
    bd.addEventListener('click', e => { if (e.target === bd || e.target.closest('[data-close]')) close(); });
    document.body.appendChild(bd);
    return { el: bd.querySelector('.sheet'), close };
  }
  function confirmBox(title, text, okLabel = '확인') {
    return new Promise(res => {
      const m = modal(`<h3>${esc(title)}</h3><p class="muted" style="line-height:1.6">${text}</p>
        <div class="btns" style="margin-top:16px"><button class="btn gray" data-close>취소</button><button class="btn" id="cf-ok">${esc(okLabel)}</button></div>`, { onClose: () => res(false) });
      $('#cf-ok', m.el).onclick = () => { res(true); m.el.parentElement.remove(); };
    });
  }

  // askPin(제목, async pin => 결과) : PIN 패드를 띄우고 action 성공 시 결과 반환, 취소 시 null
  // PIN이 틀리면(401) 패드에서 다시 입력받음
  function askPin(title, action, sub = '') {
    if (state.viewAs) { toast('관리자 보기 모드에서는 할 수 없어요 (읽기 전용)', 'err'); return Promise.resolve(null); }
    return new Promise(resolve => {
      let pin = '', busy = false, done = false;
      const m = modal(`<h3 class="center">${esc(title)}</h3>${sub ? `<p class="center muted small" style="margin-top:-6px">${sub}</p>` : ''}
        <p class="center muted small">PIN 4자리를 입력하세요</p>
        <div class="pin-dots">${'<i></i>'.repeat(4)}</div><div class="pin-err"></div>
        <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-n="${n}">${n}</button>`).join('')}
          <button class="fn" data-close>취소</button><button data-n="0">0</button><button class="fn" data-back>⌫</button></div>`,
      { onClose: () => { document.removeEventListener('keydown', onKey); if (!done) resolve(null); } });
      const dots = $$('.pin-dots i', m.el), err = $('.pin-err', m.el);
      const paint = () => dots.forEach((d, i) => d.classList.toggle('on', i < pin.length));
      async function press(n) {
        if (busy) return;
        if (n === 'back') pin = pin.slice(0, -1); else if (pin.length < 4) pin += n;
        paint();
        if (pin.length === 4) {
          busy = true;
          try { const r = await action(pin); done = true; resolve(r); m.close(); }
          catch (e) {
            if (e.status === 401) { err.textContent = e.message; $('.pin-dots', m.el).classList.add('shake'); setTimeout(() => $('.pin-dots', m.el)?.classList.remove('shake'), 400); pin = ''; paint(); }
            else { toast(e.message, 'err'); done = true; resolve(null); m.close(); }
          } finally { busy = false; }
        }
      }
      m.el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.n !== undefined) press(b.dataset.n); if (b.hasAttribute('data-back')) press('back'); });
      const onKey = e => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('back'); else if (e.key === 'Escape') m.close(); };
      document.addEventListener('keydown', onKey);
    });
  }

  // ---------- 그래프 ----------
  // drawLine(canvas, [[t, v], ...], { base, axis, color })  base: 기준선(시가), axis: 최고/최저 표시
  function drawLine(canvas, pts, opt = {}) {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    canvas.width = w * dpr; canvas.height = h * dpr;
    const c = canvas.getContext('2d'); c.scale(dpr, dpr); c.clearRect(0, 0, w, h);
    if (!pts || pts.length < 2) { c.fillStyle = '#9aa2b1'; c.font = '12px sans-serif'; c.textAlign = 'center'; c.fillText('기록이 쌓이는 중이에요', w / 2, h / 2); return; }
    const vs = pts.map(p => p[1]); if (opt.base != null) vs.push(opt.base);
    let lo = Math.min(...vs), hi = Math.max(...vs); if (hi - lo < 1e-9) { hi += 1; lo -= 1; }
    const padT = opt.axis ? 16 : 3, padB = opt.axis ? 16 : 3;
    const t0 = pts[0][0], t1 = pts[pts.length - 1][0] || t0 + 1;
    const X = t => (t - t0) / ((t1 - t0) || 1) * (w - 2) + 1;
    const Y = v => padT + (1 - (v - lo) / (hi - lo)) * (h - padT - padB);
    const ref = opt.base != null ? opt.base : pts[0][1];
    const color = opt.color || (pts[pts.length - 1][1] >= ref ? '#e5383b' : '#2f6bff');
    if (opt.base != null) { c.strokeStyle = '#c9ced8'; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(0, Y(opt.base)); c.lineTo(w, Y(opt.base)); c.stroke(); c.setLineDash([]); }
    c.beginPath(); pts.forEach(([t, v], i) => i ? c.lineTo(X(t), Y(v)) : c.moveTo(X(t), Y(v)));
    c.strokeStyle = color; c.lineWidth = 2; c.lineJoin = 'round'; c.stroke();
    const g = c.createLinearGradient(0, padT, 0, h); g.addColorStop(0, color + '33'); g.addColorStop(1, color + '00');
    c.lineTo(X(t1), h); c.lineTo(X(t0), h); c.closePath(); c.fillStyle = g; c.fill();
    if (opt.axis) {
      c.fillStyle = '#6b7486'; c.font = '11px sans-serif'; c.textAlign = 'right';
      c.fillText(Math.round(hi).toLocaleString(), w - 2, 11); c.fillText(Math.round(lo).toLocaleString(), w - 2, h - 3);
    }
  }

  // ---------- 페이지 등록 · 라우터 ----------
  const pages = {};
  const page = (name, def) => { pages[name] = def; };
  let current = null; // { name, def, params }

  const go = path => { if (location.hash === '#' + path) render(); else location.hash = path; };
  const TABS = [['home', '🏠', '홈'], ['send', '💸', '송금'], ['bank', '🏦', '저축'], ['invest', '📈', '투자'], ['more', '☰', '더보기']];

  function tickerHtml() {
    const m = state.market; if (!m) return '';
    const io = m.indexOpen || {};
    const one = (code, label) => {
      const v = m.indices[code], o = io[code] || 1000, ch = (v - o) / o * 100;
      return `<span><b>${label}</b><span class="num ${cls(ch)}">${v.toFixed(2)} ${arrow(ch)}${Math.abs(ch).toFixed(2)}%</span></span>`;
    };
    return one('PAYPI', '페이피') + one('PAYDAQ', '페이닥') + `<span class="time num">${new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}</span>`;
  }
  const refreshTicker = () => { const t = $('#ticker'); if (t) t.innerHTML = tickerHtml(); };

  async function render() {
    const [name, ...rest] = (location.hash.slice(2) || 'home').split('/');
    const params = rest.map(decodeURIComponent);
    const def = pages[name] || pages.home;
    const isPublic = def.public;
    if (!state.me || (!isPublic && !state.me.user)) await loadMe(); // 다른 탭에서 로그인했을 수도 있으니 한 번 더 확인
    if (!isPublic && !state.me.user) return go('/login');
    if (isPublic && state.me.user && (name === 'login' || name === 'signup')) return go('/home');
    current = { name, def, params };
    const app = $('#app');
    if (def.bare) { app.innerHTML = '<div id="page"></div>'; }
    else {
      const badge = state.me.pendingRequests ? `<span class="badge">${state.me.pendingRequests}</span>` : '';
      app.innerHTML = `${state.viewAs ? `<div class="viewas"><span>👀 관리자 보기 모드 · <b>${esc(state.me.user.name)}</b> (읽기 전용)</span><button id="exit-view">나가기</button></div>` : ''}
        <div class="ticker" id="ticker">${tickerHtml()}</div>
        <div id="page" class="page"></div>
        <nav class="tabbar">${TABS.map(([k, ic, label]) => `<a href="#/${k}" class="${(def.tab || name) === k ? 'on' : ''}"><span class="ic">${ic}</span>${label}${k === 'more' ? badge : ''}</a>`).join('')}</nav>`;
      const ex = $('#exit-view'); if (ex) ex.onclick = () => { sessionStorage.removeItem('viewAs'); window.close(); location.href = 'admin.html'; };
    }
    window.scrollTo(0, 0);
    document.title = (def.title ? def.title + ' · ' : '') + 'Paylo';
    try { await def.render($('#page'), params); }
    catch (e) {
      if (e.status === 401) { state.me = null; return go('/login'); }
      $('#page').innerHTML = `<div class="empty">⚠️ ${esc(e.message)}</div>`;
    }
  }
  async function loadMe() {
    try { state.me = await get('/me'); } catch { state.me = { user: null }; }
    if (state.viewAs && !state.me.user) { sessionStorage.removeItem('viewAs'); state.viewAs = null; state.me = await get('/me'); }
    if (state.me.admin && !state.me.user && !state.viewAs) location.href = 'admin.html';
    return state.me;
  }
  async function loadMarket() { state.market = await get('/market'); return state.market; }
  // 회사 + 지수펀드(id -1 페이피, -2 페이닥)
  const allCos = m => [...(m?.companies || []), ...(m?.funds || [])];
  const company = id => state.market && allCos(state.market).find(c => c.id === Number(id));
  const sectorLabel = key => { if (key === 'index') return '📈 지수펀드'; const s = state.market?.sectors?.[key]; return s ? s.emoji + ' ' + s.name : key; };

  // ---------- 실시간 ----------
  // 실시간 연결(EventSource)을 먼저 쓰고, 인터넷 주소(터널)처럼 막히는 환경이면 15초마다 직접 확인(폴링)으로 바꿈
  let lastMsg = 0, polling = false;
  function connect() {
    const es = new EventSource(PayloConfig.streamUrl());
    es.onmessage = e => { lastMsg = Date.now(); handle(JSON.parse(e.data)); };
    setTimeout(() => { if (!lastMsg) { es.close(); startPolling(); } }, 8000);
  }
  function startPolling() {
    if (polling) return; polling = true;
    let lastNews = null, lastMe = JSON.stringify([state.me?.totals, state.me?.pendingRequests]);
    const poll = async () => {
      try {
        const m = await get('/market');
        const list = allCos(m);
        if (state.market && list.some(c => company(c.id)?.price !== c.price)) {
          handle({ type: 'tick', t: Date.now(), prices: Object.fromEntries(list.map(c => [c.id, c.price])),
            dayOpen: Object.fromEntries(list.map(c => [c.id, c.day_open])), prev: Object.fromEntries(list.map(c => [c.id, c.prev])), indices: m.indices, indexOpen: m.indexOpen });
        }
        const news = await get('/news?limit=5');
        if (lastNews !== null) for (const n of news.filter(n => n.id > lastNews).reverse()) handle({ type: 'news', news: n });
        if (news.length) lastNews = Math.max(lastNews || 0, news[0].id);
        if (state.me?.user) {
          const me = await get('/me');
          const sig = JSON.stringify([me.totals, me.pendingRequests]);
          if (sig !== lastMe) { lastMe = sig; handle({ type: 'me' }); }
        }
      } catch {}
    };
    poll(); setInterval(poll, 15000);
  }
  async function handle(d) {
    {
      if (d.type === 'tick' && state.market) {
        const old = {};
        for (const c of allCos(state.market)) { old[c.id] = c.price; if (d.prices[c.id] != null) { c.price = d.prices[c.id]; c.prev = d.prev?.[c.id] ?? old[c.id]; } if (d.dayOpen && d.dayOpen[c.id] != null) c.day_open = d.dayOpen[c.id]; }
        state.market.indices = d.indices; if (d.indexOpen) state.market.indexOpen = d.indexOpen;
        d.old = old;
        refreshTicker();
        current?.def.onTick?.(d);
      } else if (d.type === 'news') {
        toast('📰 ' + d.news.title);
        current?.def.onNews?.(d.news);
      } else if (d.type === 'me') {
        await loadMe();
        current?.def.onMe ? current.def.onMe() : null;
        const b = $('.tabbar a[href="#/more"]');
        if (b) { const old = $('.badge', b); old && old.remove(); if (state.me.pendingRequests) b.insertAdjacentHTML('beforeend', `<span class="badge">${state.me.pendingRequests}</span>`); }
      }
    }
  }
  // ---------- 관리자 실시간 화면: 지금 보고 있는 화면을 2초마다 서버로 (바뀌었을 때만) ----------
  function snapshot() {
    const app = $('#app'); if (!app) return '';
    const clone = app.cloneNode(true);
    // 그래프(canvas)는 그림으로 바꿔서 보냄
    const sc = $$('canvas', app), dc = $$('canvas', clone);
    sc.forEach((c, i) => { try { const img = document.createElement('img'); img.src = c.toDataURL('image/png'); img.className = c.className; img.style.cssText = `width:${c.clientWidth}px;height:${c.clientHeight}px;display:block`; dc[i].replaceWith(img); } catch {} });
    // 입력 중인 값도 보이게 (비밀번호 칸은 제외)
    const si = $$('input, textarea, select', app), di = $$('input, textarea, select', clone);
    si.forEach((x, i) => { if (!di[i] || x.type === 'password') return; if (x.type === 'checkbox' || x.type === 'radio') { if (x.checked) di[i].setAttribute('checked', ''); } else di[i].setAttribute('value', x.value); });
    return clone.outerHTML + $$('.backdrop').map(b => b.outerHTML).join('') + ($('#toasts')?.outerHTML || '');
  }
  let lastSnap = '', lastSent = 0;
  setInterval(async () => {
    if (!state.me?.user || state.viewAs || document.hidden) return;
    const html = snapshot(), now = Date.now();
    if (html === lastSnap && now - lastSent < 10000) return;
    lastSnap = html; lastSent = now;
    try { await post('/presence', { route: location.hash || '#/home', html, scroll: Math.round(window.scrollY), w: window.innerWidth }); } catch {}
  }, 2000);

  // 자동 업데이트: 서버의 화면 코드가 바뀌면 (창이 열려 있지 않을 때) 새로고침
  let myVersion = null;
  setInterval(async () => {
    try {
      const { v } = await get('/version');
      if (myVersion === null) myVersion = v;
      else if (v !== myVersion && !document.querySelector('.backdrop')) location.reload();
    } catch {}
  }, 20000);
  get('/version').then(r => { myVersion = r.v; }).catch(() => {});

  // 개발용: 파일이 바뀌면 자동 새로고침
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    let boot = null;
    const dev = new EventSource('/dev/reload');
    dev.onmessage = e => { if (e.data === 'reload' || (boot && e.data !== boot)) location.reload(); else boot = e.data; };
  }

  window.Paylo = { $, $$, esc, P, signP, pct, cls, arrow, dt, day, ago, debounce, state, api, get, post, toast, modal, confirmBox, askPin, drawLine,
    page, go, render, loadMe, loadMarket, company, sectorLabel, refreshTicker };

  window.addEventListener('DOMContentLoaded', async () => {
    const q = new URLSearchParams(location.search);
    if (q.get('viewAs')) { sessionStorage.setItem('viewAs', q.get('viewAs')); state.viewAs = q.get('viewAs'); history.replaceState(null, '', location.pathname + location.hash); }
    try { await loadMarket(); } catch {}
    connect();
    window.addEventListener('hashchange', render);
    render();
  });
})();
