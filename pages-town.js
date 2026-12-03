// pages-town.js : 마을 (직업 · 경매 · 땅 · 내 회사 · 벌금)
(() => {
  const { $, $$, esc, P, dt, state, get, post, toast, modal, askPin, page, loadMarket } = window.Paylo;
  const TABS = { job: '💼 직업', auction: '🔨 경매', land: '🏠 땅', company: '🏢 회사', fine: '⚖️ 벌금' };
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
        !l.owner_id ? `<button class="btn sm" data-land="${l.id}">사기</button>` : l.owner_id === state.me.user.id && l.level < d.maxLevel ? `<button class="btn sm ghost" data-build="${l.id}">짓기</button>` : '')).join('')}</div>`,
    company: d => d.company ? `<div class="card"><b>${esc(d.company.name)}</b><p class="small muted">내가 세운 회사예요.</p><a class="btn" style="display:block;text-align:center" href="#/company/${d.company.id}">회사 보기</a></div>`
      : `<div class="card"><p class="small muted" style="margin-top:0">${P(d.foundCost)}로 회사를 세우면 내 주식 ${d.shares}주를 받고, 모두가 사고팔 수 있어요.</p>
        <div class="field"><label>회사 이름</label><input class="input" id="c-name" maxlength="20"></div>
        <div class="field"><label>분야</label><select class="input" id="c-sector">${options(Object.entries(state.market?.sectors || {}).map(([k, s]) => [k, s.name]))}</select></div>
        <div class="field"><label>소개</label><input class="input" id="c-desc" maxlength="150"></div><button class="btn" id="c-ok">회사 세우기</button></div>`,
    fine: d => `<p class="small muted">억울하면 재판을 신청하세요. 국회의원 5명이 찬성하면 돌려받아요.</p>
      <div class="list">${d.fines.map(f => item(esc(f.reason), `${P(f.amount)}${f.canceled ? ' · 취소됨' : f.paid < f.amount ? ` · ${P(f.amount - f.paid)} 남음` : ' · 냈어요'}`,
        f.canceled ? '' : `<button class="btn sm ghost" data-trial="${f.id}">재판</button>`)).join('') || '<div class="empty">벌금이 없어요 👏</div>'}</div>`,
  };

  async function render(el) {
    if (!state.market) await loadMarket().catch(() => {});
    const d = await get('/town');
    el.innerHTML = `<h1 class="title">🏘️ 마을</h1><div class="chips" style="margin-bottom:12px">${Object.entries(TABS).map(([k, n]) => `<button class="chip ${k === tab ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('')}</div>${V[tab](d)}`;
    const on = (sel, fn) => $$(sel, el).forEach(b => b.onclick = () => fn(b));
    on('[data-tab]', b => { tab = b.dataset.tab; render(el); });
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
    on('#new-job', () => {
      const m = modal(`<h3>새 직업 제안하기</h3><div class="field"><label>직업 이름</label><input class="input" id="j-name" maxlength="12"></div>
        <div class="field"><label>매주 월급</label><input class="input num" id="j-pay" inputmode="numeric"></div><p class="small muted">국회를 통과하면 생겨요.</p>
        <div class="btns"><button class="btn gray" data-close>취소</button><button class="btn" id="j-ok">제안</button></div>`);
      $('#j-ok', m.el).onclick = () => { const data = { name: $('#j-name', m.el).value, salary: num($('#j-pay', m.el).value) }; m.close(); act(el, '/gov/bills', { kind: 'job', data }, '제안을 냈어요'); };
    });
  }
  page('town', { title: '마을', tab: 'more', render });
})();
