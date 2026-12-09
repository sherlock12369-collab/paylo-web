// pages-town.js : 마을 (직업 · 경매 · 땅 · 내 회사 · 벌금 · AI 주민과 거래)
(() => {
  const { $, $$, esc, P, dt, state, get, post, toast, modal, askPin, page, loadMarket } = window.Paylo;
  const TABS = { job: '💼 직업', auction: '🔨 경매', land: '🏠 땅', company: '🏢 회사', fine: '⚖️ 벌금', deals: '🤖 AI 거래' };
  const OFFER = { accepted: '팔았어요', deal: '흥정 성공! 팔았어요', rejected: '거절했어요', refused: 'AI가 흥정을 거절했어요', expired: '시간이 지났어요', void: '취소됐어요' };
  const CHAT = { done: '거래했어요', rejected: '거절했어요', expired: '시간이 지났어요', void: '취소됐어요' };
  const LOAN = { active: '갚는 중', overdue: '⚠️ 갚을 날이 지났어요', repaid: '다 갚았어요 ✅', void: '취소됐어요' };
  const SALE = { open: '내놓는 중', sold: '팔렸어요', canceled: '그만 팔기', expired: '안 팔렸어요' };
  const DONE = { sold: '낙찰', unsold: '안 팔림', unpaid: '돈을 안 냄' };
  let tab = 'job';
  const num = v => Number(String(v).replace(/\D/g, '')) || 0;
  const options = pairs => pairs.map(([v, n]) => `<option value="${esc(v)}">${esc(n)}</option>`).join('');

  async function act(el, url, body, msg) {
    try { await post(url, body); toast(msg, 'ok'); } catch (e) { toast(e.message, 'err'); }
    if (el.isConnected) await render(el);
  }
  // 돈이 나가는 일은 PIN 확인
  async function pay(el, title, url, body, msg, sub = '') {
    const r = await askPin(title, pin => post(url, { ...body, pin }), esc(sub));
    if (r) toast(msg, 'ok');
    if (el.isConnected) await render(el);
  }
  const item = (t, s, btn = '') => `<div class="item" style="cursor:default"><div class="grow"><div class="t">${t}</div><div class="s">${s}</div></div>${btn}</div>`;

  // 내 땅 버튼: 짓기 · AI 주민에게 팔기
  const mineBtns = (d, l) => {
    const sale = d.ai?.sales.find(s => s.land_id === l.id && s.status === 'open');
    return `<span style="display:flex;gap:4px">${l.level < d.maxLevel ? `<button class="btn sm ghost" data-build="${l.id}">짓기</button>` : ''}${sale ? `<span class="small muted">${P(sale.price)}에 내놓음</span>` : `<button class="btn sm ghost" data-sell="${l.id}">팔기</button>`}</span>`;
  };

  const V = {
    job: d => `<p class="small muted">월급은 매주 국고에서 나와요. 다음 월급날: ${dt(d.payday)}</p>
      <div class="list">${d.jobs.map(j => item(esc(j.name), `매주 ${P(j.salary)}${j.role ? ' · 선거로 뽑아요' : ` · ${j.n}명`}`,
        j.role ? '' : j.id === d.myJob ? '<b style="color:var(--brand)">내 직업</b>' : `<button class="btn sm ghost" data-job="${j.id}">고르기</button>`)).join('')}</div>
      <button class="btn ghost" id="new-job" style="margin-top:12px">+ 새 직업 제안하기</button>`,
    auction: d => `<button class="btn" id="new-auc">+ 경매 열기</button><p class="small muted">판 사람이 수수료 ${d.fee}를 내요. 낙찰받고 돈이 없으면 벌금이에요!</p>
      <div class="list">${d.auctions.map(a => item(esc(a.title), `${a.status === 'open' ? dt(a.end_at) + '에 끝나요' : DONE[a.status]} · ${esc(a.seller || '-')} · ${a.bidder ? `${esc(a.bidder)} ${P(a.price)}` : `시작 ${P(a.price)}`}`,
        a.status === 'open' && !a.mine ? `<button class="btn sm" data-bid="${a.id}">입찰</button>` : '')).join('') || '<div class="empty">아직 경매가 없어요</div>'}</div>`,
    land: d => `<p class="small muted">땅값과 한 층 짓는 값은 ${P(d.landPrice)}예요. 매주 한 층마다 월세 ${P(d.rent)}를 더 받아요.</p>
      <div class="list">${d.land.map(l => item(`${esc(l.name)}${l.level ? ' ' + '🏢'.repeat(l.level) : ''}`, l.owner_id ? `주인: ${esc(l.owner || '-')} · 월세 ${P(d.rent * (l.level + 1))}` : '주인 없음',
        !l.owner_id ? `<button class="btn sm" data-land="${l.id}">사기</button>` : l.owner_id === state.me.user.id ? mineBtns(d, l) : '')).join('')}</div>`,
    deals: (d, a) => `<p class="small muted">AI 주민에게 내 땅을 팔 수 있어요. 땅값보다 싸면 금방 팔리고, 너무 비싸면 아무도 안 사요. AI 주민마다 성격(${a.personas.map(p => p.emoji + ' ' + esc(p.name)).join(' · ')})이 달라서 흥정 결과도 달라요. 하루에 ${a.dailyLand}곳까지 팔 수 있어요 (오늘 ${a.soldToday}곳).</p>
      <h3>🤝 땅을 사고 싶다는 제안</h3><div class="list">${a.offers.map(o => item(`${esc(o.land)} · ${P(o.price)}`,
        `${esc(o.ai)} (${esc(o.persona)}) · 땅값 ${P(o.value)}${o.counter ? ` · 내가 부른 값 ${P(o.counter)}` : ''} · ${o.open ? dt(o.end_at) + '까지' : OFFER[o.status] || o.status}`,
        o.open ? `<span style="display:flex;gap:4px"><button class="btn sm" data-oacc="${o.id}">팔기</button><button class="btn sm ghost" data-octr="${o.id}">흥정</button><button class="btn sm gray" data-orej="${o.id}">거절</button></span>` : '')).join('') || '<div class="empty">아직 제안이 없어요. 땅이 있으면 AI 주민이 가끔 사고 싶다고 해요</div>'}</div>
      ${a.chat?.length ? `<h3>💬 대화로 정한 거래</h3><div class="list">${a.chat.map(c => item(`${esc(c.what)} · ${P(c.price)}`, `${esc(c.ai)} (${esc(c.persona)}) · ${c.open ? dt(c.end_at) + '까지' : CHAT[c.status] || c.status}`,
        c.open ? `<span style="display:flex;gap:4px"><button class="btn sm" data-cacc="${c.id}">받아들이기</button><button class="btn sm gray" data-crej="${c.id}">거절</button></span>` : '')).join('')}</div>` : ''}
      ${a.loans?.length ? `<h3>💸 AI 주민과 빌리고 빌려준 돈</h3><div class="list">${a.loans.map(l => item(`${l.mine === 'borrowed' ? '빌린 돈' : '빌려준 돈'} · ${P(l.amount)} → ${P(l.repay)}`,
        `${esc(l.other)} (${esc(l.persona)}) · ${LOAN[l.status] || l.status}${['active', 'overdue'].includes(l.status) ? ` · 남은 돈 ${P(l.left)} · ${dt(l.due_at)}에 자동으로 갚아요` : ''}`,
        l.mine === 'borrowed' && ['active', 'overdue'].includes(l.status) ? `<button class="btn sm" data-repay="${l.id}">지금 갚기</button>` : '')).join('')}</div>` : ''}
      <h3>🏷️ 내가 내놓은 땅</h3><div class="list">${a.sales.map(s => item(`${esc(s.land)} · ${P(s.price)}`, `땅값 ${P(s.value)} · ${SALE[s.status] || s.status}${s.buyer ? ' · ' + esc(s.buyer) : ''}${s.status === 'open' ? ' · ' + dt(s.end_at) + '까지' : ''}`,
        s.status === 'open' ? `<button class="btn sm gray" data-scancel="${s.id}">그만 팔기</button>` : '')).join('') || '<div class="empty">땅 탭에서 내 땅의 [팔기]를 눌러 내놓아요</div>'}</div>
      <h3>📰 AI 주민 소식</h3><div class="list">${a.log.map(g => item(esc(g.text), dt(g.created_at))).join('') || '<div class="empty">아직 소식이 없어요. 회사를 세우면 AI 주민이 투자하기도 해요</div>'}</div>`,
    company: d => d.company ? `<div class="card"><b>${esc(d.company.name)}</b><p class="small muted">내가 세운 회사예요.</p><a class="btn" style="display:block;text-align:center" href="#/company/${d.company.id}">회사 보기</a></div>`
      : `<div class="card"><p class="small muted" style="margin-top:0">${P(d.foundCost)}로 회사를 세우면 내 주식 ${d.shares}주를 받고, 모두가 사고팔 수 있어요.</p>
        <div class="field"><label>회사 이름</label><input class="input" id="c-name" maxlength="20"></div>
        <div class="field"><label>분야</label><select class="input" id="c-sector">${options(Object.entries(state.market?.sectors || {}).map(([k, s]) => [k, s.name]))}</select></div>
        <div class="field"><label>소개</label><input class="input" id="c-desc" maxlength="150"></div><button class="btn" id="c-ok">회사 세우기</button></div>`,
    fine: d => `<p class="small muted">억울하면 재판을 신청하세요. 국회의원 5명이 찬성하면 돌려받아요.</p>
      <div class="list">${d.fines.map(f => item(esc(f.reason), `${P(f.amount)}${f.canceled ? ' · 취소됨' : f.paid < f.amount ? ` · ${P(f.amount - f.paid)} 남음` : ' · 냈어요'}`,
        f.canceled ? '' : `<button class="btn sm ghost" data-trial="${f.id}">재판</button>`)).join('') || '<div class="empty">벌금이 없어요 👏</div>'}</div>`,
  };

  async function render(el, params) {
    if (params?.[0] && TABS[params[0]]) tab = params[0]; // #/town/deals 처럼 바로 열기
    if (!state.market) await loadMarket().catch(() => {});
    const [d, ai] = await Promise.all([get('/town'), get('/town/deals').catch(() => ({ offers: [], sales: [], log: [], personas: [], dailyLand: 0, soldToday: 0 }))]);
    d.ai = ai;
    const open = ai.offers.filter(o => o.open).length + (ai.chat || []).filter(c => c.open).length;
    el.innerHTML = `<h1 class="title">🏘️ 마을</h1>${open && tab !== 'deals' ? `<a class="alert" data-tab="deals" style="cursor:pointer"><span>🤖 AI 주민과의 거래가 기다리고 있어요 (${open}건)</span><span>보기 ›</span></a>` : ''}
      <div class="chips" style="margin-bottom:12px">${Object.entries(TABS).map(([k, n]) => `<button class="chip ${k === tab ? 'on' : ''}" data-tab="${k}">${n}${k === 'deals' && open ? ' ' + open : ''}</button>`).join('')}</div>${V[tab](d, ai)}`;
    const on = (sel, fn) => $$(sel, el).forEach(b => b.onclick = () => fn(b));
    on('[data-tab]', b => { tab = b.dataset.tab; if (location.hash !== '#/town') history.replaceState(null, '', '#/town'); render(el); });
    on('[data-job]', b => act(el, '/town/job', { job_id: b.dataset.job }, '직업을 골랐어요'));
    on('[data-trial]', b => act(el, '/gov/bills', { kind: 'trial', data: { fine_id: Number(b.dataset.trial) } }, '재판을 신청했어요'));
    on('[data-land]', b => pay(el, '땅 사기', '/town/land/' + b.dataset.land, {}, '땅을 샀어요', P(d.landPrice)));
    on('[data-build]', b => pay(el, '건물 짓기', `/town/land/${b.dataset.build}/build`, {}, '건물을 지었어요', P(d.landPrice)));
    on('#c-ok', () => pay(el, '회사 세우기', '/town/company', { name: $('#c-name', el).value, sector: $('#c-sector', el).value, description: $('#c-desc', el).value }, '회사를 세웠어요', P(d.foundCost)).then(loadMarket));
    on('[data-bid]', b => {
      const a = d.auctions.find(x => x.id === Number(b.dataset.bid));
      const m = modal(`<h3>${esc(a.title)}</h3><div class="field"><label>얼마에 살까요? (${P(a.min)}부터)</label><input class="input num" id="a-amt" inputmode="numeric" value="${a.min}"></div>
        <div class="btns"><button class="btn gray" data-close>취소</button><button class="btn" id="a-ok">입찰</button></div>`);
      $('#a-ok', m.el).onclick = () => { const amount = num($('#a-amt', m.el).value); m.close(); pay(el, '입찰하기', `/town/auction/${a.id}/bid`, { amount }, '입찰했어요', P(amount)); };
    });
    on('#new-auc', () => {
      const mine = d.land.filter(l => l.owner_id === state.me.user.id);
      const m = modal(`<h3>경매 열기</h3><div class="field"><label>무엇을 팔까요?</label><select class="input" id="a-land">${options([['', '직접 쓰기'], ...mine.map(l => [l.id, '땅: ' + l.name])])}</select></div>
        <div class="field"><label>이름 (직접 쓰기일 때)</label><input class="input" id="a-title" maxlength="40" placeholder="예: 설거지 한 번 해주기"></div>
        <div class="field"><label>시작 가격</label><input class="input num" id="a-price" inputmode="numeric"></div>
        <div class="field"><label>기간</label><select class="input" id="a-hours">${options([[1, '1시간'], [24, '하루'], [72, '3일']])}</select></div>
        <div class="btns"><button class="btn gray" data-close>취소</button><button class="btn" id="a-ok">열기</button></div>`);
      const v = id => $(id, m.el).value;
      $('#a-ok', m.el).onclick = () => { const body = { title: v('#a-title'), land_id: Number(v('#a-land')) || null, price: num(v('#a-price')), hours: Number(v('#a-hours')) }; m.close(); act(el, '/town/auction', body, '경매를 열었어요'); };
    });
    // ---------- AI 주민과 거래 ----------
    on('[data-sell]', b => {
      const l = d.land.find(x => x.id === Number(b.dataset.sell)), value = d.landPrice * (l.level + 1);
      const m = modal(`<h3>${esc(l.name)} 내놓기</h3><p class="small muted">이 땅의 값은 ${P(value)}예요. 싸게 부를수록 AI 주민이 빨리 사요. 땅값보다 많이 비싸면 아무도 안 사요. 3일 동안 안 팔리면 끝나요.</p>
        <div class="field"><label>얼마에 팔까요?</label><input class="input num" id="s-price" inputmode="numeric" value="${value}"></div>
        <div class="btns"><button class="btn gray" data-close>취소</button><button class="btn" id="s-ok">내놓기</button></div>`);
      $('#s-ok', m.el).onclick = () => { const price = num($('#s-price', m.el).value); m.close(); act(el, '/town/deals/sell', { land_id: l.id, price }, 'AI 주민에게 땅을 내놓았어요'); };
    });
    on('[data-scancel]', b => act(el, `/town/deals/sell/${b.dataset.scancel}/cancel`, {}, '그만 팔기로 했어요'));
    on('[data-crej]', b => act(el, `/town/deals/chat/${b.dataset.crej}/reject`, {}, '거래를 거절했어요'));
    on('[data-cacc]', b => { const c = ai.chat.find(x => x.id === Number(b.dataset.cacc)); pay(el, ({ buy_land: '땅 사기', borrow: '돈 빌리기', lend: '돈 빌려주기', gift: '돈 선물하기' })[c.kind] || '투자 받기', `/town/deals/chat/${c.id}/accept`, {}, '거래했어요', `${c.what} · ${c.ai} · ${P(c.price)}`); });
    on('[data-repay]', b => { const l = ai.loans.find(x => x.id === Number(b.dataset.repay)); pay(el, '빚 갚기', `/town/deals/loans/${l.id}/repay`, {}, '빌린 돈을 갚았어요', `${l.other}에게 ${P(l.left)}`); });
    on('[data-orej]', b => act(el, `/town/deals/offers/${b.dataset.orej}/reject`, {}, '제안을 거절했어요'));
    const offerOf = b => ai.offers.find(o => o.id === Number(b.dataset.oacc || b.dataset.octr));
    on('[data-oacc]', b => { const o = offerOf(b); pay(el, '땅 팔기', `/town/deals/offers/${o.id}/accept`, {}, `${o.land}을(를) 팔았어요`, `${o.land} → ${o.ai} · ${P(o.price)} 받아요`); });
    on('[data-octr]', b => {
      const o = offerOf(b);
      const m = modal(`<h3>흥정하기</h3><p class="small muted">${esc(o.ai)} (${esc(o.persona)})님이 ${esc(o.land)}을(를) ${P(o.price)}에 사고 싶대요. 땅값은 ${P(o.value)}예요. 흥정은 한 번만 할 수 있고, 너무 비싸게 부르면 거절해요.</p>
        <div class="field"><label>얼마를 받고 싶나요?</label><input class="input num" id="o-price" inputmode="numeric" value="${Math.round(Math.max(o.price, o.value) * 1.1 / 100) * 100}"></div>
        <div class="btns"><button class="btn gray" data-close>취소</button><button class="btn" id="o-ok">이 값 불러보기</button></div>`);
      $('#o-ok', m.el).onclick = async () => {
        const price = num($('#o-price', m.el).value); m.close();
        const r = await askPin('흥정하기', pin => post(`/town/deals/offers/${o.id}/counter`, { price, pin }), esc(`${o.land} · ${P(price)}`));
        if (r) toast(`🤖 ${o.ai}: ${r.say}`, r.status === 'deal' ? 'ok' : 'err');
        if (el.isConnected) await render(el);
      };
    });
    on('#new-job', () => {
      const m = modal(`<h3>새 직업 제안하기</h3><div class="field"><label>직업 이름</label><input class="input" id="j-name" maxlength="12"></div>
        <div class="field"><label>매주 월급</label><input class="input num" id="j-pay" inputmode="numeric"></div><p class="small muted">국회를 통과하면 생겨요.</p>
        <div class="btns"><button class="btn gray" data-close>취소</button><button class="btn" id="j-ok">제안</button></div>`);
      $('#j-ok', m.el).onclick = () => { const data = { name: $('#j-name', m.el).value, salary: num($('#j-pay', m.el).value) }; m.close(); act(el, '/gov/bills', { kind: 'job', data }, '제안을 냈어요'); };
    });
  }
  page('town', { title: '마을', tab: 'more', render });
})();
