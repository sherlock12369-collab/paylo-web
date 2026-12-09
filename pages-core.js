// 핵심 화면: 로그인(산) · 가입 · 홈 · 송금 · 거래내역 · 영수증 · 더보기
(() => {
  const { $, $$, esc, P, signP, cls, dt, day, debounce, state, get, post, toast, modal, confirmBox, askPin, page, go, loadMe } = Paylo;

  const KIND_ICON = { transfer_out: '💸', transfer_in: '💰', interest: '🌱', product_open: '🏦', product_pay: '🏦', product_mature: '🎉', product_close: '🏦',
    loan: '💳', loan_repay: '💳', stock_buy: '📈', stock_sell: '📉', attendance: '🎁', admin_grant: '🎁', admin_collect: '↩️', gacha: '🎰', gacha_win: '🎰' };

  // ---------- 뽑기 (10,000P → 5,000P ~ 15,000P) ----------
  const gachaOf = () => state.me?.gacha || { cost: 10000, min: 5000, max: 15000, step: 100 }; // 가격은 물가에 따라 바뀜
  async function playGacha() {
    const g = gachaOf();
    if ((state.me?.totals?.balance || 0) < g.cost) return toast(`잔액이 부족해요. 뽑기는 ${P(g.cost)}이 필요해요`, 'err');
    const r = await askPin(`🎰 뽑기 ${P(g.cost)}`, pin => post('/gacha', { pin }), `${P(g.min)} ~ ${P(g.max)} 사이에서 무작위로 나와요`);
    if (!r) return;
    const m = modal(`<div class="center">
        <div style="font-size:44px;margin:4px 0 6px" id="gc-ic">🎰</div>
        <div class="muted small">뽑는 중…</div>
        <div class="num" id="gc-v" style="font-size:38px;font-weight:900;margin:8px 0 4px">0P</div>
        <div class="num small" id="gc-net" style="font-weight:700;min-height:20px"></div>
        <div class="btns" style="margin-top:16px"><button class="btn gray" data-close>닫기</button><button class="btn" id="gc-again">한 번 더</button></div>
      </div>`);
    const v = $('#gc-v', m.el), started = performance.now(), dur = 1200;
    const spin = now => {
      if (!v.isConnected) return;
      const k = Math.min(1, (now - started) / dur);
      if (k < 1) { v.textContent = P(g.min + Math.floor(Math.random() * 101) * g.step); requestAnimationFrame(spin); return; }
      v.textContent = P(r.prize);
      $('.muted', m.el).textContent = r.net > 0 ? '축하해요! 이득이에요 🎉' : r.net < 0 ? '아쉬워요… 다음엔 꼭! 😢' : '본전이에요 😅';
      $('#gc-ic', m.el).textContent = r.net >= 3000 ? '🎉' : r.net > 0 ? '😄' : r.net < 0 ? '😢' : '😅';
      const n = $('#gc-net', m.el); n.className = 'num small ' + cls(r.net); n.textContent = `${P(r.cost)} → ${P(r.prize)} (${signP(r.net)})`;
    };
    requestAnimationFrame(spin);
    $('#gc-again', m.el).onclick = async () => { m.close(); await loadMe().catch(() => {}); playGacha(); };
  }

  // ---------- 영수증 ----------
  async function showReceipt(id) {
    try {
      const r = await get('/ledger/' + id);
      modal(`<div class="receipt">
        <div class="logo">PAYLO RECEIPT</div>
        <div class="amt num ${r.amount > 0 ? 'up' : ''}">${signP(r.amount)}</div>
        <dl class="kv">
          <dt>종류</dt><dd>${esc(r.kind_name)}</dd>
          <dt>내용</dt><dd>${esc(r.title)}</dd>
          ${r.counterparty ? `<dt>${r.amount < 0 ? '받는 사람' : '보낸 사람'}</dt><dd>${esc(r.counterparty.name)} (${esc(r.counterparty.masked)})</dd>` : ''}
          ${r.memo ? `<dt>메모</dt><dd>${esc(r.memo)}</dd>` : ''}
          <dt>일시</dt><dd>${new Date(r.created_at).toLocaleString('ko-KR')}</dd>
          <dt>거래 후 잔액</dt><dd class="num">${P(r.balance_after)}</dd>
          <dt>내 계좌</dt><dd>${esc(r.me.name)} · ${esc(r.me.account_no)}</dd>
          <dt>거래번호</dt><dd class="num">#${r.id}</dd>
        </dl></div>
        <button class="btn gray" style="margin-top:14px" data-close>닫기</button>`);
    } catch (e) { toast(e.message, 'err'); }
  }
  Paylo.showReceipt = showReceipt;

  function ledgerItem(r) {
    return `<div class="item" data-receipt="${r.id}">
      <div class="ico">${KIND_ICON[r.kind] || '•'}</div>
      <div class="grow"><div class="t ellipsis">${esc(r.title)}</div>
        <div class="s ellipsis">${new Date(r.created_at).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}${r.memo ? ' · ' + esc(r.memo) : ''}</div></div>
      <div class="amt"><div class="num ${r.amount > 0 ? 'up' : ''}">${signP(r.amount)}</div><div class="tiny faint num">${P(r.balance_after)}</div></div>
    </div>`;
  }
  const bindReceipts = el => $$('[data-receipt]', el).forEach(x => x.onclick = () => showReceipt(x.dataset.receipt));

  // ---------- 로그인 (산 꼭대기 = 관리자 입구) ----------
  const MOUNTAIN = `<svg class="mountain" viewBox="0 0 360 170" aria-hidden="true">
    <defs>
      <linearGradient id="mf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b74ff"/><stop offset="1" stop-color="#3b4fd8"/></linearGradient>
      <linearGradient id="mb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9c4f2"/><stop offset="1" stop-color="#d9dff7"/></linearGradient>
    </defs>
    <circle cx="300" cy="38" r="16" fill="#ffd166" opacity=".9"/>
    <g fill="#fff" opacity=".9"><ellipse cx="70" cy="44" rx="24" ry="8"/><ellipse cx="88" cy="38" rx="16" ry="8"/><ellipse cx="262" cy="70" rx="20" ry="6"/></g>
    <polygon points="0,170 90,70 150,120 230,58 360,170" fill="url(#mb)"/>
    <polygon points="40,170 180,18 330,170" fill="url(#mf)"/>
    <polygon points="180,18 158,42 168,40 176,48 186,40 195,46 202,42" fill="#fff"/>
    <polygon points="0,170 60,140 120,160 200,135 280,158 360,140 360,170" fill="#2f3fb8" opacity=".35"/>
    <circle class="peak" id="peak" cx="180" cy="26" r="16"/>
  </svg>`;

  page('login', {
    public: true, bare: true, title: '로그인',
    render(el) {
      el.innerHTML = `<div class="login">
        ${MOUNTAIN}
        <div class="brand">Pay<span>lo</span></div>
        <div class="tagline">우리 가족 페이</div>
        <form id="f" autocomplete="off">
          <div class="field"><label>계좌번호 (5자리)</label><input class="input big num" id="acc" inputmode="numeric" maxlength="5" placeholder="00000" required></div>
          <div class="field"><label>PIN (4자리)</label><input class="input big num" id="pin" type="password" inputmode="numeric" maxlength="4" placeholder="••••" required></div>
          <button class="btn" id="go">로그인</button>
        </form>
        <p class="center small muted" style="margin-top:18px">처음이에요? <a class="link" href="#/signup">가입하기</a></p>
      </div>`;
      const acc = $('#acc', el), pin = $('#pin', el);
      acc.value = localStorage.getItem('lastAcc') || '';
      (acc.value ? pin : acc).focus();
      [acc, pin].forEach(i => i.oninput = () => { i.value = i.value.replace(/\D/g, ''); if (i === acc && i.value.length === 5) pin.focus(); });
      $('#f', el).onsubmit = async e => {
        e.preventDefault();
        if (acc.value.length !== 5) return toast('계좌번호 5자리를 입력하세요', 'err');
        if (pin.value.length !== 4) return toast('PIN 4자리를 입력하세요', 'err');
        try {
          await post('/login', { account_no: acc.value, pin: pin.value });
          localStorage.setItem('lastAcc', acc.value);
          await loadMe(); go('/home');
        } catch (e2) { toast(e2.message, 'err'); pin.value = ''; pin.focus(); }
      };
      // 숨은 관리자 입구: 산 꼭대기
      $('#peak', el).addEventListener('click', () => {
        const m = modal(`<h3>🔍 관리자 로그인</h3>
          <form id="af" autocomplete="off">
            <div class="field"><label>아이디</label><input class="input" id="aid" autocapitalize="off"></div>
            <div class="field"><label>비밀번호</label><input class="input" id="apw" type="password"></div>
            <div class="btns"><button type="button" class="btn gray" data-close>닫기</button><button class="btn">로그인</button></div>
          </form>`);
        $('#aid', m.el).focus();
        $('#af', m.el).onsubmit = async e => {
          e.preventDefault();
          try { await post('/admin/login', { id: $('#aid', m.el).value, password: $('#apw', m.el).value }); location.href = 'admin.html'; }
          catch (e2) { toast(e2.message, 'err'); $('#apw', m.el).value = ''; }
        };
      });
    },
  });

  // ---------- 가입 ----------
  page('signup', {
    public: true, bare: true, title: '가입',
    render(el) {
      el.innerHTML = `<div class="login">
        <div class="brand">Pay<span>lo</span> 가입</div>
        <div class="tagline">계좌번호 5자리는 자동으로 만들어져요</div>
        <form id="f" autocomplete="off">
          <div class="field"><label>이름</label><input class="input" id="name" maxlength="12" placeholder="예: 김철수" required></div>
          <div class="field"><label>PIN 4자리</label><input class="input big num" id="pin" type="password" inputmode="numeric" maxlength="4" placeholder="••••" required></div>
          <div class="field"><label>PIN 한 번 더</label><input class="input big num" id="pin2" type="password" inputmode="numeric" maxlength="4" placeholder="••••" required></div>
          <div class="warn-box">⚠️ <b>실제 은행, 카드, 휴대폰 비밀번호와 다른 번호</b>를 사용하세요.<br>관리자가 PIN과 앱 화면(접속 중일 때)을 확인할 수 있습니다.</div>
          <button class="btn">가입하기</button>
        </form>
        <p class="center small muted" style="margin-top:18px">이미 계좌가 있어요 · <a class="link" href="#/login">로그인</a></p>
      </div>`;
      $('#name', el).focus();
      $$('input[type=password]', el).forEach(i => i.oninput = () => { i.value = i.value.replace(/\D/g, ''); });
      $('#f', el).onsubmit = async e => {
        e.preventDefault();
        const name = $('#name', el).value.trim(), pin = $('#pin', el).value, pin2 = $('#pin2', el).value;
        if (!name) return toast('이름을 입력하세요', 'err');
        if (!/^\d{4}$/.test(pin)) return toast('PIN은 숫자 4자리예요', 'err');
        if (pin !== pin2) return toast('PIN 두 개가 서로 달라요', 'err');
        try {
          const r = await post('/signup', { name, pin });
          localStorage.setItem('lastAcc', r.account_no);
          await loadMe();
          modal(`<h3 class="center">🎉 가입 완료!</h3>
            <p class="center muted">${esc(name)}님의 계좌번호예요. 로그인할 때 필요하니 꼭 기억하세요.</p>
            <div class="acc-show num">${r.account_no}</div>
            <button class="btn" data-close>시작하기</button>`, { onClose: () => go('/home') });
        } catch (e2) { toast(e2.message, 'err'); }
      };
    },
  });

  // ---------- 홈 ----------
  page('home', {
    title: '홈',
    async render(el) {
      await loadMe();
      const me = state.me, t = me.totals;
      const recent = await get('/ledger?limit=5');
      el.innerHTML = `
        <h1 class="title">안녕하세요, ${esc(me.user.name)}님 👋</h1>
        <div class="balance-card">
          <div class="acc">Paylo 통장 · <span class="num">${esc(me.user.account_no)}</span><button id="copy">복사</button></div>
          <div class="amt num">${P(t.balance)}</div>
          <div class="btns"><a class="btn white" href="#/send">보내기</a><a class="btn" href="#/send/request">요청하기</a></div>
        </div>
        ${me.pendingRequests ? `<a class="alert" href="#/requests"><span>📩 결제 요청이 ${me.pendingRequests}건 왔어요</span><span>보기 ›</span></a>` : ''}
        ${me.aiOffers ? `<a class="alert" href="#/town/deals"><span>🤖 AI 주민과의 거래가 기다리고 있어요 (${me.aiOffers}건)</span><span>보기 ›</span></a>` : ''}
        <div class="stats">
          <a class="stat" href="#/bank"><div class="k">예·적금</div><div class="v num">${P(t.savings)}</div></a>
          <a class="stat" href="#/invest"><div class="k">주식 평가금액</div><div class="v num">${P(t.stocks)}</div></a>
          <a class="stat" href="#/bank/loan"><div class="k">대출</div><div class="v num ${t.loans ? 'up' : ''}">${t.loans ? '-' : ''}${P(t.loans)}</div></a>
          <a class="stat" href="#/ranking"><div class="k">총자산</div><div class="v num">${P(t.total)}</div></a>
        </div>
        <p class="small muted" style="margin:10px 4px">🪙 화폐가치 <b class="num">${me.money ?? 100}</b> (처음 100) · 세상에 돈이 많아지면 떨어지고 물가가 올라요</p>
        ${me.credit ? `<a class="small muted" href="#/bank/credit" style="display:block;margin:-4px 4px 10px;text-decoration:none">💳 내 신용등급 <b style="color:${me.credit.grade <= 3 ? 'var(--brand)' : me.credit.grade >= 7 ? 'var(--up)' : 'var(--ink)'}">${me.credit.grade}등급</b> · 등급이 좋을수록 대출 이자가 싸요 ›</a>` : ''}
        <button class="gacha-card" id="gacha">
          <span class="gc-ic">🎰</span>
          <span class="grow"><b>뽑기</b><span class="small">${P(gachaOf().cost)}을 내면 ${P(gachaOf().min)} ~ ${P(gachaOf().max)}가 나와요</span></span>
          <span class="gc-go">뽑기 ›</span>
        </button>
        <div class="quick">
          <button id="attend" class="${me.attendedToday ? 'done' : ''}"><span class="ic">🎁</span>${me.attendedToday ? '출석 완료' : '출석 +' + P(me.attend ?? 50)}</button>
          <a href="#/history"><span class="ic">🧾</span>거래 내역</a>
          <a href="#/news"><span class="ic">📰</span>뉴스</a>
          <a href="#/ranking"><span class="ic">🏆</span>랭킹</a>
        </div>
        <h2 class="sec">최근 거래 <a href="#/history">전체 보기 ›</a></h2>
        <div class="list" id="recent">${recent.length ? recent.map(ledgerItem).join('') : '<div class="empty">아직 거래가 없어요</div>'}</div>`;
      bindReceipts(el);
      $('#copy', el).onclick = () => { navigator.clipboard?.writeText(me.user.account_no); toast('계좌번호를 복사했어요'); };
      $('#gacha', el).onclick = () => playGacha();
      $('#attend', el).onclick = async () => {
        if (state.me.attendedToday) return toast('오늘은 이미 출석했어요. 내일 또 와요!');
        try { const r = await post('/attend'); toast(`🎁 출석 보상 ${P(r.reward)}를 받았어요!`, 'ok'); Paylo.render(); }
        catch (e) { toast(e.message, 'err'); }
      };
    },
    onMe() { Paylo.render(); },
  });

  // ---------- 송금 / 요청 ----------
  page('send', {
    title: '송금', tab: 'send',
    async render(el, [mode]) {
      const isReq = mode === 'request';
      const recent = await get('/recipients');
      el.innerHTML = `
        <h1 class="title">${isReq ? '돈 요청하기' : '돈 보내기'}</h1>
        <div class="seg" style="margin-bottom:14px"><button data-m="" class="${isReq ? '' : 'on'}">💸 보내기</button><button data-m="request" class="${isReq ? 'on' : ''}">📩 요청하기</button></div>
        <div class="field"><label>${isReq ? '누구에게 요청할까요?' : '누구에게 보낼까요?'}</label>
          <input class="input" id="q" placeholder="이름 또는 계좌번호 5자리" autocomplete="off"></div>
        <div class="list" id="results" style="display:none"></div>
        ${recent.length ? `<h2 class="sec">최근 보낸 사람</h2><div class="list">${recent.map(personItem).join('')}</div>` : ''}
        <p class="hint" style="margin-top:14px">💡 같은 이름이 여러 명이면 계좌번호 끝 두 자리(***12)로 구분해요.</p>`;
      $$('.seg button', el).forEach(b => b.onclick = () => go('/send' + (b.dataset.m ? '/' + b.dataset.m : '')));
      const q = $('#q', el), results = $('#results', el);
      const search = debounce(async () => {
        const v = q.value.trim();
        if (!v) { results.style.display = 'none'; return; }
        const list = await get('/users/search?q=' + encodeURIComponent(v));
        results.style.display = '';
        results.innerHTML = list.length ? list.map(personItem).join('') : '<div class="empty">찾는 사람이 없어요</div>';
        bindPeople(results);
      });
      q.oninput = search; q.focus();
      bindPeople(el);
      function personItem(u) {
        return `<div class="item" data-person='${esc(JSON.stringify(u))}'><div class="ico">👤</div>
          <div class="grow"><div class="t">${esc(u.name)}</div><div class="s">계좌 ${esc(u.masked)}</div></div><div class="faint">›</div></div>`;
      }
      function bindPeople(root) { $$('[data-person]', root).forEach(x => x.onclick = () => amountSheet(JSON.parse(x.dataset.person), isReq)); }
    },
  });

  function amountSheet(u, isReq) {
    const bal = state.me.totals.balance;
    const m = modal(`<h3>${esc(u.name)} <span class="muted small">(${esc(u.masked)})</span>${isReq ? '님에게 요청' : '님에게 보내기'}</h3>
      <div class="field"><label>금액</label><input class="input big num" id="amt" inputmode="numeric" placeholder="0"></div>
      <div class="chips" style="margin-bottom:12px">${[1000, 5000, 10000, 50000].map(v => `<button class="chip" data-add="${v}">+${v.toLocaleString()}</button>`).join('')}
        ${isReq ? '' : '<button class="chip" data-all>전액</button>'}</div>
      ${isReq ? '' : `<p class="hint" style="margin:-4px 2px 12px">내 잔액 <b class="num">${P(bal)}</b></p>`}
      <div class="field"><label>메모 (선택)</label><input class="input" id="memo" maxlength="40" placeholder="예: 점심값, 생일 축하해 🎂"></div>
      <div class="btns"><button class="btn gray" data-close>취소</button><button class="btn" id="ok">${isReq ? '요청 보내기' : '보내기'}</button></div>`);
    const amt = $('#amt', m.el);
    const val = () => Number(amt.value.replace(/\D/g, '')) || 0;
    const fmt = n => { amt.value = n ? n.toLocaleString('ko-KR') : ''; };
    amt.oninput = () => fmt(val());
    $$('[data-add]', m.el).forEach(b => b.onclick = () => fmt(val() + Number(b.dataset.add)));
    const all = $('[data-all]', m.el); if (all) all.onclick = () => fmt(bal);
    amt.focus();
    $('#ok', m.el).onclick = async () => {
      const amount = val(), memo = $('#memo', m.el).value.trim();
      if (amount <= 0) return toast('금액을 입력하세요', 'err');
      if (isReq) {
        try { await post('/requests', { to_id: u.id, amount, memo }); m.close(); toast(`📩 ${u.name}님에게 ${P(amount)}을 요청했어요`, 'ok'); go('/requests'); }
        catch (e) { toast(e.message, 'err'); }
        return;
      }
      if (amount > bal) return toast('잔액이 부족해요', 'err');
      m.close();
      if (!await confirmBox('송금 확인', `<b>${esc(u.name)}</b> (${esc(u.masked)})님에게<br><b class="num" style="font-size:22px;color:var(--ink)">${P(amount)}</b> 보낼까요?${memo ? `<br>메모: ${esc(memo)}` : ''}`, '보내기')) return;
      const r = await askPin('송금하기', pin => post('/transfer', { to_id: u.id, amount, memo, pin }), `${esc(u.name)}님에게 ${P(amount)}`);
      if (r) { toast(`💸 ${u.name}님에게 ${P(amount)}을 보냈어요`, 'ok'); await loadMe(); showReceipt(r.ledger_id); go('/home'); }
    };
  }

  // ---------- 거래 내역 ----------
  page('history', {
    title: '거래 내역', tab: 'more',
    async render(el) {
      el.innerHTML = `<h1 class="title">거래 내역</h1><div id="list"></div><button class="btn gray" id="more" style="margin-top:12px;display:none">더 보기</button>`;
      let rows = [], lastId = null;
      const draw = () => {
        if (!rows.length) { $('#list', el).innerHTML = '<div class="list"><div class="empty">아직 거래가 없어요</div></div>'; return; }
        const groups = [];
        for (const r of rows) { const d = day(r.created_at); if (!groups.length || groups[groups.length - 1].d !== d) groups.push({ d, items: [] }); groups[groups.length - 1].items.push(r); }
        $('#list', el).innerHTML = groups.map(g => `<div class="date-head">${g.d}</div><div class="list">${g.items.map(ledgerItem).join('')}</div>`).join('');
        bindReceipts(el);
      };
      const loadMore = async () => {
        const more = await get('/ledger?limit=40' + (lastId ? '&before=' + lastId : ''));
        rows = rows.concat(more); if (more.length) lastId = more[more.length - 1].id;
        $('#more', el).style.display = more.length === 40 ? '' : 'none';
        draw();
      };
      $('#more', el).onclick = loadMore;
      await loadMore();
    },
    onMe() { Paylo.render(); },
  });

  // ---------- 더보기 ----------
  page('more', {
    title: '더보기',
    async render(el) {
      await loadMe();
      const me = state.me;
      const item = (href, ic, t, s, extra = '') => `<a class="item" href="${href}"><div class="ico">${ic}</div><div class="grow"><div class="t">${t}</div>${s ? `<div class="s">${s}</div>` : ''}</div>${extra}<div class="faint">›</div></a>`;
      el.innerHTML = `
        <h1 class="title">더보기</h1>
        <div class="card row"><div class="ico" style="width:46px;height:46px;border-radius:14px;background:var(--brand-soft);display:grid;place-items:center;font-size:22px">👤</div>
          <div class="grow"><div style="font-weight:800;font-size:17px">${esc(me.user.name)}</div><div class="muted small num">계좌번호 ${esc(me.user.account_no)}</div></div></div>
        <h2 class="sec">메뉴</h2>
        <div class="list">
          ${item('#/requests', '📩', '결제 요청', '받은 요청 · 보낸 요청 · 더치페이', me.pendingRequests ? `<span class="badge" style="position:static;margin-right:6px">${me.pendingRequests}</span>` : '')}
          ${item('#/history', '🧾', '거래 내역', '영수증 보기')}
          ${item('#/news', '📰', 'Paylo 경제신문', '기사 읽고 투자 판단하기')}
          ${item('#/paper', '🗞️', '가족 경제 신문', '매일 밤 9시 · 오늘의 큰 소식 · 부자 순위')}
          ${item('#/town', '🏘️', '마을', '직업 · 경매 · 땅 · 내 회사 · 벌금')}
          ${item('#/gov', '🏛️', '국회 · 선거', '투표 · 법안 · 세금')}
          ${item('#/ranking', '🏆', '랭킹', '모든 주민 총자산 순위')}
          ${item('#/analysis', '📊', '소비 분석', '이번 달 돈의 흐름')}
          ${item('#/bank/loan', '💳', '대출', '매주 복리')}
        </div>
        <h2 class="sec">계정</h2>
        <div class="list">${state.viewAs ? '' : `<div class="item" id="logout"><div class="ico">🚪</div><div class="grow"><div class="t">로그아웃</div></div></div>`}</div>`;
      const lo = $('#logout', el);
      if (lo) lo.onclick = async () => { await post('/logout'); state.me = null; go('/login'); };
    },
    onMe() { Paylo.render(); },
  });
})();
