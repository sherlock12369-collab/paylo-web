// pages-bank.js : 저축(정기예금 · 정기적금 · 자유적립) + 대출 화면
(() => {
  const { $, $$, esc, P, day, toast, modal, confirmBox, askPin, get, post, state, loadMe, page } = window.Paylo;

  const INFO = {
    deposit: { name: '정기예금', emoji: '🔒', desc: '한 번에 맡기고 만기에 받아요', min: 1000 },
    installment: { name: '정기적금', emoji: '📅', desc: '4주마다 같은 금액이 자동으로 빠져나가요', min: 100 },
    free: { name: '자유적립', emoji: '🐷', desc: '언제든 원하는 만큼 넣을 수 있어요', min: 100 },
  };
  const pctTxt = r => (r * 100).toFixed(1) + '%';
  const balance = () => state.me?.totals?.balance ?? 0;
  const num = v => Math.floor(Number(String(v).replace(/[^\d]/g, '')) || 0);

  // 만기 예상 세후 이자 (클라이언트 미리보기)
  function previewInterest(type, months, amount, rate, tax) {
    const weeks = months * 4;
    let gross = 0;
    if (type === 'installment') {
      for (let k = 1; k <= weeks; k++) gross += amount * Math.ceil(k / 4) * rate / 4;
    } else gross = amount * rate / 4 * weeks;
    return Math.floor(gross * (1 - tax));
  }
  const totalPaid = (type, months, amount) => type === 'installment' ? amount * months : amount;

  let tab = 'join', data = null, root = null, showDone = { prod: false, loan: false };

  async function load() {
    const d = await get('/bank');
    data = d;
    return d;
  }
  async function reload() {
    await Promise.all([load(), loadMe()]);
    draw();
  }

  function draw() {
    if (!root || !root.isConnected || !data) return;
    const active = data.products.filter(p => p.status === 'active');
    root.innerHTML = `<h1 class="title">저축</h1>
      <div class="seg" id="bk-seg">
        <button data-t="join" class="${tab === 'join' ? 'on' : ''}">상품 가입</button>
        <button data-t="mine" class="${tab === 'mine' ? 'on' : ''}">내 상품 (${active.length})</button>
        <button data-t="loan" class="${tab === 'loan' ? 'on' : ''}">대출</button>
        <button data-t="credit" class="${tab === 'credit' ? 'on' : ''}">신용 ${data.credit.grade}등급</button>
      </div>
      <div id="bk-body" style="margin-top:14px"></div>`;
    $$('#bk-seg button', root).forEach(b => b.onclick = () => { tab = b.dataset.t; draw(); });
    const body = $('#bk-body', root);
    if (tab === 'join') drawJoin(body);
    else if (tab === 'mine') drawMine(body, active);
    else if (tab === 'credit') drawCredit(body);
    else drawLoan(body);
  }

  // ---------- 신용등급 ----------
  const gradeColor = g => g <= 3 ? 'var(--brand)' : g <= 6 ? 'var(--ink)' : 'var(--up)';
  const gradeWord = g => g <= 2 ? '아주 좋아요 🌟' : g <= 4 ? '좋아요 😊' : g <= 6 ? '보통이에요 🙂' : g <= 8 ? '조심해야 해요 😥' : '많이 낮아요 🚨';
  function creditCard(full) {
    const c = data.credit;
    const prog = c.next ? Math.max(0, Math.min(100, (c.score % 100))) : 100;
    return `<div class="card" style="margin-bottom:12px">
      <div class="row between"><b>💳 내 신용등급</b><span class="muted small">점수 ${c.score} / 1000</span></div>
      <div style="font-size:30px;font-weight:800;margin:6px 0 2px;color:${gradeColor(c.grade)}">${c.grade}등급 <span style="font-size:15px;color:var(--sub);font-weight:600">${gradeWord(c.grade)}</span></div>
      <div class="progress"><i style="width:${prog}%"></i></div>
      <div class="tiny muted">${c.next ? `${c.next - c.score}점 더 모으면 ${c.grade - 1}등급이 돼요` : '가장 좋은 등급이에요!'} · 1등급이 가장 좋고 10등급이 가장 낮아요</div>
      <dl class="kv small" style="margin-top:12px">
        <dt>내 등급 대출 이자</dt><dd class="up">월 ${pctTxt(c.rate)}</dd>
        <dt>내 등급 대출 한도</dt><dd>${c.limit ? P(c.limit) : '대출 안 됨'}</dd>
      </dl>
      ${full ? '' : '<button class="btn ghost sm" id="bk-credit" style="width:100%;margin-top:12px">등급 올리는 방법 · 기록 보기</button>'}
    </div>`;
  }
  function drawCredit(body) {
    const c = data.credit;
    body.innerHTML = `${creditCard(true)}
      <h2 class="sec">등급을 올리려면</h2>
      <div class="card small" style="line-height:1.8">
        <b style="color:var(--brand)">⬆️ 올라가요</b><br>
        · 대출을 1주 넘게 쓰고 <b>8주 안에 다 갚기</b> (+20 ~ +40)<br>
        · 정기적금을 <b>만기까지 빠짐없이</b> 채우기 (+15 ~ +40)<br>
        · 5,000P 넘는 예금 · 자유적립을 만기까지 지키기 (개월마다 +5)<br>
        · 10,000P 넘게 꾸준히 저축하기 (한 주에 +5)<br>
        · 등급이 낮아도 한 주 동안 문제없이 지내기 (한 주에 +10)<br>
        <b class="up" style="display:inline-block;margin-top:6px">⬇️ 내려가요</b><br>
        · 대출을 8주 안에 안 갚기 · 연체 (-40, 그 뒤로 한 주마다 -20)<br>
        · 벌금 받기 (-25 ~ -40) · 재판에서 지기 (-20)<br>
        · 내가 세운 회사가 파산하기 (-80)
      </div>
      <h2 class="sec">등급별 대출 조건</h2>
      <div class="list">${c.table.map(r => `<div class="item" style="cursor:default;${r.grade === c.grade ? 'background:var(--brand-soft)' : ''}">
        <div class="ico" style="color:${gradeColor(r.grade)};font-weight:800">${r.grade}</div>
        <div class="grow"><div class="t">${r.grade}등급${r.grade === c.grade ? ' · 나' : ''}</div><div class="s">점수 ${r.from}점부터</div></div>
        <div class="amt num">월 ${pctTxt(r.rate)}<div class="tiny muted" style="font-weight:500">${r.limit ? '한도 ' + P(r.limit) : '대출 안 됨'}</div></div>
      </div>`).join('')}</div>
      <div class="hint" style="margin:8px 4px">이미 받은 대출은 받을 때 이자 그대로예요. 등급이 바뀌어도 새로 받는 대출부터 달라져요.</div>
      <h2 class="sec">최근 기록</h2>
      ${c.history.length ? `<div class="list">${c.history.map(h => `<div class="item" style="cursor:default">
        <div class="ico">${h.delta > 0 ? '⬆️' : '⬇️'}</div>
        <div class="grow"><div class="t">${esc(h.reason)}</div><div class="s">${esc(day(h.created_at))}</div></div>
        <div class="amt num" style="color:${h.delta > 0 ? 'var(--brand)' : 'var(--up)'}">${h.grade_after}등급<div class="tiny muted" style="font-weight:500">${h.score_after}점</div></div>
      </div>`).join('')}</div>` : '<div class="card empty">아직 기록이 없어요. 저축을 하거나 대출을 잘 갚으면 등급이 올라가요</div>'}`;
  }

  // ---------- 상품 가입 ----------
  function drawJoin(body) {
    const r = data.rates;
    body.innerHTML = `
      <div class="card small" style="margin-bottom:12px;line-height:1.6">
        <div class="row between"><b>🏦 입출금 통장</b><b style="color:var(--brand)">월 ${pctTxt(r.main)}</b></div>
        <div class="muted tiny">기본 계좌에 있는 돈에도 매주 이자가 자동으로 붙어요. 따로 가입할 필요 없어요.</div>
      </div>
      <div class="rate-grid">
        ${['deposit', 'installment', 'free'].map(t => `<div class="rate" data-type="${t}">
          <div class="nm">${INFO[t].emoji} ${INFO[t].name}</div>
          <div class="rt">월 ${pctTxt(r[t])}</div>
          <div class="ds">${INFO[t].desc}<br>${t === 'installment' ? '매달' : '최소'} ${P(INFO[t].min)}${t === 'installment' ? ' 이상' : '부터'}</div>
        </div>`).join('')}
        <div class="rate" style="cursor:default;background:#f7f8fb;box-shadow:none">
          <div class="nm">⚠️ 중도해지</div>
          <div class="rt" style="color:var(--sub)">월 ${pctTxt(r.early)}</div>
          <div class="ds">만기 전에 해지하면 이자가 월 ${pctTxt(r.early)}로 다시 계산돼요</div>
        </div>
      </div>
      <h2 class="sec">알아두세요</h2>
      <div class="card small muted" style="line-height:1.7">
        · 이율은 <b>월 이율</b>이에요. 이자는 <b>매주</b> 월 이율의 1/4씩 붙어요 (1개월 = 4주).<br>
        · 이자에는 세금 ${(data.tax * 100).toFixed(1)}%가 붙어 국고로 가요. 화면의 이자는 모두 세후 금액이에요.<br>
        · 기간은 ${data.terms.join(' · ')}개월 중에서 골라요.<br>
        · 만기가 되면 원금 + 이자가 자동으로 기본 계좌에 들어와요.<br>
        · 정기적금은 가입할 때 첫 달을 내고, 그 뒤로 4주마다 자동으로 빠져나가요. 잔액이 부족하면 미납으로 기록돼요.
      </div>`;
    $$('.rate[data-type]', body).forEach(c => c.onclick = () => openJoin(c.dataset.type));
  }

  function openJoin(type) {
    const info = INFO[type], rate = data.rates[type], tax = data.tax;
    let months = data.terms.includes(3) ? 3 : data.terms[0];
    const isInst = type === 'installment';
    const quick = isInst ? [1000, 5000, 10000] : [1000, 10000, 50000];
    const m = modal(`<h3>${info.emoji} ${info.name} 가입</h3>
      <div class="muted small" style="margin:-8px 0 14px">월 ${pctTxt(rate)} · 매주 이자 지급 · ${info.desc}</div>
      <div class="field"><label>기간</label>
        <div class="seg" id="j-term">${data.terms.map(t => `<button data-m="${t}" class="${t === months ? 'on' : ''}">${t}개월</button>`).join('')}</div>
      </div>
      <div class="field"><label>${isInst ? '매달 넣을 금액' : type === 'free' ? '처음 넣을 금액' : '맡길 금액'}</label>
        <input class="input big num" id="j-amt" inputmode="numeric" placeholder="${P(info.min)} 이상">
        <div class="chips" style="margin-top:8px">${quick.map(q => `<button class="chip" data-q="${q}">+${P(q)}</button>`).join('')}<button class="chip" data-q="all">전액</button></div>
        <div class="hint">내 잔액 <b>${P(balance())}</b></div>
      </div>
      <div class="card" style="background:var(--brand-soft);box-shadow:none" id="j-prev"></div>
      <div class="btns" style="margin-top:16px"><button class="btn gray" data-close>취소</button><button class="btn" id="j-ok">가입하기</button></div>`);
    const amtEl = $('#j-amt', m.el), prev = $('#j-prev', m.el), ok = $('#j-ok', m.el);
    const update = () => {
      const a = num(amtEl.value);
      const weeks = months * 4;
      const interest = previewInterest(type, months, a, rate, tax);
      const paid = totalPaid(type, months, a);
      const firstPay = a; // 가입 시 빠져나가는 금액
      let err = '';
      if (a && a < info.min) err = `${info.name}은 ${isInst ? '매달 ' : ''}${P(info.min)} 이상이어야 해요`;
      else if (firstPay > balance()) err = '잔액이 부족해요';
      ok.disabled = !a || !!err;
      prev.innerHTML = `<dl class="kv small">
          <dt>기간</dt><dd>${months}개월 (${weeks}주)</dd>
          ${isInst ? `<dt>납입 횟수</dt><dd>${months}번 · 총 ${P(paid)}</dd>` : `<dt>원금</dt><dd>${P(paid)}</dd>`}
          <dt>만기 예상 이자 (세후)</dt><dd style="color:var(--brand)">+${P(interest)}</dd>
          <dt>만기에 받는 돈</dt><dd>${P(paid + interest)}</dd>
        </dl>
        ${type === 'free' ? '<div class="hint">처음 넣은 금액 기준이에요. 추가 입금하면 더 늘어나요 🐷</div>' : ''}
        ${isInst ? '<div class="hint">첫 달 납입액은 지금 바로 빠져나가요.</div>' : ''}
        ${err ? `<div class="hint" style="color:var(--up);font-weight:600">${esc(err)}</div>` : ''}`;
    };
    $$('#j-term button', m.el).forEach(b => b.onclick = () => {
      months = Number(b.dataset.m);
      $$('#j-term button', m.el).forEach(x => x.classList.toggle('on', x === b));
      update();
    });
    $$('.chip[data-q]', m.el).forEach(b => b.onclick = () => {
      amtEl.value = (b.dataset.q === 'all' ? balance() : num(amtEl.value) + Number(b.dataset.q)).toLocaleString('ko-KR');
      update();
    });
    amtEl.oninput = () => { const a = num(amtEl.value); amtEl.value = a ? a.toLocaleString('ko-KR') : ''; update(); };
    update();
    setTimeout(() => amtEl.focus(), 50);
    ok.onclick = async () => {
      const a = num(amtEl.value);
      const body = { type, months };
      if (isInst) body.monthly = a; else body.amount = a;
      m.close();
      const r = await askPin(`${info.name} 가입`, pin => post('/bank/products', { ...body, pin }),
        `${months}개월 · ${isInst ? '매달 ' : ''}${P(a)}`);
      if (r) { toast(`${info.name}에 가입했어요! 🎉`, 'ok'); tab = 'mine'; await reload(); }
    };
  }

  // ---------- 내 상품 ----------
  function loanWarn() {
    const hasLoan = data.loans.some(l => l.status === 'active');
    const hasSave = data.products.some(p => p.status === 'active');
    return hasLoan && hasSave
      ? `<div class="warn-box">💡 대출 이자(월 ${pctTxt(data.rates.loan)})가 저축 이자보다 높아요. 저축을 깨지 않더라도 여유가 생기면 대출부터 먼저 갚는 게 이득이에요.</div>` : '';
  }

  function productCard(p) {
    const info = INFO[p.type];
    const span = p.maturity_at - p.start_at;
    const prog = Math.max(0, Math.min(100, (data.now - p.start_at) / (span || 1) * 100));
    return `<div class="card product ${p.type}" data-id="${p.id}">
      <div class="row between">
        <div><b>${info.emoji} ${info.name}</b> <span class="muted small">${p.months}개월</span></div>
        <b style="color:var(--brand)">월 ${pctTxt(p.rate)}</b>
      </div>
      <div style="font-size:24px;font-weight:800;margin:8px 0 2px" class="num">${P(p.principal + p.accrued)}</div>
      <div class="progress"><i style="width:${prog.toFixed(1)}%"></i></div>
      <div class="row between tiny muted"><span>만기 ${esc(day(p.maturity_at))}</span><span>${p.weeks_left > 0 ? `${p.weeks_left}주 남음` : '곧 만기'}</span></div>
      <dl class="kv small" style="margin-top:12px">
        <dt>원금</dt><dd>${P(p.principal)}</dd>
        <dt>지금까지 이자 (세후)</dt><dd class="up">+${P(p.accrued)}</dd>
        <dt>만기 예상 이자</dt><dd>+${P(p.expected_interest)}</dd>
        ${p.type === 'installment' ? `<dt>매달 납입액</dt><dd>${P(p.monthly_amount)}</dd>
          <dt>다음 납입일</dt><dd>${p.next_payment_at && p.next_payment_at < p.maturity_at ? esc(day(p.next_payment_at)) : '납입 끝'}</dd>
          <dt>미납 횟수</dt><dd class="${p.missed ? 'up' : ''}">${p.missed}번</dd>` : ''}
      </dl>
      ${p.type === 'installment' && p.missed ? '<div class="warn-box" style="margin:10px 0 0">잔액이 부족해서 납입하지 못한 달이 있어요. 납입일 전에 잔액을 채워 두세요.</div>' : ''}
      <div class="btns" style="margin-top:14px">
        ${p.type === 'free' ? '<button class="btn ghost sm" data-act="dep">추가 입금</button>' : ''}
        <button class="btn gray sm" data-act="close">중도해지</button>
      </div>
    </div>`;
  }

  function drawMine(body, active) {
    const done = data.products.filter(p => p.status !== 'active');
    const sum = active.reduce((s, p) => s + p.principal + p.accrued, 0);
    const interest = active.reduce((s, p) => s + p.accrued, 0);
    body.innerHTML = `${loanWarn()}
      ${active.length ? `<div class="stats" style="margin:0 0 12px">
          <div class="stat"><div class="k">저축 합계</div><div class="v num">${P(sum)}</div></div>
          <div class="stat"><div class="k">받은 이자 (세후)</div><div class="v num up">+${P(interest)}</div></div>
        </div>${active.map(productCard).join('')}`
        : `<div class="card empty">아직 가입한 상품이 없어요<br><button class="btn sm" id="bk-go" style="margin-top:12px">상품 보러 가기</button></div>`}
      ${done.length ? `<h2 class="sec">끝난 상품 <button class="link" id="bk-done" style="border:0;background:none;cursor:pointer">${showDone.prod ? '접기 ▲' : `${done.length}개 보기 ▼`}</button></h2>
        ${showDone.prod ? `<div class="list">${done.map(p => `<div class="item" style="cursor:default">
          <div class="ico">${INFO[p.type].emoji}</div>
          <div class="grow"><div class="t">${INFO[p.type].name} · ${p.months}개월</div>
            <div class="s">${p.status === 'matured' ? '만기' : '중도해지'} · ${esc(day(p.closed_at))}</div></div>
          <div class="amt num">${P(p.payout)}<div class="tiny muted" style="font-weight:500">원금 ${P(p.principal)}</div></div>
        </div>`).join('')}</div>` : ''}` : ''}`;
    const goBtn = $('#bk-go', body); if (goBtn) goBtn.onclick = () => { tab = 'join'; draw(); };
    const dBtn = $('#bk-done', body); if (dBtn) dBtn.onclick = () => { showDone.prod = !showDone.prod; draw(); };
    $$('.product[data-id]', body).forEach(card => {
      const p = active.find(x => x.id === Number(card.dataset.id));
      const dep = $('[data-act="dep"]', card); if (dep) dep.onclick = () => openDeposit(p);
      $('[data-act="close"]', card).onclick = () => closeProduct(p);
    });
  }

  function openDeposit(p) {
    const m = modal(`<h3>🐷 자유적립 추가 입금</h3>
      <div class="field"><label>넣을 금액</label>
        <input class="input big num" id="d-amt" inputmode="numeric" placeholder="0P">
        <div class="chips" style="margin-top:8px">${[1000, 5000, 10000].map(q => `<button class="chip" data-q="${q}">+${P(q)}</button>`).join('')}<button class="chip" data-q="all">전액</button></div>
        <div class="hint">내 잔액 <b>${P(balance())}</b> · 지금 적립금 ${P(p.principal)}</div>
        <div class="hint" id="d-err" style="color:var(--up);font-weight:600"></div>
      </div>
      <div class="btns" style="margin-top:12px"><button class="btn gray" data-close>취소</button><button class="btn" id="d-ok" disabled>입금하기</button></div>`);
    const amtEl = $('#d-amt', m.el), ok = $('#d-ok', m.el), err = $('#d-err', m.el);
    const update = () => {
      const a = num(amtEl.value);
      err.textContent = a > balance() ? '잔액이 부족해요' : '';
      ok.disabled = !a || a > balance();
    };
    amtEl.oninput = () => { const a = num(amtEl.value); amtEl.value = a ? a.toLocaleString('ko-KR') : ''; update(); };
    $$('.chip[data-q]', m.el).forEach(b => b.onclick = () => {
      amtEl.value = (b.dataset.q === 'all' ? balance() : num(amtEl.value) + Number(b.dataset.q)).toLocaleString('ko-KR');
      update();
    });
    setTimeout(() => amtEl.focus(), 50);
    ok.onclick = async () => {
      const a = num(amtEl.value);
      m.close();
      const r = await askPin('자유적립 입금', pin => post(`/bank/products/${p.id}/deposit`, { amount: a, pin }), P(a));
      if (r) { toast(`${P(a)}를 적립했어요 🐷`, 'ok'); await reload(); }
    };
  }

  async function closeProduct(p) {
    const info = INFO[p.type];
    const atMaturity = (p.type === 'installment' ? p.principal + p.monthly_amount * Math.max(0, Math.ceil((p.maturity_at - (p.next_payment_at || p.maturity_at)) / (4 * 7 * 864e5))) : p.principal) + p.expected_interest;
    const yes = await confirmBox(`${info.name} 중도해지`,
      `지금 해지하면 이자가 <b>월 ${pctTxt(data.rates.early)}</b>로 다시 계산돼요.<br><br>
      <dl class="kv small">
        <dt>지금 해지하면</dt><dd class="up">${P(p.early_payout)}</dd>
        <dt>만기까지 기다리면</dt><dd>${P(atMaturity)}</dd>
        <dt>해지하면 덜 받는 돈</dt><dd>${P(atMaturity - p.early_payout)}</dd>
      </dl>
      <div class="hint" style="margin-top:10px">${p.weeks_left}주만 더 기다리면 만기예요. 정말 해지할까요?</div>`, '해지하기');
    if (!yes) return;
    const r = await askPin(`${info.name} 중도해지`, pin => post(`/bank/products/${p.id}/close`, { pin }));
    if (r) { toast(`해지했어요. ${P(r.payout)}가 기본 계좌에 들어왔어요`, 'ok'); await reload(); }
  }

  // ---------- 대출 ----------
  function drawLoan(body) {
    const rate = data.rates.loan, weekly = rate / 4;
    const active = data.loans.filter(l => l.status === 'active');
    const repaid = data.loans.filter(l => l.status !== 'active');
    const owed = active.reduce((s, l) => s + l.remaining, 0);
    const left = Math.max(0, data.loanLimit - owed);
    const noLeft = () => data.loanLimit ? '한도를 모두 썼어요. 먼저 갚아 주세요' : `신용 ${data.credit.grade}등급은 대출을 받을 수 없어요. 등급을 올려 주세요`;
    body.innerHTML = `${loanWarn()}${creditCard(false)}
      <div class="card product loan">
        <div class="row between"><b>💳 대출</b><b class="up">${data.credit.grade}등급 · 월 ${pctTxt(rate)}</b></div>
        <div class="muted small" style="margin:6px 0 12px;line-height:1.6">매주 ${pctTxt(weekly)}씩 이자가 붙고, 갚지 않은 이자에도 다시 이자가 붙어요 (복리). 빨리 갚을수록 이득이에요.</div>
        <dl class="kv small">
          <dt>대출 한도 (총)</dt><dd>${P(data.loanLimit)}</dd>
          <dt>지금 남은 대출 합계</dt><dd class="up">${P(owed)}</dd>
          <dt>더 빌릴 수 있는 돈</dt><dd>${P(left)}</dd>
        </dl>
        <div class="progress"><i style="width:${data.loanLimit ? Math.min(100, owed / data.loanLimit * 100).toFixed(1) : 100}%;background:var(--up)"></i></div>
      </div>
      <h2 class="sec">돈 빌리기</h2>
      <div class="card">
        <div class="field" style="margin-bottom:0">
          <input class="input big num" id="l-amt" inputmode="numeric" placeholder="빌릴 금액" ${left ? '' : 'disabled'}>
          <div class="chips" style="margin-top:8px">${[1000, 5000, 10000].map(q => `<button class="chip" data-q="${q}">+${P(q)}</button>`).join('')}<button class="chip" data-q="max">최대</button></div>
          <div class="hint" id="l-hint">${left ? `최대 ${P(left)}까지 빌릴 수 있어요` : noLeft()}</div>
        </div>
        <button class="btn red" id="l-ok" style="margin-top:12px" disabled>빌리기</button>
      </div>
      <h2 class="sec">내 대출</h2>
      ${active.length ? active.map(l => `<div class="card product loan" data-id="${l.id}">
          <div class="row between"><b>대출 #${l.id} <span class="up small">월 ${pctTxt(l.rate)}</span></b><span class="muted tiny">${esc(day(l.start_at))}</span></div>
          <div style="font-size:24px;font-weight:800;margin:8px 0 10px" class="num up">${P(l.remaining)}</div>
          <dl class="kv small">
            <dt>빌린 돈 (원금)</dt><dd>${P(l.principal)}</dd>
            <dt>지금까지 붙은 이자</dt><dd class="up">+${P(l.interest_total)}</dd>
            <dt>다음 이자일</dt><dd>${esc(day(l.next_interest_at))}</dd>
            <dt>다음 주 예상 이자</dt><dd>약 +${P(l.remaining * l.rate / 4)}</dd>
          </dl>
          <button class="btn sm" data-act="repay" style="width:100%;margin-top:12px">갚기</button>
        </div>`).join('') : '<div class="card empty">갚아야 할 대출이 없어요 👍</div>'}
      ${repaid.length ? `<h2 class="sec">다 갚은 대출 <button class="link" id="bk-ldone" style="border:0;background:none;cursor:pointer">${showDone.loan ? '접기 ▲' : `${repaid.length}개 보기 ▼`}</button></h2>
        ${showDone.loan ? `<div class="list">${repaid.map(l => `<div class="item" style="cursor:default">
          <div class="ico">✅</div>
          <div class="grow"><div class="t">대출 #${l.id} · ${P(l.principal)}</div>
            <div class="s">${esc(day(l.start_at))} → ${esc(day(l.closed_at))}</div></div>
          <div class="amt num">이자 ${P(l.interest_total)}</div>
        </div>`).join('')}</div>` : ''}` : ''}`;

    const amtEl = $('#l-amt', body), ok = $('#l-ok', body), hint = $('#l-hint', body);
    const update = () => {
      const a = num(amtEl.value);
      ok.disabled = !a || a > left;
      hint.innerHTML = !left ? noLeft()
        : a > left ? `<span class="up">한도를 넘었어요. 최대 ${P(left)}까지예요</span>`
        : a ? `4주 뒤 갚을 돈 약 <b>${P(a * Math.pow(1 + weekly, 4))}</b> (안 갚으면 계속 늘어나요)`
        : `최대 ${P(left)}까지 빌릴 수 있어요`;
    };
    amtEl.oninput = () => { const a = num(amtEl.value); amtEl.value = a ? a.toLocaleString('ko-KR') : ''; update(); };
    $$('.chip[data-q]', body).forEach(b => b.onclick = () => {
      if (!left) return;
      amtEl.value = (b.dataset.q === 'max' ? left : Math.min(left, num(amtEl.value) + Number(b.dataset.q))).toLocaleString('ko-KR');
      update();
    });
    ok.onclick = () => borrow(num(amtEl.value));
    $$('.card.loan[data-id]', body).forEach(card => {
      const l = active.find(x => x.id === Number(card.dataset.id));
      $('[data-act="repay"]', card).onclick = () => openRepay(l);
    });
    const ld = $('#bk-ldone', body); if (ld) ld.onclick = () => { showDone.loan = !showDone.loan; draw(); };
    const cb = $('#bk-credit', body); if (cb) cb.onclick = () => { tab = 'credit'; draw(); };
  }

  async function borrow(a) {
    if (!a) return;
    const weekly = data.rates.loan / 4;
    const w = n => P(a * Math.pow(1 + weekly, n));
    const yes = await confirmBox(`${P(a)} 빌리기`,
      `신용 <b>${data.credit.grade}등급</b>이라 이자는 <b>월 ${pctTxt(data.rates.loan)}</b>이에요 (한도 ${P(data.loanLimit)}).<br>
      대출 이자는 <b>매주 ${pctTxt(weekly)}</b>씩 붙고, 붙은 이자에도 또 이자가 붙어요 (복리).<br><br>
      <dl class="kv small">
        <dt>지금 받는 돈</dt><dd>${P(a)}</dd>
        <dt>1주 뒤 갚을 돈</dt><dd>${w(1)}</dd>
        <dt>4주 뒤 갚을 돈</dt><dd class="up">${w(4)}</dd>
        <dt>12주 뒤 갚을 돈</dt><dd class="up">${w(12)}</dd>
      </dl>
      <div class="hint" style="margin-top:10px">갚을 수 있는 만큼만 빌려요. 언제든 일부나 전액을 갚을 수 있어요.<br>1주 넘게 쓰고 8주 안에 다 갚으면 신용등급이 올라가고, 8주가 지나면 내려가요.</div>`, '빌리기');
    if (!yes) return;
    const r = await askPin('대출 받기', pin => post('/bank/loans', { amount: a, pin }), P(a));
    if (r) { toast(`${P(a)}를 빌렸어요. 기본 계좌에 들어왔어요`, 'ok'); await reload(); }
  }

  function openRepay(l) {
    let all = false;
    const m = modal(`<h3>대출 #${l.id} 갚기</h3>
      <dl class="kv small" style="margin-bottom:14px"><dt>남은 금액</dt><dd class="up">${P(l.remaining)}</dd><dt>내 잔액</dt><dd>${P(balance())}</dd></dl>
      <div class="field"><label>갚을 금액</label>
        <div class="row"><input class="input big num grow" id="r-amt" inputmode="numeric" placeholder="0P"><button class="btn ghost sm" id="r-all">전액</button></div>
        <div class="hint" id="r-hint"></div>
      </div>
      <div class="btns" style="margin-top:12px"><button class="btn gray" data-close>취소</button><button class="btn" id="r-ok" disabled>갚기</button></div>`);
    const amtEl = $('#r-amt', m.el), ok = $('#r-ok', m.el), hint = $('#r-hint', m.el);
    const update = () => {
      const a = num(amtEl.value);
      let msg = '', bad = !a;
      if (a > l.remaining) { msg = `<span class="up">남은 금액(${P(l.remaining)})보다 많아요</span>`; bad = true; }
      else if (a > balance()) { msg = '<span class="up">잔액이 부족해요</span>'; bad = true; }
      else if (a) msg = a === l.remaining ? '전액 갚으면 대출이 끝나요 🎉' : `갚고 나면 ${P(l.remaining - a)} 남아요`;
      hint.innerHTML = msg; ok.disabled = bad;
    };
    amtEl.oninput = () => { all = false; const a = num(amtEl.value); amtEl.value = a ? a.toLocaleString('ko-KR') : ''; update(); };
    $('#r-all', m.el).onclick = () => { all = true; amtEl.value = l.remaining.toLocaleString('ko-KR'); update(); };
    setTimeout(() => amtEl.focus(), 50);
    ok.onclick = async () => {
      const a = num(amtEl.value);
      const amount = all || a === l.remaining ? 'all' : a;
      m.close();
      const r = await askPin('대출 갚기', pin => post(`/bank/loans/${l.id}/repay`, { amount, pin }), amount === 'all' ? '전액 상환' : P(a));
      if (r) {
        const before = data.credit.grade;
        toast(r.remaining ? `갚았어요. ${P(r.remaining)} 남았어요` : '대출을 모두 갚았어요! 🎉', 'ok'); await reload();
        if (data.credit.grade < before) toast(`신용등급이 ${data.credit.grade}등급으로 올랐어요! 🎉`, 'ok');
      }
    };
  }

  // 다른 곳에서 돈이 바뀌면(이자 · 만기 · 적금 납입 등) 새로 그림. 입력 중이면 건드리지 않음
  let meTimer = null;
  page('bank', {
    title: '저축',
    tab: 'bank',
    async render(el, params) {
      root = el;
      if (params[0] === 'loan') tab = 'loan';
      else if (params[0] === 'mine') tab = 'mine';
      else if (params[0] === 'join') tab = 'join';
      else if (params[0] === 'credit') tab = 'credit';
      el.innerHTML = '<div class="empty">불러오는 중…</div>';
      await load();
      draw();
    },
    onMe() {
      clearTimeout(meTimer);
      meTimer = setTimeout(async () => {
        if (!root || !root.isConnected) return;
        if (document.querySelector('.backdrop')) return; // 모달이 열려 있으면 그대로
        const inp = $('#l-amt', root);
        if (inp && (inp.value || document.activeElement === inp)) return;
        try { await load(); draw(); } catch {}
      }, 300);
    },
  });
})();
