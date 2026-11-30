// Paylo 관리자 화면 (사용자 앱과 별개로 동작)
(() => {
  // ---------- 도우미 ----------
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const P = n => (n < 0 ? '-' : '') + Math.abs(Math.round(n || 0)).toLocaleString('ko-KR') + 'P';
  const signP = n => (n > 0 ? '+' : '') + P(n);
  const cls = x => x > 0 ? 'up' : x < 0 ? 'down' : 'flat';
  const dt = t => t ? new Date(t).toLocaleString('ko-KR', { year: '2-digit', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '-';
  const day = t => new Date(t).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' });
  const pad2 = n => String(n).padStart(2, '0');
  const localInput = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  const left = ms => {
    if (ms <= 0) return '곧 끝나요';
    const m = Math.floor(ms / 60000), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), mm = m % 60;
    return (d ? d + '일 ' : '') + (d || h ? h + '시간 ' : '') + (d ? '' : mm + '분 ') + '남음';
  };
  const amountOf = v => Number(String(v).replace(/[^\d]/g, ''));

  const KIND = {
    init: '시작', issue: '발행', grant: '지급', collect: '회수', interest: '이자 지급', tax_interest: '이자세', tax_trade: '거래세',
    attendance: '출석 보상', loan_out: '대출 실행', loan_repay: '대출 상환', early_close: '중도해지 회수', gacha: '뽑기',
  };
  const INCOME = { tax_interest: '이자세', tax_trade: '거래세', loan_repay: '대출 상환', early_close: '중도해지 회수', collect: '회수', issue: '발행·시작' };
  const SPEND = { grant: '관리자 지급', interest: '이자 지급', attendance: '출석 보상', loan_out: '대출 실행' };
  const VOL = { low: '낮음', mid: '보통', high: '높음', vhigh: '매우 높음' };

  // ---------- API ----------
  async function api(method, url, body) {
    const { res, data } = await PayloConfig.request(method, url, body);
    if (!res.ok) {
      const e = new Error(data.error || '오류가 났어요'); e.status = res.status;
      if (res.status === 403 && url.startsWith('/admin') && url !== '/admin/login') { toast('관리자 로그인이 필요해요', 'err'); showLogin(); }
      throw e;
    }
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
  function modal(html, { onClose } = {}) {
    const bd = document.createElement('div');
    bd.className = 'backdrop';
    bd.innerHTML = `<div class="sheet">${html}</div>`;
    let done = false;
    const close = () => { if (done) return; done = true; bd.remove(); onClose && onClose(); };
    bd.addEventListener('click', e => { if (e.target === bd || e.target.closest('[data-close]')) close(); });
    document.body.appendChild(bd);
    const first = bd.querySelector('input, textarea, select');
    if (first) setTimeout(() => first.focus(), 50);
    return { el: bd.querySelector('.sheet'), close };
  }
  function confirmBox(title, text, okLabel = '확인', danger = false) {
    return new Promise(res => {
      let ok = false;
      const m = modal(`<h3>${esc(title)}</h3><p class="muted" style="line-height:1.6;margin:0">${text}</p>
        <div class="btns" style="margin-top:18px"><button class="btn gray" data-close>취소</button><button class="btn ${danger ? 'red' : ''}" id="cf-ok">${esc(okLabel)}</button></div>`,
      { onClose: () => res(ok) });
      $('#cf-ok', m.el).onclick = () => { ok = true; m.close(); };
    });
  }
  // 버튼을 잠깐 막고 비동기 작업 실행
  async function busy(btn, fn) {
    if (btn.disabled) return;
    btn.disabled = true;
    try { return await fn(); } catch (e) { toast(e.message, 'err'); } finally { btn.disabled = false; }
  }
  // 금액 입력칸: 쉼표 자동
  function moneyInput(inp) {
    inp.addEventListener('input', () => { const n = amountOf(inp.value); inp.value = n ? n.toLocaleString('ko-KR') : ''; });
  }

  const root = $('#admin');
  let cur = null, timers = [];
  const clearTimers = () => { timers.forEach(clearInterval); timers = []; };

  // ---------- 로그인 ----------
  function showLogin() {
    clearTimers(); cur = null;
    root.innerHTML = `<div class="a-login">
      <div class="brand">🏛️ Pay<span>lo</span></div>
      <div class="tagline">관리자 로그인</div>
      <form class="card" id="lf" autocomplete="off">
        <div class="field"><label>아이디</label><input class="input" name="uid" autocomplete="username" required></div>
        <div class="field"><label>비밀번호</label><input class="input" name="pw" type="password" autocomplete="current-password" required></div>
        <button class="btn">로그인</button>
      </form>
      <p class="center small" style="margin-top:16px"><a class="link" href="./">← 사용자 화면으로</a></p>
    </div>`;
    const f = $('#lf');
    f.uid.focus();
    f.onsubmit = e => {
      e.preventDefault();
      busy($('button', f), async () => {
        await post('/admin/login', { id: f.uid.value.trim(), password: f.pw.value });
        toast('관리자로 로그인했어요', 'ok');
        shell();
      });
    };
  }

  // ---------- 뼈대 ----------
  const PAGES = [
    ['dash', '📊', '대시보드'], ['live', '📺', '실시간 화면'], ['users', '👥', '사용자'], ['treasury', '🏦', '국고 기록'],
    ['ledger', '🧾', '전체 거래'], ['invest', '📈', '투자 관리'], ['settings', '⚙️', '설정'],
  ];
  function shell() {
    root.innerHTML = `<div class="admin-wrap">
      <nav class="a-nav">
        <div class="logo">Pay<span>lo</span><small>관리자</small></div>
        ${PAGES.map(([k, ic, n]) => `<a href="#/${k}" data-k="${k}">${ic} ${n}</a>`).join('')}
        <div class="tre">국고 잔액<b class="num" id="nav-tre">-</b></div>
      </nav>
      <main class="a-main" id="main"></main>
    </div>`;
    route();
  }
  async function refreshNavTreasury(v) {
    const el = $('#nav-tre'); if (!el) return;
    if (v === undefined) { try { v = (await get('/admin/overview')).treasury; } catch { return; } }
    el.textContent = P(v);
  }
  function route() {
    if (!$('#main')) return;
    const k = (location.hash.match(/^#\/(\w+)/) || [])[1];
    const page = PAGES.find(p => p[0] === k) ? k : 'dash';
    cur = page; clearTimers();
    $$('.a-nav a').forEach(a => a.classList.toggle('on', a.dataset.k === page));
    const main = $('#main');
    main.innerHTML = '<div class="empty">불러오는 중…</div>';
    window.scrollTo(0, 0);
    Promise.resolve(R[page](main)).catch(e => { if (cur === page) main.innerHTML = `<div class="empty">⚠️ ${esc(e.message)}</div>`; });
    if (page !== 'dash') refreshNavTreasury();
  }
  window.addEventListener('hashchange', route);

  const R = {};

  // ---------- 실시간 화면: 접속 중인 사용자의 화면을 2초마다 그대로 보기 ----------
  const ROUTE_NAME = { home: '홈', send: '송금', history: '거래 내역', bank: '저축·대출', invest: '투자', company: '회사 상세', news: '경제신문',
    more: '더보기', ranking: '랭킹', analysis: '소비 분석', requests: '결제 요청', login: '로그인', signup: '가입' };
  const routeName = r => { const k = String(r || '').replace(/^#\//, '').split('/')[0] || 'home'; return ROUTE_NAME[k] || k; };
  const agoText = t => { if (!t) return '접속 기록 없음'; const s = Math.round((Date.now() - t) / 1000); return s < 60 ? `${s}초 전` : s < 3600 ? `${Math.floor(s / 60)}분 전` : new Date(t).toLocaleString('ko-KR'); };
  let liveSel = null;
  R.live = async main => {
    main.innerHTML = `<h1 class="title">📺 실시간 화면</h1>
      <p class="muted small" style="margin:-6px 0 14px">접속 중인 가족이 지금 보고 있는 앱 화면을 2초마다 그대로 보여 줘요. 보기만 할 수 있고 조작은 안 돼요. (PIN 입력 칸은 보이지 않아요)</p>
      <div style="display:grid;grid-template-columns:minmax(220px,280px) 1fr;gap:16px;align-items:start" class="live-grid">
        <div class="card" style="padding:8px" id="live-list"><div class="empty">불러오는 중…</div></div>
        <div id="live-view"><div class="card empty">왼쪽에서 사람을 고르세요</div></div>
      </div>`;
    const loadList = async () => {
      const list = await get('/admin/live');
      list.sort((a, b) => (b.online - a.online) || ((b.t || 0) - (a.t || 0)));
      $('#live-list').innerHTML = list.length ? list.map(u => `<div class="item" data-live="${u.id}" style="border-radius:10px;${liveSel === u.id ? 'background:var(--brand-soft)' : ''}">
          <div class="ico" style="background:none">${u.online ? '🟢' : '⚪'}</div>
          <div class="grow"><div class="t">${esc(u.name)} <span class="muted tiny">${esc(u.account_no)}</span></div>
          <div class="s">${u.online ? '지금 <b>' + esc(routeName(u.route)) + '</b> 보는 중' : '오프라인 · ' + agoText(u.t)}</div></div></div>`).join('')
        : '<div class="empty">사용자가 없어요</div>';
      $$('[data-live]', $('#live-list')).forEach(x => x.onclick = () => { liveSel = Number(x.dataset.live); loadList(); showScreen(true); });
    };
    let lastT = 0;
    const showScreen = async (fresh) => {
      const view = $('#live-view'); if (!view || !liveSel) return;
      const s = await get('/admin/live/' + liveSel);
      if (!s.html) { view.innerHTML = '<div class="card empty">아직 이 사람의 화면 기록이 없어요. 앱에 접속하면 보여요.</div>'; lastT = 0; return; }
      let frame = $('#live-frame');
      if (fresh || !frame) {
        view.innerHTML = `<div class="row between" style="margin-bottom:8px"><div><b id="live-route"></b> <span class="muted small" id="live-ago"></span></div>
            <span class="tiny muted">읽기 전용</span></div>
          <div style="width:${Math.min(1280, Math.max(320, s.w))}px;max-width:100%;height:760px;border-radius:24px;border:8px solid #1b2333;overflow:hidden;background:#f2f4f8;box-shadow:0 10px 30px rgba(0,0,0,.15)">
            <iframe id="live-frame" sandbox="allow-same-origin" style="width:100%;height:100%;border:0"></iframe></div>`;
        frame = $('#live-frame');
        const doc = frame.contentDocument;
        doc.open(); doc.write('<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="' + new URL('style.css', location.href).href + '"><style>body{pointer-events:none}#app{padding-bottom:84px}</style></head><body></body></html>'); doc.close();
        lastT = 0;
      }
      $('#live-route').textContent = '📍 ' + routeName(s.route);
      $('#live-ago').textContent = '· ' + agoText(s.t) + (Date.now() - s.t > 15000 ? ' (오프라인)' : '');
      if (s.t !== lastT) {
        lastT = s.t;
        const doc = frame.contentDocument;
        const put = () => { doc.body.innerHTML = s.html; frame.contentWindow.scrollTo(0, s.scroll || 0); };
        doc.readyState === 'complete' ? put() : frame.addEventListener('load', put, { once: true });
        if (doc.body) put();
      }
    };
    await loadList();
    if (liveSel) showScreen(true);
    timers.push(setInterval(() => { if (cur === 'live' && !document.hidden) { showScreen(false).catch(() => {}); } }, 2000));
    timers.push(setInterval(() => { if (cur === 'live' && !document.hidden) loadList().catch(() => {}); }, 5000));
  };

  // ---------- 1. 대시보드 ----------
  R.dash = async main => {
    main.innerHTML = `<h1 class="title">대시보드</h1>
      <div id="live"><div class="empty">불러오는 중…</div></div>
      <div class="grid2" style="margin-top:14px">
        <div class="card">
          <h3>🖨️ 국고 발행</h3>
          <p class="small muted" style="margin:-4px 0 12px">국고에 포인트를 새로 만들어 넣어요. 사용자 잔액은 그대로예요.</p>
          <form id="issue-f">
            <div class="field"><label>금액 (P)</label><input class="input num" name="amount" inputmode="numeric" placeholder="예: 100,000"></div>
            <div class="field"><label>메모 (선택)</label><input class="input" name="memo" maxlength="40" placeholder="국고 추가 발행"></div>
            <button class="btn">발행하기</button>
          </form>
        </div>
        <div class="card">
          <h3>⏩ 게임 시간</h3>
          <dl class="kv" style="margin:0 0 14px"><dt>현재 게임 시간</dt><dd id="gtime">-</dd><dt>실제보다</dt><dd id="goff">-</dd></dl>
          <p class="small muted" style="margin:0 0 12px;line-height:1.55">1주 넘기면 그 사이의 예·적금 이자, 만기, 적금 자동 납입, 대출 이자가 한꺼번에 처리돼요.</p>
          <button class="btn ghost" id="adv">⏩ 1주 넘기기</button>
        </div>
      </div>`;
    const f = $('#issue-f');
    moneyInput(f.amount);
    f.onsubmit = e => {
      e.preventDefault();
      const amount = amountOf(f.amount.value);
      if (!amount) return toast('금액을 입력하세요', 'err');
      busy($('button', f), async () => {
        if (!await confirmBox('국고 발행', `국고에 <b>${P(amount)}</b>를 새로 발행할까요?`, '발행')) return;
        const r = await post('/admin/treasury/issue', { amount, memo: f.memo.value.trim() || undefined });
        toast(`${P(amount)} 발행했어요 · 국고 ${P(r.treasury)}`, 'ok');
        f.reset(); load();
      });
    };
    $('#adv').onclick = e => busy(e.currentTarget, async () => {
      if (!await confirmBox('1주 넘기기', '게임 시간을 <b>1주</b> 앞으로 보내요.<br>그동안 쌓일 예·적금 이자, 만기 지급, 적금 납입, 대출 이자가 바로 처리돼요. 되돌릴 수 없어요.', '1주 넘기기', true)) return;
      const r = await post('/admin/advance-week');
      toast(`1주 넘겼어요 · 지금은 ${day(r.gameTime)}`, 'ok');
      load();
    });

    async function load() {
      const [o, m] = await Promise.all([get('/admin/overview'), get('/market').catch(() => null)]);
      if (cur !== 'dash') return;
      const maxV = Math.max(1, ...Object.values(o.income), ...Object.values(o.spend));
      const bar = (label, v, kind) => `<div class="bar-row"><span>${label}</span><div class="bar"><i class="${kind}" style="width:${Math.max(v ? 1 : 0, v / maxV * 100)}%"></i></div><span class="r num">${P(v)}</span></div>`;
      const sumIn = Object.values(o.income).reduce((a, b) => a + b, 0), sumOut = Object.values(o.spend).reduce((a, b) => a + b, 0);
      const idx = m ? ['PAYPI', 'PAYDAQ'].map(c => {
        const v = m.indices[c], op = m.indexOpen && m.indexOpen[c];
        const ch = v && op ? (v / op - 1) * 100 : 0;
        return `<div class="stat"><div class="k">${c} <span class="mk ${c}">${c === 'PAYPI' ? '대형' : '성장'}</span></div>
          <div class="v num">${v != null ? v.toLocaleString('ko-KR', { maximumFractionDigits: 2 }) : '-'}</div>
          <div class="tiny ${cls(ch)}">${op ? (ch > 0 ? '+' : '') + ch.toFixed(2) + '% 오늘' : ''}</div></div>`;
      }).join('') : '';
      $('#live').innerHTML = `
        <div class="hero"><div class="k">🏦 국고 잔액</div><div class="v num">${P(o.treasury)}</div>
          <div class="s">총 수입 ${P(sumIn)} · 총 지출 ${P(sumOut)}</div></div>
        <div class="stats4">
          <div class="stat"><div class="k">👥 사용자 수</div><div class="v num">${o.users.toLocaleString()}명</div></div>
          <div class="stat"><div class="k">💵 시중 현금</div><div class="v num">${P(o.cash)}</div></div>
          <div class="stat"><div class="k">🐷 예·적금 총액</div><div class="v num">${P(o.savings)}</div></div>
          <div class="stat"><div class="k">💳 대출 잔액</div><div class="v num">${P(o.loans)}</div></div>
        </div>
        <div class="grid2" style="margin-top:14px">
          <div class="card"><h3>📥 국고 수입</h3>${Object.entries(INCOME).map(([k, n]) => bar(n, o.income[k] || 0, 'in')).join('')}</div>
          <div class="card"><h3>📤 국고 지출</h3>${Object.entries(SPEND).map(([k, n]) => bar(n, o.spend[k] || 0, 'out')).join('')}</div>
        </div>
        ${idx ? `<div class="stats" style="margin-top:14px">${idx}</div>` : ''}`;
      $('#gtime').textContent = dt(o.gameTime);
      $('#goff').textContent = o.offsetDays ? `${o.offsetDays}일 앞` : '같음';
      refreshNavTreasury(o.treasury);
    }
    await load();
    timers.push(setInterval(() => { if (cur === 'dash' && !document.hidden) load().catch(() => {}); }, 15000));
  };

  // ---------- 2. 사용자 ----------
  R.users = async main => {
    let users = await get('/admin/users');
    const shown = new Set();
    main.innerHTML = `<h1 class="title">사용자</h1>
      <div class="toolbar"><input class="input" id="q" placeholder="🔍 이름으로 찾기"><span class="small muted" id="cnt"></span>
        <button class="btn sm gray" id="reload" style="margin-left:auto">새로고침</button></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr>
        <th>이름</th><th>계좌번호</th><th>PIN</th><th class="n">잔액</th><th class="n">예·적금</th><th class="n">주식</th><th class="n">대출</th><th class="n">총자산</th><th>상태</th><th>마지막 출석</th><th>관리</th>
      </tr></thead><tbody id="tb"></tbody></table></div>
      <p class="tiny faint" style="margin:10px 2px">관리: 💰 지급 · ↩️ 회수 · 🔑 PIN 변경 · 🔒 잠금/🔓 해제 · 👀 화면 보기(읽기 전용)<br>PIN은 가족 앱이라 관리자에게 보여요 (가입할 때 안내됨). 👁️ 를 누르면 보여요.</p>`;
    const tb = $('#tb'), q = $('#q');
    function draw() {
      const term = q.value.trim();
      const list = users.filter(u => !term || u.name.includes(term));
      $('#cnt').textContent = `${list.length}명`;
      tb.innerHTML = list.length ? list.map(u => `<tr data-id="${u.id}">
        <td><b>${esc(u.name)}</b></td>
        <td class="num">${esc(u.account_no)}</td>
        <td><span class="pin-cell"><span>${shown.has(u.id) ? esc(u.pin) : '••••'}</span><button data-act="eye" title="PIN 보기">${shown.has(u.id) ? '🙈' : '👁️'}</button></span></td>
        <td class="n">${P(u.balance)}</td><td class="n">${P(u.savings)}</td><td class="n">${P(u.stocks)}</td>
        <td class="n ${u.loans ? 'up' : ''}">${P(u.loans)}</td><td class="n"><b>${P(u.total)}</b></td>
        <td>${u.locked ? '<span class="st lock">잠김</span>' : '<span class="st ok">정상</span>'}${u.failed && !u.locked ? ` <span class="tiny faint">PIN ${u.failed}회 틀림</span>` : ''}</td>
        <td class="small muted">${esc(u.last_attend || '-')}</td>
        <td><div class="acts">
          <button class="ib" data-act="grant" title="지급">💰</button>
          <button class="ib" data-act="collect" title="회수">↩️</button>
          <button class="ib" data-act="pin" title="PIN 변경">🔑</button>
          <button class="ib ${u.locked ? '' : 'red'}" data-act="lock" title="${u.locked ? '잠금 해제' : '잠금'}">${u.locked ? '🔓' : '🔒'}</button>
          <button class="ib" data-act="view" title="화면 보기 (읽기 전용)">👀</button>
        </div></td></tr>`).join('') : `<tr><td colspan="11"><div class="empty">${term ? '찾는 사용자가 없어요' : '아직 가입한 사용자가 없어요'}</div></td></tr>`;
    }
    async function reload() { users = await get('/admin/users'); if (cur === 'users') draw(); }
    q.oninput = draw;
    $('#reload').onclick = e => busy(e.currentTarget, async () => { await reload(); toast('새로 불러왔어요'); });
    draw();

    tb.onclick = async e => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const u = users.find(x => x.id === Number(b.closest('tr').dataset.id)); if (!u) return;
      const act = b.dataset.act;
      if (act === 'eye') { shown.has(u.id) ? shown.delete(u.id) : shown.add(u.id); draw(); }
      else if (act === 'view') window.open('./?viewAs=' + u.id + '#/home', '_blank');
      else if (act === 'grant' || act === 'collect') moneyModal(u, act);
      else if (act === 'pin') pinModal(u);
      else if (act === 'lock') {
        const to = !u.locked;
        if (!await confirmBox(to ? '계좌 잠금' : '잠금 해제', to ? `<b>${esc(u.name)}</b>님 계좌를 잠글까요?<br>잠기면 송금·투자·저축 등 PIN이 필요한 일을 할 수 없어요.` : `<b>${esc(u.name)}</b>님 계좌 잠금을 풀까요? PIN 틀린 횟수도 초기화돼요.`, to ? '잠그기' : '해제', to)) return;
        try { await post(`/admin/users/${u.id}/lock`, { locked: to }); toast(to ? '계좌를 잠갔어요' : '잠금을 풀었어요', 'ok'); reload(); } catch (err) { toast(err.message, 'err'); }
      }
    };

    async function moneyModal(u, act) {
      const grant = act === 'grant';
      let tre = null;
      try { tre = (await get('/admin/overview')).treasury; } catch { /* 표시만 생략 */ }
      const m = modal(`<h3>${grant ? '💰 지급' : '↩️ 회수'} · ${esc(u.name)}</h3>
        <dl class="kv" style="margin-bottom:14px">${grant ? `<dt>국고 잔액</dt><dd class="num">${tre == null ? '-' : P(tre)}</dd>` : ''}<dt>${esc(u.name)}님 잔액</dt><dd class="num">${P(u.balance)}</dd></dl>
        <form id="mf">
          <div class="field"><label>금액 (P)</label><input class="input big num" name="amount" inputmode="numeric" placeholder="0" autocomplete="off">
            <div class="chips" style="margin-top:8px">${[1000, 5000, 10000, 50000].map(v => `<button type="button" class="chip" data-add="${v}">+${v.toLocaleString()}</button>`).join('')}${grant ? '' : '<button type="button" class="chip" data-all>전액</button>'}</div></div>
          <div class="field"><label>메모 (선택 · 사용자에게 보여요)</label><input class="input" name="memo" maxlength="40" placeholder="${grant ? '예: 용돈, 심부름 보상' : '예: 잘못 지급한 돈'}"></div>
          <p class="hint" style="margin:-4px 2px 12px">${grant ? '국고에서 빠져나가 사용자 잔액으로 들어가요.' : '사용자 잔액에서 빠져나가 국고로 돌아와요.'}</p>
          <div class="btns"><button type="button" class="btn gray" data-close>취소</button><button class="btn ${grant ? '' : 'red'}">${grant ? '지급하기' : '회수하기'}</button></div>
        </form>`);
      const f = $('#mf', m.el);
      moneyInput(f.amount);
      m.el.addEventListener('click', e => {
        const c = e.target.closest('[data-add],[data-all]'); if (!c) return;
        const n = c.dataset.all !== undefined ? u.balance : amountOf(f.amount.value) + Number(c.dataset.add);
        f.amount.value = n ? n.toLocaleString('ko-KR') : '';
      });
      f.onsubmit = e => {
        e.preventDefault();
        const amount = amountOf(f.amount.value);
        if (!amount) return toast('금액을 입력하세요', 'err');
        busy($('button:not([type])', f), async () => {
          const memo = f.memo.value.trim();
          const r = grant ? await post('/admin/grant', { user_id: u.id, amount, memo }) : await post(`/admin/users/${u.id}/collect`, { amount, memo });
          toast(`${u.name}님 ${P(amount)} ${grant ? '지급' : '회수'} 완료 · 국고 ${P(r.treasury)}`, 'ok');
          m.close(); refreshNavTreasury(r.treasury); reload();
        });
      };
    }
    function pinModal(u) {
      const m = modal(`<h3>🔑 PIN 변경 · ${esc(u.name)}</h3>
        <form id="pf">
          <div class="field"><label>새 PIN (숫자 4자리)</label><input class="input big num center" name="pin" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="0000"></div>
          <p class="hint" style="margin:-4px 2px 12px">바꾸면 잠금도 함께 풀려요. 새 PIN을 ${esc(u.name)}님에게 알려 주세요.</p>
          <div class="btns"><button type="button" class="btn gray" data-close>취소</button><button class="btn">변경하기</button></div>
        </form>`);
      const f = $('#pf', m.el);
      f.pin.oninput = () => { f.pin.value = f.pin.value.replace(/\D/g, '').slice(0, 4); };
      f.onsubmit = e => {
        e.preventDefault();
        if (!/^\d{4}$/.test(f.pin.value)) return toast('PIN은 숫자 4자리예요', 'err');
        busy($('button:not([type])', f), async () => {
          await post(`/admin/users/${u.id}/pin`, { pin: f.pin.value });
          toast(`${u.name}님 PIN을 바꿨어요`, 'ok'); m.close(); reload();
        });
      };
    }
  };

  // ---------- 페이지 넘기기 표 (국고 기록 · 전체 거래) ----------
  async function pagedTable(main, { title, sub, url, head, row }) {
    main.innerHTML = `<h1 class="title">${title}</h1>${sub ? `<p class="small muted" style="margin:-6px 2px 12px">${sub}</p>` : ''}
      <div class="tbl-wrap"><table class="tbl"><thead><tr>${head}</tr></thead><tbody id="tb"></tbody></table></div>
      <button class="btn gray more" id="more" hidden>더 보기</button>`;
    const tb = $('#tb'), more = $('#more');
    let last = null;
    async function load() {
      const rows = await get(url + (last ? '?before=' + last : ''));
      if (!last && !rows.length) tb.innerHTML = `<tr><td colspan="9"><div class="empty">아직 기록이 없어요</div></td></tr>`;
      tb.insertAdjacentHTML('beforeend', rows.map(row).join(''));
      if (rows.length) last = rows[rows.length - 1].id;
      more.hidden = rows.length < 50;
    }
    more.onclick = () => busy(more, load);
    await load();
  }

  // ---------- 3. 국고 기록 ----------
  R.treasury = main => pagedTable(main, {
    title: '국고 기록', sub: '국고로 들어오고(+) 나간(−) 모든 포인트예요.', url: '/admin/treasury-log',
    head: '<th>시간</th><th>종류</th><th>내용</th><th>사용자</th><th class="n">금액</th><th class="n">국고 잔액</th>',
    row: x => `<tr><td class="small muted">${dt(x.created_at)}</td><td><span class="tag">${esc(KIND[x.kind] || x.kind)}</span></td>
      <td class="wrap">${esc(x.memo || '')}</td><td>${esc(x.user_name || '-')}</td>
      <td class="n" style="color:${x.amount >= 0 ? 'var(--ok)' : 'var(--up)'};font-weight:700">${signP(x.amount)}</td><td class="n">${P(x.balance_after)}</td></tr>`,
  });

  // ---------- 4. 전체 거래 ----------
  R.ledger = main => pagedTable(main, {
    title: '전체 거래', sub: '모든 사용자의 거래 기록이에요.', url: '/admin/ledger',
    head: '<th>시간</th><th>사용자</th><th>종류</th><th>내용</th><th>메모</th><th class="n">금액</th><th class="n">거래 후 잔액</th>',
    row: x => `<tr><td class="small muted">${dt(x.created_at)}</td><td><b>${esc(x.user_name)}</b></td><td><span class="tag">${esc(x.kind_name)}</span></td>
      <td class="wrap">${esc(x.title || '')}</td><td class="wrap small muted">${esc(x.memo || '')}</td>
      <td class="n ${cls(x.amount)}" style="font-weight:700">${signP(x.amount)}</td><td class="n">${P(x.balance_after)}</td></tr>`,
  });

  // ---------- 5. 투자 관리 ----------
  R.invest = async main => {
    const [m, settings] = await Promise.all([get('/market'), get('/admin/settings')]);
    const cos = [...m.companies].sort((a, b) => a.sector.localeCompare(b.sector) || a.name.localeCompare(b.name, 'ko'));
    const secName = k => m.sectors[k] ? `${m.sectors[k].emoji} ${m.sectors[k].name}` : k;
    const coOpts = Object.keys(m.sectors).map(k => {
      const list = cos.filter(c => c.sector === k);
      return list.length ? `<optgroup label="${esc(secName(k))}">${list.map(c => `<option value="${c.id}">${esc(c.name)} (${c.market})</option>`).join('')}</optgroup>` : '';
    }).join('');
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1); tomorrow.setHours(0, 0, 0, 0);

    main.innerHTML = `<h1 class="title">투자 관리</h1>
      <div class="grid2">
        <div class="card">
          <h3>📰 뉴스 쓰기</h3>
          <div class="warn-box">⚠️ 쓴 뉴스는 <b>모든 사용자</b>에게 바로 보이고, 정한 만큼 주가가 움직여요.</div>
          <form id="nf">
            <div class="field"><label>제목</label><input class="input" name="ttl" maxlength="80" placeholder="예: 페이테크, 신제품 대박"></div>
            <div class="field"><label>본문 (선택)</label><textarea class="input" name="body" maxlength="400" placeholder="비우면 제목이 본문이 돼요"></textarea></div>
            <div class="field"><label>대상</label><select class="input" name="tgt">
              <option value="" selected disabled>👉 대상을 고르세요 (회사 / 분야 / 전체)</option>
              <option value="all">🌐 전체 시장 (42개 회사 모두)</option>
              <optgroup label="분야">${Object.keys(m.sectors).map(k => `<option value="sector:${k}">${esc(secName(k))} 분야 전체</option>`).join('')}</optgroup>
              ${coOpts}</select></div>
            <div class="field"><label>주가 영향 <span class="imp-label" id="imp-l"></span></label>
              <input class="range" type="range" name="imp" min="-60" max="80" step="1" value="0">
              <div class="row between tiny faint"><span>−60% 악재</span><span>0</span><span>+80% 호재</span></div></div>
            <button class="btn">뉴스 내보내기</button>
          </form>
        </div>
        <div class="card"><h3 class="row between">🗞️ 최근 뉴스 <button class="link small" id="news-re">새로고침</button></h3><div id="news"></div></div>
      </div>
      <div class="grid2" style="margin-top:14px">
        <div class="card">
          <h3>🚀 회사 띄우기</h3>
          <p class="small muted" style="margin:-4px 0 12px;line-height:1.55">기간 동안 그 회사에 좋은 뉴스가 자주 나오고 나쁜 뉴스는 안 나와요. 끝나면 자동으로 원래대로 돌아가요.</p>
          <form id="bf">
            <div class="field"><label>회사</label><select class="input" name="company">${coOpts}</select></div>
            <div class="field"><label>언제까지</label><input class="input" type="datetime-local" name="until" value="${localInput(tomorrow)}"></div>
            <div class="field"><label>좋은 뉴스 확률 (매분) <span class="imp-label" id="ch-l"></span></label>
              <input class="range" type="range" name="chance" min="5" max="100" step="5" value="35"></div>
            <button class="btn">띄우기 시작</button>
          </form>
          <h3 style="margin-top:20px">진행 중</h3><div id="boosts"></div>
        </div>
        <div class="stack">
          <div class="card">
            <h3>🏢 회사 추가</h3>
            <form id="cf">
              <div class="field"><label>회사 이름</label><input class="input" name="cname" maxlength="20"></div>
              <div class="grid2" style="gap:10px">
                <div class="field"><label>분야</label><select class="input" name="sector">${Object.keys(m.sectors).map(k => `<option value="${k}">${esc(secName(k))}</option>`).join('')}</select></div>
                <div class="field"><label>시장</label><select class="input" name="market"><option value="PAYPI">PAYPI (대형)</option><option value="PAYDAQ">PAYDAQ (성장)</option></select></div>
              </div>
              <div class="field"><label>변동성</label><div class="seg" id="vol">${Object.entries(m.volNames || VOL).map(([k, n]) => `<button type="button" data-v="${k}" class="${k === 'mid' ? 'on' : ''}">${esc(n)}</button>`).join('')}</div></div>
              <div class="field"><label>소개 (선택)</label><textarea class="input" name="description" maxlength="200" style="min-height:60px"></textarea></div>
              <p class="hint" style="margin:-4px 2px 12px">시작 주가는 1,000P예요.</p>
              <button class="btn">회사 추가</button>
            </form>
          </div>
          <div class="card">
            <h3>⏱️ 자동 뉴스 간격</h3>
            <form id="sf" class="inline">
              <input class="input num" name="n" type="number" min="1" max="60" step="1" value="${settings.news_every_min}" style="max-width:110px">
              <span class="muted">분마다</span><button class="btn sm">저장</button>
            </form>
            <p class="hint">1~60분. 기본은 5분이에요.</p>
          </div>
        </div>
      </div>`;

    // 뉴스 쓰기
    const nf = $('#nf');
    const impLabel = () => {
      const v = Number(nf.imp.value), l = $('#imp-l');
      l.textContent = v === 0 ? '0% (영향 없음)' : `${v > 0 ? '+' : ''}${v}% ${v > 0 ? '호재' : '악재'}`;
      l.className = 'imp-label ' + cls(v);
    };
    nf.imp.oninput = impLabel; impLabel();
    nf.onsubmit = e => {
      e.preventDefault();
      const title = nf.ttl.value.trim();
      if (!title) return toast('제목을 입력하세요', 'err');
      const impactPct = Number(nf.imp.value), tSel = nf.tgt.selectedOptions[0];
      if (!nf.tgt.value) return toast('기사 대상을 골라 주세요', 'err');
      busy($('button', nf), async () => {
        if (!await confirmBox('뉴스 내보내기', `<b>${esc(title)}</b><br>대상: ${esc(tSel.textContent)} · 영향 <b class="${cls(impactPct)}">${impactPct > 0 ? '+' : ''}${impactPct}%</b><br><br>모든 사용자에게 바로 보여요.${nf.tgt.value === 'all' && Math.abs(impactPct) >= 10 ? '<br><br><b style="color:var(--up)">⚠️ 42개 회사 전부의 주가가 ' + (impactPct > 0 ? '+' : '') + impactPct + '% 움직여요. 회사 하나에 대한 기사라면 대상을 그 회사로 바꾸세요.</b>' : ''}`, '내보내기')) return;
        await post('/admin/news', { title, body: nf.body.value.trim(), target: nf.tgt.value, impactPct });
        toast('뉴스를 내보냈어요', 'ok');
        nf.reset(); impLabel(); loadNews();
      });
    };
    async function loadNews() {
      const list = await get('/news?limit=20');
      const el = $('#news'); if (!el) return;
      el.innerHTML = list.length ? list.map(n => `<div class="mini-news"><div class="h">${esc(n.title)}</div>
        <div class="m">${n.source === 'admin' ? '<span class="tag admin">관리자</span>' : ''}<span>${dt(n.t)}</span>
        ${n.scope === 'economy' ? '<span class="tag">전체</span>' : n.scope === 'sector' ? `<span class="tag">${esc(secName(n.sector))}</span>` : ''}
        ${n.related.slice(0, 3).map(r => `<span class="tag">${esc(r)}</span>`).join('')}</div></div>`).join('') : '<div class="empty">아직 뉴스가 없어요</div>';
    }
    $('#news-re').onclick = () => loadNews().catch(e => toast(e.message, 'err'));
    loadNews().catch(() => {});

    // 회사 띄우기
    const bf = $('#bf');
    const chLabel = () => { $('#ch-l').textContent = bf.chance.value + '%'; };
    bf.chance.oninput = chLabel; chLabel();
    async function loadBoosts() {
      const list = await get('/admin/boosts');
      const el = $('#boosts'); if (!el) return;
      el.innerHTML = list.length ? list.map(b => {
        const c = m.companies.find(x => x.id === b.company_id);
        return `<div class="boost-item"><div><b>${esc(c ? c.name : '#' + b.company_id)}</b>
          <div class="tiny muted">${dt(b.until)}까지 · ${left(b.until - Date.now())} · 확률 ${Math.round((b.chance ?? 0.35) * 100)}%</div></div>
          <button class="ib red" data-rm="${b.company_id}">해제</button></div>`;
      }).join('') : '<div class="empty" style="padding:14px">띄우는 회사가 없어요</div>';
    }
    $('#boosts').onclick = e => {
      const b = e.target.closest('[data-rm]'); if (!b) return;
      const c = m.companies.find(x => x.id === Number(b.dataset.rm));
      busy(b, async () => {
        if (!await confirmBox('띄우기 해제', `<b>${esc(c ? c.name : '')}</b> 띄우기를 지금 끝낼까요?`, '해제', true)) return;
        await post(`/admin/boosts/${b.dataset.rm}/remove`);
        toast('띄우기를 해제했어요', 'ok'); loadBoosts();
      });
    };
    bf.onsubmit = e => {
      e.preventDefault();
      const until = new Date(bf.until.value).getTime();
      if (!until || until <= Date.now()) return toast('끝나는 시간은 지금보다 뒤여야 해요', 'err');
      busy($('button', bf), async () => {
        await post('/admin/boosts', { company_id: Number(bf.company.value), until, chance: Number(bf.chance.value) / 100 });
        toast(`${bf.company.selectedOptions[0].textContent} 띄우기 시작!`, 'ok'); loadBoosts();
      });
    };
    loadBoosts().catch(() => {});
    timers.push(setInterval(() => { if (cur === 'invest' && !document.hidden) loadBoosts().catch(() => {}); }, 30000));

    // 회사 추가
    const cf = $('#cf');
    let vol = 'mid';
    $('#vol').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; vol = b.dataset.v; $$('#vol button').forEach(x => x.classList.toggle('on', x === b)); };
    cf.onsubmit = e => {
      e.preventDefault();
      const name = cf.cname.value.trim();
      if (!name) return toast('회사 이름을 입력하세요', 'err');
      busy($('button:not([type])', cf), async () => {
        if (!await confirmBox('회사 추가', `<b>${esc(name)}</b> (${esc(secName(cf.sector.value))} · ${cf.market.value} · 변동성 ${esc((m.volNames || VOL)[vol])})를 상장할까요?<br>모든 사용자가 바로 사고팔 수 있어요.`, '추가')) return;
        await post('/admin/companies', { name, sector: cf.sector.value, market: cf.market.value, vol, description: cf.description.value.trim() });
        toast(`${name} 상장 완료!`, 'ok');
        route(); // 회사 목록 다시 불러오기
      });
    };

    // 뉴스 간격
    const sf = $('#sf');
    sf.onsubmit = e => {
      e.preventDefault();
      const n = Number(sf.n.value);
      if (!Number.isInteger(n) || n < 1 || n > 60) return toast('1~60 사이 정수로 입력하세요', 'err');
      busy($('button', sf), async () => { const r = await post('/admin/settings', { news_every_min: n }); toast(`이제 ${r.news_every_min}분마다 뉴스가 2~4개씩 나와요`, 'ok'); });
    };
  };

  // ---------- 6. 설정 ----------
  R.settings = main => {
    main.innerHTML = `<h1 class="title">설정</h1>
      <div class="grid2">
        <div class="card">
          <h3>🔐 관리자 비밀번호 변경</h3>
          <form id="pwf" autocomplete="off">
            <div class="field"><label>현재 비밀번호</label><input class="input" type="password" name="old" autocomplete="current-password"></div>
            <div class="field"><label>새 비밀번호 (4자 이상)</label><input class="input" type="password" name="nw" autocomplete="new-password"></div>
            <div class="field"><label>새 비밀번호 확인</label><input class="input" type="password" name="nw2" autocomplete="new-password"></div>
            <button class="btn">변경하기</button>
          </form>
        </div>
        <div class="card">
          <h3>🚪 로그아웃</h3>
          <p class="small muted" style="margin:-4px 0 14px">이 기기에서 관리자 로그인을 끝내요.</p>
          <button class="btn gray" id="logout">로그아웃</button>
        </div>
      </div>`;
    const f = $('#pwf');
    f.onsubmit = e => {
      e.preventDefault();
      if (!f.old.value) return toast('현재 비밀번호를 입력하세요', 'err');
      if (f.nw.value.length < 4) return toast('새 비밀번호는 4자 이상이어야 해요', 'err');
      if (f.nw.value !== f.nw2.value) return toast('새 비밀번호 확인이 달라요', 'err');
      busy($('button', f), async () => { await post('/admin/password', { old: f.old.value, new: f.nw.value }); toast('비밀번호를 바꿨어요', 'ok'); f.reset(); });
    };
    $('#logout').onclick = e => busy(e.currentTarget, async () => {
      if (!await confirmBox('로그아웃', '관리자에서 로그아웃할까요?', '로그아웃')) return;
      await post('/admin/logout');
      toast('로그아웃했어요');
      location.hash = ''; showLogin();
    });
  };

  // ---------- 시작 ----------
  get('/me').then(me => (me.admin && !me.user ? shell() : showLogin())).catch(() => showLogin());
})();
