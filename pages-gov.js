// pages-gov.js : 선거 · 국회 · 법안
(() => {
  const { $, $$, esc, dt, get, post, toast, modal, page } = window.Paylo;
  const ROLE = { president: '대통령', member: '국회의원' };
  const STATUS = { voting: '🗳️ 국회 투표 중', president: '✍️ 대통령 서명 기다림', admin: '📨 관리자 승인 기다림', passed: '✅ 시행됨', rejected: '❌ 통과 못 함', vetoed: '🚫 대통령이 거부함' };
  const KINDS = { policy: '세금 · 이자율 바꾸기', support: '전 국민 지원금', issue: '국고 돈 찍기', burn: '국고 돈 없애기', salary: '월급 바꾸기', impeach: '대통령 탄핵', feature: '새 기능 제안' };

  async function act(el, url, body, msg) {
    try { await post(url, body); toast(msg, 'ok'); } catch (e) { toast(e.message, 'err'); }
    if (el.isConnected) await render(el);
  }

  function electionHtml(g) {
    const e = g.election;
    if (!e) return `<p class="small muted">다음 선거: ${dt(g.next)}</p>`;
    const mine = role => e.voted.find(v => v.role === role)?.candidate_id;
    const row = c => {
      const on = mine(c.role) === c.user_id;
      return `<div class="item" style="cursor:default"><div class="grow"><div class="t">${esc(c.name)}</div>
        <div class="s">공약: ${esc(g.issues[c.issue])}${c.pledge ? ' · ' + esc(c.pledge) : ''}</div></div>
        ${e.phase === 'vote' ? `<button class="btn sm ${on ? '' : 'ghost'}" data-vote="${c.user_id}">${on ? '✓ 투표함' : '투표'}</button>` : ''}</div>`;
    };
    return `<div class="card"><b>🗳️ 선거 ${e.phase === 'register' ? '후보 등록 중' : '투표 중'}</b>
        <p class="small muted">${e.phase === 'register' ? `투표는 ${dt(e.voteFrom)}에 시작해요` : `${dt(e.end)}에 끝나요. 그 전에는 투표를 바꿀 수 있어요`}</p>
        ${e.phase === 'register' ? '<button class="btn" id="reg">후보로 나가기</button>' : ''}</div>
      ${e.roles.map(role => `<h2 class="sec">${ROLE[role]} 후보</h2>
        <div class="list">${e.candidates.filter(c => c.role === role).map(row).join('') || '<div class="empty">아직 후보가 없어요</div>'}</div>`).join('')}`;
  }

  function billHtml(g, b) {
    const vote = g.role === 'member' && b.status === 'voting', sign = g.role === 'president' && b.status === 'president';
    return `<div class="item" style="cursor:default;flex-wrap:wrap"><div class="grow"><div class="t">${esc(b.title)}</div>
      <div class="s">${STATUS[b.status]} · 찬성 ${b.yes} 반대 ${b.no} · ${esc(b.proposer)}</div></div>
      ${vote ? `<button class="btn sm ${b.mine === 1 ? '' : 'ghost'}" data-bill="${b.id}" data-yes="1">찬성</button><button class="btn sm ${b.mine === 0 ? 'red' : 'gray'}" data-bill="${b.id}">반대</button>` : ''}
      ${sign ? `<button class="btn sm" data-sign="${b.id}" data-yes="1">서명</button><button class="btn sm gray" data-sign="${b.id}">거부</button>` : ''}</div>`;
  }

  async function render(el) {
    const g = await get('/gov');
    el.innerHTML = `<h1 class="title">🏛️ 국회 · 선거</h1>
      ${g.role ? `<div class="warn-box">나는 지금 <b>${ROLE[g.role]}</b>이에요!</div>` : ''}
      ${electionHtml(g)}
      <h2 class="sec">지금 일하는 사람</h2>
      <div class="card">${g.president ? `<div>👑 대통령 <b>${esc(g.president.name)}</b> · 지지율 <b>${g.approval}%</b></div><div class="small muted">공약: ${esc(g.issues[g.president.issue] || '')}</div>` : '<div class="muted">아직 대통령이 없어요</div>'}
        <div class="small" style="margin-top:8px">${g.members.length ? '국회의원: ' + g.members.map(m => esc(m.name)).join(', ') : '아직 국회의원이 없어요'}</div></div>
      <h2 class="sec">법안 ${g.members.length ? '<button class="link" id="new">+ 제안하기</button>' : ''}</h2>
      <div class="list">${g.bills.map(b => billHtml(g, b)).join('') || '<div class="empty">아직 법안이 없어요</div>'}</div>
      <h2 class="sec">지금 세금 · 이자율</h2>
      <div class="card"><dl class="kv" style="margin:0">${g.policy.map(p => `<dt>${esc(p.name)}</dt><dd class="num">${esc(p.text)}</dd>`).join('')}</dl></div>`;

    $$('[data-vote]', el).forEach(b => b.onclick = () => act(el, '/gov/vote', { candidate_id: Number(b.dataset.vote) }, '투표했어요'));
    $$('[data-bill]', el).forEach(b => b.onclick = () => act(el, `/gov/bills/${b.dataset.bill}/vote`, { yes: !!b.dataset.yes }, '투표했어요'));
    $$('[data-sign]', el).forEach(b => b.onclick = () => act(el, `/gov/bills/${b.dataset.sign}/sign`, { yes: !!b.dataset.yes }, '결정했어요'));
    const reg = $('#reg', el), add = $('#new', el);
    if (reg) reg.onclick = () => openRegister(el, g);
    if (add) add.onclick = () => openPropose(el, g);
  }

  const options = pairs => pairs.map(([v, n]) => `<option value="${esc(v)}">${esc(n)}</option>`).join('');

  function openRegister(el, g) {
    const m = modal(`<h3>후보로 나가기</h3>
      <div class="field"><label>자리</label><select class="input" id="g-role">${options(g.election.roles.map(r => [r, ROLE[r]]))}</select></div>
      <div class="field"><label>공약</label><select class="input" id="g-issue">${options(Object.entries(g.issues))}</select></div>
      <div class="field"><label>한마디 (선택)</label><input class="input" id="g-pledge" maxlength="60"></div>
      <div class="btns"><button class="btn gray" data-close>취소</button><button class="btn" id="g-ok">등록</button></div>`);
    $('#g-ok', m.el).onclick = () => {
      const body = { role: $('#g-role', m.el).value, issue: $('#g-issue', m.el).value, pledge: $('#g-pledge', m.el).value };
      m.close();
      act(el, '/gov/register', body, '후보로 등록했어요');
    };
  }

  function openPropose(el, g) {
    const kinds = g.role === 'member' ? Object.entries(KINDS) : [['feature', KINDS.feature]];
    const m = modal(`<h3>제안하기</h3>
      <div class="field"><label>종류</label><select class="input" id="b-kind">${options(kinds)}</select></div><div id="b-body"></div>
      <div class="btns"><button class="btn gray" data-close>취소</button><button class="btn" id="b-ok">내기</button></div>`);
    const kind = $('#b-kind', m.el), val = id => ($(id, m.el)?.value ?? '').trim();
    const paint = () => {
      const k = kind.value;
      $('#b-body', m.el).innerHTML = k === 'policy'
        ? `<div class="field"><label>무엇을</label><select class="input" id="b-key">${options(g.policy.map(p => [p.key, `${p.name} (지금 ${p.text})`]))}</select></div>
           <div class="field"><label>얼마로 (% 또는 P, 숫자만)</label><input class="input" id="b-val" inputmode="decimal"></div>`
        : k === 'feature' ? '<div class="field"><label>어떤 기능이 있으면 좋을까요?</label><textarea class="input" id="b-text" maxlength="300"></textarea></div>'
        : k === 'salary' ? `<div class="field"><label>직업</label><select class="input" id="b-job">${options(g.jobs.map(j => [j.id, `${j.name} (지금 ${j.salary}P)`]))}</select></div><div class="field"><label>매주 월급 (P)</label><input class="input num" id="b-amt" inputmode="numeric"></div>`
        : k === 'impeach' ? '<p class="muted small">국회의원 6명이 찬성하면 대통령을 다시 뽑아요.</p>'
        : `<div class="field"><label>${k === 'support' ? '한 사람당 금액 (P)' : '금액 (P)'}</label><input class="input num" id="b-amt" inputmode="numeric"></div>`;
    };
    kind.onchange = paint;
    paint();
    $('#b-ok', m.el).onclick = () => {
      const k = kind.value;
      let data = { amount: Number(val('#b-amt').replace(/\D/g, '')) };
      if (k === 'salary') data.job_id = Number(val('#b-job'));
      if (k === 'feature') data = { text: val('#b-text') };
      if (k === 'policy') {
        const p = g.policy.find(x => x.key === val('#b-key')), n = Number(val('#b-val'));
        if (!val('#b-val') || !Number.isFinite(n)) return toast('숫자를 입력하세요', 'err');
        data = { key: p.key, value: p.unit === '%' ? n / 100 : n };
      }
      m.close();
      act(el, '/gov/bills', { kind: k, data }, '제안을 냈어요');
    };
  }

  page('gov', { title: '국회 · 선거', tab: 'more', render });
})();
