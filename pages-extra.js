// pages-extra.js : 랭킹 · 소비 분석 · 결제 요청
(() => {
  const { $, $$, esc, P, signP, pct, cls, ago, debounce, state, get, post, toast, modal, askPin, page, go, loadMe } = window.Paylo;
  const myId = () => state.me?.user?.id;
  const kstMonth = (t = Date.now()) => new Date(t + 9 * 3600e3).toISOString().slice(0, 7);

  // ================= 랭킹 =================
  let rankSort = 'total';
  let rankData = null, rankBots = new Set(); // rankBots: AI 주민 id (대화하기 버튼)
  let rankShow = 50; // 주민이 많아서 50명씩 보여 줌
  const MEDAL = ['🥇', '🥈', '🥉'];

  function renderRanking(el) {
    const rows = [...rankData].sort(rankSort === 'pct'
      ? (a, b) => (b.stock_pct - a.stock_pct) || (b.stock_profit - a.stock_profit) || (b.total - a.total)
      : (a, b) => b.total - a.total).map((r, i) => ({ ...r, rank: i + 1 }));
    const me = rows.find(r => r.id === myId());
    const metric = r => rankSort === 'pct'
      ? `<div class="amt num ${cls(r.stock_pct)}">${pct(r.stock_pct)}</div><div class="tiny num ${cls(r.stock_profit)}" style="text-align:right">${signP(r.stock_profit)}</div>`
      : `<div class="amt num">${P(r.total)}</div><div class="tiny num ${cls(r.stock_profit)}" style="text-align:right">투자 ${signP(r.stock_profit)} (${pct(r.stock_pct)})</div>`;
    const top = rows.slice(0, 3);
    // 시상대 순서: 2위 · 1위 · 3위
    const podium = [top[1], top[0], top[2]].map((r, i) => {
      if (!r) return '<div style="flex:1"></div>';
      const h = [62, 84, 48][i];
      return `<div style="flex:1;text-align:center;min-width:0">
        <div style="font-size:${r.rank === 1 ? 34 : 28}px">${MEDAL[r.rank - 1]}</div>
        <div class="ellipsis" style="font-weight:700;font-size:14px;margin-top:2px">${esc(r.name)}${r.id === myId() ? ' <span class="tiny" style="color:var(--brand)">(나)</span>' : ''}</div>
        <div class="tiny muted">${esc(r.masked)}</div>
        <div class="tiny num ${rankSort === 'pct' ? cls(r.stock_pct) : ''}" style="font-weight:700;margin:3px 0 6px">${rankSort === 'pct' ? pct(r.stock_pct) : P(r.total)}</div>
        <div class="rank-${r.rank}" style="height:${h}px;border-radius:12px 12px 0 0;background:${r.id === myId() ? 'var(--brand-soft)' : '#eef0f4'};display:grid;place-items:center;font-weight:900;font-size:22px">${r.rank}</div>
      </div>`;
    }).join('');

    el.innerHTML = `<h1 class="title">🏆 랭킹</h1>
      ${me ? `<div class="card row between" style="background:linear-gradient(135deg,var(--brand),var(--brand-2));color:#fff">
        <div><div class="small" style="opacity:.85">내 순위</div><div style="font-size:26px;font-weight:800">${me.rank}위 <span style="font-size:14px;opacity:.85">/ ${rows.length}명</span></div></div>
        <div class="right"><div class="small" style="opacity:.85">${rankSort === 'pct' ? '투자 수익률' : '총자산'}</div><div class="num" style="font-size:18px;font-weight:800">${rankSort === 'pct' ? pct(me.stock_pct) : P(me.total)}</div></div>
      </div>` : ''}
      <div class="seg" style="margin:14px 0 12px"><button data-sort="total" class="${rankSort === 'total' ? 'on' : ''}">총자산</button><button data-sort="pct" class="${rankSort === 'pct' ? 'on' : ''}">투자 수익률</button></div>
      ${rows.length ? `<div class="card" style="padding:16px 12px 0"><div class="row" style="align-items:flex-end;gap:8px">${podium}</div></div>
      <h2 class="sec">전체 순위 <span class="tiny muted" style="font-weight:500">${rankSort === 'pct' ? '보유 주식 수익률 기준' : '예금·적금·주식·땅 포함, 대출 제외'}</span></h2>
      <div class="list">${rows.slice(0, rankShow).map(r => `<div class="item ${r.id === myId() ? 'me-row' : ''}" style="cursor:default">
          <div class="rank-no ${r.rank <= 3 ? 'rank-' + r.rank : ''}">${r.rank <= 3 ? MEDAL[r.rank - 1] : r.rank}</div>
          <div class="grow"><div class="t ellipsis">${esc(r.name)} <span class="tiny muted" style="font-weight:500">${esc(r.masked)}</span>${r.id === myId() ? ' <span class="tiny" style="color:var(--brand)">나</span>' : ''}</div>
            ${r.titles?.length ? `<div class="tiny" style="color:var(--brand)">${r.titles.map(esc).join(' ')}</div>` : ''}<div class="s">${rankSort === 'pct' ? `총자산 ${P(r.total)}` : `주식 ${P(r.stocks)}`}</div></div>
          ${rankBots.has(r.id) ? `<a class="btn sm ghost" href="#/chat/${r.id}" title="대화하기" style="flex:none">💬</a>` : ''}<div>${metric(r)}</div>
        </div>`).join('')}</div>
      ${rows.length > rankShow ? `<button class="btn ghost" id="rank-more" style="width:100%;margin-top:10px">더 보기 (${rankShow}명 / ${rows.length}명)</button>` : ''}` : '<div class="empty">아직 순위에 오른 사람이 없어요</div>'}`;
    $$('[data-sort]', el).forEach(b => b.onclick = () => { rankSort = b.dataset.sort; renderRanking(el); });
    const more = $('#rank-more', el);
    if (more) more.onclick = () => { rankShow += 50; renderRanking(el); };
  }

  page('ranking', {
    title: '랭킹', tab: 'more',
    async render(el) {
      el.innerHTML = '<div class="empty">불러오는 중이에요…</div>';
      [rankData, rankBots] = await Promise.all([get('/ranking'), get('/chat/bots').then(b => new Set(b.map(x => x.id))).catch(() => new Set())]);
      rankShow = 50;
      renderRanking(el);
    },
  });

  // ================= 소비 분석 =================
  const CAT_ICON = { transfer_out: '💸', transfer_in: '💰', interest: '🌱', product_open: '🏦', product_pay: '🐷', product_mature: '🎉', product_close: '✂️',
    loan: '📄', loan_repay: '✅', stock_buy: '📈', stock_sell: '📉', attendance: '📅', admin_grant: '🎁' };
  const shiftMonth = (m, d) => { let [y, mo] = m.split('-').map(Number); mo += d; while (mo < 1) { mo += 12; y--; } while (mo > 12) { mo -= 12; y++; } return `${y}-${String(mo).padStart(2, '0')}`; };
  // 받침 여부에 따라 '이에요' / '예요'
  const ieyo = w => { const c = String(w).charCodeAt(String(w).length - 1); return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? '이에요' : '예요'; };
  const monthLabel = m => { const [y, mo] = m.split('-').map(Number); return `${y}년 ${mo}월`; };

  function drawDaily(canvas, month, daily) {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    canvas.width = w * dpr; canvas.height = h * dpr;
    const c = canvas.getContext('2d'); c.scale(dpr, dpr); c.clearRect(0, 0, w, h);
    const [y, mo] = month.split('-').map(Number);
    const days = new Date(y, mo, 0).getDate();
    const map = {}; for (const d of daily) map[Number(d.day.slice(8))] = d;
    const max = Math.max(1, ...daily.map(d => Math.max(d.in, d.out)));
    const padL = 2, padR = 2, padT = 14, padB = 18;
    const slot = (w - padL - padR) / days, bw = Math.max(1, Math.min(6, slot / 2 - 1));
    const base = h - padB, H = base - padT;
    c.strokeStyle = '#e7eaf0'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, base + .5); c.lineTo(w, base + .5); c.stroke();
    c.font = '10px sans-serif'; c.textAlign = 'center'; c.fillStyle = '#9aa2b1';
    for (let d = 1; d <= days; d++) {
      const cx = padL + slot * (d - 0.5);
      const v = map[d];
      if (v) {
        const hi = v.in / max * H, ho = v.out / max * H;
        c.fillStyle = '#e5383b'; if (hi) c.fillRect(cx - bw - .5, base - Math.max(1.5, hi), bw, Math.max(1.5, hi));
        c.fillStyle = '#2f6bff'; if (ho) c.fillRect(cx + .5, base - Math.max(1.5, ho), bw, Math.max(1.5, ho));
      }
      if (d === 1 || d % 5 === 0) { c.fillStyle = '#9aa2b1'; c.fillText(String(d), cx, h - 4); }
    }
    c.textAlign = 'left'; c.fillStyle = '#9aa2b1'; c.fillText('최대 ' + P(max), padL, 10);
  }

  page('analysis', {
    title: '소비 분석', tab: 'more',
    async render(el, [m]) {
      const cur = kstMonth();
      let month = /^\d{4}-\d{2}$/.test(m || '') ? m : cur;
      if (month > cur) month = cur;
      el.innerHTML = '<div class="empty">분석하는 중이에요…</div>';
      const a = await get('/analysis?month=' + encodeURIComponent(month));
      const cats = a.categories || [];
      const maxCat = Math.max(1, ...cats.map(c => Math.max(c.in, c.out)));
      const outs = cats.filter(c => c.out > 0).sort((x, y) => y.out - x.out);
      const ins = cats.filter(c => c.in > 0).sort((x, y) => y.in - x.in);
      const isCur = month === cur;
      const when = isCur ? '이번 달' : monthLabel(month);
      const insights = [];
      if (outs[0]) insights.push(`${when}에 가장 많이 쓴 곳은 '${esc(outs[0].name)}'${ieyo(outs[0].name)} (${P(outs[0].out)})`);
      if (ins[0]) insights.push(`가장 많이 들어온 건 '${esc(ins[0].name)}'${ieyo(ins[0].name)} (${P(ins[0].in)})`);
      if (a.income || a.spend) insights.push(a.net >= 0 ? `들어온 돈이 나간 돈보다 ${P(a.net)} 많아요. 잘하고 있어요! 👏` : `나간 돈이 들어온 돈보다 ${P(-a.net)} 많아요. 조금 아껴 볼까요?`);
      const busiest = (a.daily || []).reduce((b, d) => (!b || d.out > b.out ? d : b), null);
      if (busiest && busiest.out > 0) insights.push(`가장 많이 쓴 날은 ${Number(busiest.day.slice(5, 7))}월 ${Number(busiest.day.slice(8))}일이에요 (${P(busiest.out)})`);
      const hasData = cats.length > 0;

      el.innerHTML = `<h1 class="title">📊 소비 분석</h1>
        <div class="card row between" style="padding:10px 12px">
          <button class="btn gray sm" id="m-prev" aria-label="이전 달">◀</button>
          <div style="font-weight:800;font-size:17px">${monthLabel(month)}</div>
          <button class="btn gray sm" id="m-next" aria-label="다음 달" ${isCur ? 'disabled' : ''}>▶</button>
        </div>
        ${hasData ? `
        <div class="stats" style="grid-template-columns:1fr 1fr 1fr">
          <div class="stat"><div class="k">들어온 돈</div><div class="v num up">${P(a.income)}</div></div>
          <div class="stat"><div class="k">나간 돈</div><div class="v num down">${P(a.spend)}</div></div>
          <div class="stat"><div class="k">순변화</div><div class="v num ${cls(a.net)}">${signP(a.net)}</div></div>
        </div>
        <div class="card" style="margin-top:12px;background:var(--brand-soft)">${insights.map(t => `<div class="small" style="line-height:1.7">💡 ${t}</div>`).join('')}</div>
        <h2 class="sec">항목별 <span class="tiny muted" style="font-weight:500"><span class="up">■</span> 들어옴 <span class="down">■</span> 나감</span></h2>
        <div class="card">${cats.map(c => `<div class="bar-row">
            <div class="ellipsis" title="${esc(c.name)}">${CAT_ICON[c.kind] || '•'} ${esc(c.name)}</div>
            <div>${c.in ? `<div class="bar" style="margin:2px 0"><i class="in" style="width:${(c.in / maxCat * 100).toFixed(1)}%"></i></div>` : ''}${c.out ? `<div class="bar" style="margin:2px 0"><i class="out" style="width:${(c.out / maxCat * 100).toFixed(1)}%"></i></div>` : ''}</div>
            <div class="right num" style="min-width:76px">${c.in ? `<div class="up" style="font-weight:700">+${P(c.in)}</div>` : ''}${c.out ? `<div class="down" style="font-weight:700">-${P(c.out)}</div>` : ''}<div class="tiny faint">${c.count}건</div></div>
          </div>`).join('')}</div>
        <h2 class="sec">날짜별 <span class="tiny muted" style="font-weight:500"><span class="up">■</span> 들어옴 <span class="down">■</span> 나감</span></h2>
        <div class="chart-box"><canvas id="daily-chart" style="height:160px"></canvas></div>`
        : `<div class="card" style="margin-top:12px"><div class="empty">📭 ${when}에는 돈이 오간 기록이 없어요<br><span class="tiny">송금하거나 저축·투자를 하면 여기에 정리돼요</span></div></div>`}`;

      $('#m-prev', el).onclick = () => go('/analysis/' + shiftMonth(month, -1));
      $('#m-next', el).onclick = () => { if (!isCur) go('/analysis/' + shiftMonth(month, 1)); };
      const cv = $('#daily-chart', el);
      if (cv) {
        const draw = () => drawDaily(cv, month, a.daily || []);
        draw();
        const onResize = debounce(() => { if (cv.isConnected) draw(); else window.removeEventListener('resize', onResize); }, 150);
        window.addEventListener('resize', onResize);
      }
    },
  });

  // ================= 결제 요청 =================
  let reqTab = 'in';
  let reqEl = null;
  const STATUS = { pending: ['기다리는 중', 'var(--warn)'], accepted: ['수락됨', 'var(--ok)'], declined: ['거절됨', 'var(--up)'], canceled: ['취소됨', 'var(--faint)'] };
  const statusTag = s => { const [t, c] = STATUS[s] || [s, 'var(--sub)']; return `<span class="tag" style="color:${c}">${t}</span>`; };
  const memoHtml = m => m ? ` · “${esc(m)}”` : '';

  async function loadRequests(el) {
    const data = await get('/requests');
    if (!el.isConnected) return;
    const pin = data.incoming.filter(r => r.status === 'pending');
    const pout = data.outgoing.filter(r => r.status === 'pending');
    const histIn = data.incoming.filter(r => r.status !== 'pending');
    const histOut = data.outgoing.filter(r => r.status !== 'pending');

    const inHtml = `${pin.length ? pin.map(r => `<div class="card" style="border-left:4px solid var(--brand)">
          <div style="font-weight:700;font-size:16px;line-height:1.5">${esc(r.requester_name)}님이 <span class="num" style="color:var(--brand)">${P(r.amount)}</span>를 요청했어요</div>
          <div class="small muted" style="margin:4px 0 12px">${ago(r.created_at)}${memoHtml(r.memo)}</div>
          <div class="btns"><button class="btn gray" data-decline="${r.id}">거절</button><button class="btn" data-accept="${r.id}">보내기</button></div>
        </div>`).join('') : '<div class="card"><div class="empty">🙌 받은 요청이 없어요</div></div>'}
      ${histIn.length ? `<h2 class="sec">지난 요청</h2><div class="list">${histIn.map(r => `<div class="item" style="cursor:default;opacity:.75">
          <div class="ico" style="background:#eef0f4">📨</div>
          <div class="grow"><div class="t ellipsis">${esc(r.requester_name)}님의 요청</div><div class="s">${ago(r.done_at || r.created_at)}${memoHtml(r.memo)}</div></div>
          <div class="right"><div class="amt num">${P(r.amount)}</div>${statusTag(r.status)}</div></div>`).join('')}</div>` : ''}`;

    const outHtml = `${pout.length ? `<div class="list">${pout.map(r => `<div class="item" style="cursor:default">
          <div class="ico">⏳</div>
          <div class="grow"><div class="t ellipsis">${esc(r.payer_name)}님에게 요청</div><div class="s">${ago(r.created_at)}${memoHtml(r.memo)}</div></div>
          <div class="right"><div class="amt num">${P(r.amount)}</div><button class="btn gray sm" style="margin-top:4px;padding:5px 10px" data-cancel="${r.id}">취소</button></div></div>`).join('')}</div>`
        : '<div class="card"><div class="empty">기다리는 요청이 없어요</div></div>'}
      ${histOut.length ? `<h2 class="sec">지난 요청</h2><div class="list">${histOut.map(r => `<div class="item" style="cursor:default;opacity:.75">
          <div class="ico" style="background:#eef0f4">📤</div>
          <div class="grow"><div class="t ellipsis">${esc(r.payer_name)}님에게</div><div class="s">${ago(r.done_at || r.created_at)}${memoHtml(r.memo)}</div></div>
          <div class="right"><div class="amt num">${P(r.amount)}</div>${statusTag(r.status)}</div></div>`).join('')}</div>` : ''}`;

    el.innerHTML = `<h1 class="title row between">🧾 결제 요청 <button class="btn sm" id="new-req">+ 새 요청</button></h1>
      <div class="seg" style="margin-bottom:12px">
        <button data-tab="in" class="${reqTab === 'in' ? 'on' : ''}">받은 요청${pin.length ? ` <span class="up">${pin.length}</span>` : ''}</button>
        <button data-tab="out" class="${reqTab === 'out' ? 'on' : ''}">보낸 요청${pout.length ? ` <span class="muted">${pout.length}</span>` : ''}</button>
      </div>
      <div id="req-body">${reqTab === 'in' ? inHtml : outHtml}</div>`;

    $$('[data-tab]', el).forEach(b => b.onclick = () => { reqTab = b.dataset.tab; loadRequests(el); });
    $('#new-req', el).onclick = () => openNewRequest(el);
    const find = id => data.incoming.concat(data.outgoing).find(r => r.id === Number(id));
    $$('[data-accept]', el).forEach(b => b.onclick = async () => {
      const r = find(b.dataset.accept);
      const ok = await askPin('결제하기', pin => post(`/requests/${r.id}/accept`, { pin }), `${esc(r.requester_name)}님에게 ${P(r.amount)}`);
      if (ok) { toast(`${r.requester_name}님에게 ${P(r.amount)}를 보냈어요`, 'ok'); await refresh(el); }
    });
    $$('[data-decline]', el).forEach(b => b.onclick = () => act(el, b, `/requests/${b.dataset.decline}/decline`, '요청을 거절했어요'));
    $$('[data-cancel]', el).forEach(b => b.onclick = () => act(el, b, `/requests/${b.dataset.cancel}/cancel`, '요청을 취소했어요'));
  }

  async function act(el, btn, url, msg) {
    btn.disabled = true;
    try { await post(url); toast(msg); }
    catch (e) { toast(e.message, 'err'); }
    await refresh(el);
  }
  async function refresh(el) { await loadMe(); await loadRequests(el); }

  function openNewRequest(el) {
    let dutch = false, includeMe = true;
    let picked = []; // [{id,name,masked}]
    let results = [];
    const m = modal(`<h3>새 결제 요청</h3>
      <div class="seg" style="margin-bottom:14px"><button data-mode="one" class="on">한 명에게</button><button data-mode="dutch">👥 더치페이</button></div>
      <div class="field"><label id="who-label">누구에게 요청할까요?</label>
        <input class="input" id="rq-q" placeholder="이름 또는 계좌번호 5자리" autocomplete="off">
        <div id="rq-picked" class="chips wrap" style="margin-top:8px;flex-wrap:wrap"></div>
        <div id="rq-results" class="list" style="margin-top:8px;max-height:220px;overflow-y:auto;box-shadow:none;border:1px solid var(--line)" hidden></div>
      </div>
      <div class="field"><label id="amt-label">금액</label>
        <input class="input big num" id="rq-amt" inputmode="numeric" placeholder="0" autocomplete="off">
        <div class="chips" style="margin-top:8px">${[1000, 5000, 10000].map(v => `<button class="chip" data-add="${v}">+${v.toLocaleString('ko-KR')}</button>`).join('')}<button class="chip" data-add="0">지우기</button></div>
        <div id="split-box" class="hint" hidden></div>
      </div>
      <div class="field"><label>메모 (선택)</label><input class="input" id="rq-memo" maxlength="40" placeholder="예: 떡볶이 값"></div>
      <div class="btns"><button class="btn gray" data-close>닫기</button><button class="btn" id="rq-send" disabled>요청 보내기</button></div>`);
    const E = s => $(s, m.el);
    const q = E('#rq-q'), amt = E('#rq-amt'), send = E('#rq-send');
    const amount = () => Number(String(amt.value).replace(/[^\d]/g, '')) || 0;
    const split = () => {
      const n = picked.length + (includeMe ? 1 : 0);
      const per = n ? Math.floor(amount() / n) : 0;
      return { per, mine: amount() - per * picked.length, n };
    };

    function paint() {
      E('#who-label').textContent = dutch ? '함께한 사람을 모두 골라 주세요' : '누구에게 요청할까요?';
      E('#amt-label').textContent = dutch ? '총 금액' : '금액';
      E('#rq-picked').innerHTML = picked.map(p => `<span class="chip on" style="cursor:default">${esc(p.name)} <span style="opacity:.7">${esc(p.masked)}</span> <b data-unpick="${p.id}" style="cursor:pointer;margin-left:4px">✕</b></span>`).join('');
      const box = E('#split-box');
      if (dutch) {
        box.hidden = false;
        const s = split();
        box.innerHTML = `<label class="row" style="gap:6px;margin-bottom:4px;cursor:pointer"><input type="checkbox" id="rq-me" ${includeMe ? 'checked' : ''}> 나도 나눠 내기</label>`
          + (picked.length && amount()
            ? `${s.n}명이 나누면 1인당 <b class="num">${P(s.per)}</b>씩이에요. ${includeMe || s.mine ? `내 몫은 <b class="num">${P(s.mine)}</b>${s.mine !== s.per && includeMe ? ' (나머지는 내가 낼게요)' : ''}` : ''}`
            : '사람과 총 금액을 입력하면 똑같이 나눠 드려요');
        E('#rq-me').onchange = e => { includeMe = e.target.checked; paint(); };
      } else box.hidden = true;
      const ok = picked.length > 0 && amount() > 0 && (!dutch || split().per > 0);
      send.disabled = !ok;
      send.textContent = dutch && picked.length > 1 ? `${picked.length}명에게 요청 보내기` : '요청 보내기';
      paintResults();
    }
    function paintResults() {
      const box = E('#rq-results');
      if (!q.value.trim()) { box.hidden = true; return; }
      box.hidden = false;
      box.innerHTML = results.length ? results.map(u => {
        const on = picked.some(p => p.id === u.id);
        return `<div class="item" data-pick="${u.id}" style="padding:10px 12px">
          <div class="ico" style="width:32px;height:32px;font-size:15px">👤</div>
          <div class="grow"><div class="t">${esc(u.name)} <span class="tiny muted" style="font-weight:500">${esc(u.masked)}</span></div></div>
          <div style="color:var(--brand);font-weight:700">${on ? '✓' : ''}</div></div>`;
      }).join('') : '<div class="empty" style="padding:14px">찾는 사람이 없어요</div>';
    }
    const doSearch = debounce(async () => {
      const v = q.value.trim();
      if (!v) { results = []; paintResults(); return; }
      try { const r = await get('/users/search?q=' + encodeURIComponent(v)); if (q.value.trim() === v) { results = r; paintResults(); } }
      catch (e) { toast(e.message, 'err'); }
    }, 250);
    q.oninput = doSearch;

    m.el.addEventListener('click', e => {
      const mode = e.target.closest('[data-mode]');
      if (mode) {
        dutch = mode.dataset.mode === 'dutch';
        $$('[data-mode]', m.el).forEach(b => b.classList.toggle('on', b === mode));
        if (!dutch && picked.length > 1) picked = picked.slice(0, 1);
        paint(); return;
      }
      const pick = e.target.closest('[data-pick]');
      if (pick) {
        const u = results.find(x => x.id === Number(pick.dataset.pick));
        if (!u) return;
        if (dutch) {
          picked = picked.some(p => p.id === u.id) ? picked.filter(p => p.id !== u.id) : [...picked, u];
        } else { picked = [u]; q.value = ''; results = []; }
        paint(); return;
      }
      const un = e.target.closest('[data-unpick]');
      if (un) { picked = picked.filter(p => p.id !== Number(un.dataset.unpick)); paint(); return; }
      const add = e.target.closest('[data-add]');
      if (add) {
        const v = Number(add.dataset.add);
        amt.value = v ? (amount() + v).toLocaleString('ko-KR') : '';
        paint();
      }
    });
    amt.oninput = () => { const v = amount(); amt.value = v ? v.toLocaleString('ko-KR') : ''; paint(); };

    send.onclick = async () => {
      if (send.disabled) return;
      const memo = E('#rq-memo').value.trim().slice(0, 40);
      send.disabled = true;
      const per = dutch ? split().per : amount();
      const okNames = [], fail = [];
      for (const p of picked) {
        try { await post('/requests', { to_id: p.id, amount: per, memo: memo || (dutch ? '더치페이' : '') }); okNames.push(p.name); }
        catch (e) { fail.push(`${p.name}: ${e.message}`); }
      }
      if (okNames.length) {
        toast(dutch ? `${okNames.length}명에게 ${P(per)}씩 요청했어요` : `${okNames[0]}님에게 ${P(per)}를 요청했어요`, 'ok');
      }
      if (fail.length) toast('요청하지 못했어요 · ' + fail.join(', '), 'err');
      if (okNames.length || !fail.length) m.close(); else send.disabled = false;
      reqTab = 'out';
      if (el.isConnected) await refresh(el);
    };
    paint();
    setTimeout(() => q.focus(), 50);
  }

  page('requests', {
    title: '결제 요청', tab: 'more',
    async render(el) {
      reqEl = el;
      el.innerHTML = '<div class="empty">불러오는 중이에요…</div>';
      await loadRequests(el);
    },
    onMe() { if (reqEl && reqEl.isConnected) loadRequests(reqEl).catch(() => {}); },
  });
})();
