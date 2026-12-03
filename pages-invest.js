// pages-invest.js — 투자 · 회사 상세 · 뉴스(기사 코너)
(() => {
  const { $, $$, esc, P, signP, pct, cls, arrow, dt, day, ago, debounce, state, get, post, toast, modal, askPin, drawLine, page, go, loadMe, loadMarket, company, sectorLabel } = Paylo;

  // ---------- 공통 도우미 ----------
  const ensureMarket = async () => { if (!state.market) await loadMarket(); return state.market; };
  const MK = { PAYPI: '페이피', PAYDAQ: '페이닥' };
  const mkBadge = m => `<span class="mk ${esc(m)}">${MK[m] || esc(m)}</span>`;
  const volName = v => state.market?.volNames?.[v] || v;
  const dayCh = c => c.day_open ? (c.price - c.day_open) / c.day_open * 100 : 0;
  const chTxt = x => `${arrow(x)} ${Math.abs(x || 0).toFixed(2)}%`;
  // 1분 전 대비 변화 (P)
  const minDiff = c => c.prev != null ? c.price - c.prev : 0;
  const minTxt = c => { const d = minDiff(c); return '1분 ' + (d ? arrow(d) + Math.abs(d).toLocaleString() + 'P' : '-'); };
  const minHtml = c => `<div class="tiny num m1 ${cls(minDiff(c))}" style="text-align:right;opacity:.85">${minTxt(c)}</div>`;
  const profitTxt = (profit, p) => `${arrow(profit)} ${signP(profit)} (${pct(p)})`;
  const RANGES = [['10m', '10분'], ['1h', '1시간'], ['1d', '1일'], ['7d', '7일'], ['all', '전체']];
  const RANGE_MS = { '10m': 600000, '1h': 3600000, '1d': 86400000, '7d': 7 * 86400000, all: Infinity };
  const rangesHtml = cur => `<div class="ranges">${RANGES.map(([k, l]) => `<button class="chip ${k === cur ? 'on' : ''}" data-r="${k}">${l}</button>`).join('')}</div>`;
  const balance = () => state.me?.totals?.balance || 0;
  // 지수펀드: 가격은 소수 둘째 자리까지, 0.01주 단위로 거래
  const PX = c => c && c.fund ? Number(c.price).toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + 'P' : P(c.price);
  const qtyTxt = q => Number(q || 0).toLocaleString('ko-KR', { maximumFractionDigits: 2 });
  const parseQty = (v, c) => c && c.fund ? Math.floor((parseFloat(v) || 0) * 100 + 1e-6) / 100 : (parseInt(v, 10) || 0);
  function flash(el, dir) {
    if (!el || !dir) return;
    el.classList.remove('flash-up', 'flash-down'); void el.offsetWidth;
    el.classList.add(dir > 0 ? 'flash-up' : 'flash-down');
  }
  // 그래프에 틱 지점 추가 (기간 밖 오래된 점은 정리)
  function appendPoint(series, t, v, range) {
    if (!series) return;
    series.push([t, v]);
    const lim = RANGE_MS[range];
    if (lim !== Infinity) while (series.length > 2 && series[0][0] < t - lim) series.shift();
  }
  // 창 크기가 바뀌면 현재 화면의 그래프를 다시 그림
  let redraws = [];
  window.addEventListener('resize', debounce(() => { redraws = redraws.filter(f => f() !== false); }, 150));

  // ---------- 뉴스(기사) 도우미 ----------
  const newsCache = new Map();
  const remember = list => { for (const n of list) newsCache.set(n.id, n); return list; };
  const SCOPE = { company: '회사', sector: '분야', economy: '경제' };
  const isByline = s => /^[—–-]\s*/.test(s);
  function splitBody(body) {
    const ps = String(body || '').split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);
    let byline = '';
    if (ps.length > 1 && isByline(ps[ps.length - 1])) byline = ps.pop();
    return { ps, byline };
  }
  const preview = n => { const { ps } = splitBody(n.body); return ps[0] && ps[0] !== n.title ? ps[0] : ''; };
  // 관련 회사 (경제 뉴스는 서버가 목록을 비워 보냄)
  function relatedCos(n) {
    if (!n.related || !n.related.length) return [];
    return (n.related_ids || []).map(id => company(id)).filter(Boolean);
  }
  function newsTags(n, max = 3) {
    const cos = relatedCos(n);
    const tags = cos.slice(0, max).map(c => `<span class="tag link" data-co="${c.id}">${esc(c.name)}</span>`).join('');
    return tags + (cos.length > max ? `<span class="tag">외 ${cos.length - max}곳</span>` : '');
  }
  function newsItemHtml(n, { isNew = false, lead = false } = {}) {
    const pv = preview(n);
    return `<div class="news-item" data-nid="${n.id}">
      <div class="h" style="${lead ? 'font-size:18px;' : ''}">${isNew ? '<span class="new-dot" style="margin-right:6px;vertical-align:2px"></span>' : ''}${esc(n.title)}</div>
      ${pv ? `<div class="small" style="color:#4a5263;margin-top:4px;line-height:1.5;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(pv)}</div>` : ''}
      <div class="m"><span>${ago(n.t)}</span><span class="tag">${SCOPE[n.scope] || '뉴스'}</span>${n.scope === 'sector' && n.sector ? `<span class="tag">${esc(sectorLabel(n.sector))}</span>` : ''}${newsTags(n)}</div>
    </div>`;
  }
  // 기사 전체 보기 (모달)
  function openArticle(n) {
    if (!n) return;
    const { ps, byline } = splitBody(n.body);
    const cos = relatedCos(n);
    const m = modal(`<div class="row between" style="border-bottom:2px solid var(--ink);padding-bottom:8px;margin-bottom:14px">
        <b style="font-family:serif;font-size:15px">📰 Paylo 경제신문</b><button class="link small" data-close>닫기 ✕</button></div>
      <div class="row wrap" style="gap:6px"><span class="tag">${SCOPE[n.scope] || '뉴스'}</span>${n.sector ? `<span class="tag">${esc(sectorLabel(n.sector))}</span>` : ''}</div>
      <h2 style="font-size:21px;line-height:1.4;margin:10px 0 6px;letter-spacing:-.3px">${esc(n.title)}</h2>
      <div class="tiny faint" style="margin-bottom:14px">${dt(n.t)} · ${ago(n.t)}</div>
      ${ps.map(p => `<p style="font-size:15px;line-height:1.75;margin:0 0 12px;color:#2a3141">${esc(p)}</p>`).join('')}
      ${byline ? `<p class="small muted" style="margin:16px 0 0;text-align:right">${esc(byline)}</p>` : ''}
      ${cos.length ? `<div style="border-top:1px solid var(--line);margin-top:16px;padding-top:12px">
        <div class="tiny muted" style="margin-bottom:8px;font-weight:700">관련 회사</div>
        <div class="row wrap" style="gap:6px">${cos.map(c => `<button class="btn ghost sm" data-co="${c.id}">${esc(c.name)} ›</button>`).join('')}</div></div>` : ''}
      <p class="tiny faint" style="margin-top:14px;line-height:1.5">💡 기사가 주가에 좋을지 나쁠지는 직접 읽고 판단해 보세요.</p>`);
    m.el.addEventListener('click', e => {
      const b = e.target.closest('[data-co]'); if (!b) return;
      m.close(); go('/company/' + b.dataset.co);
    });
  }
  // 뉴스 목록 클릭 처리: 회사 태그 → 회사 화면, 그 외 → 기사 열기
  function bindNewsList(listEl) {
    if (!listEl) return;
    listEl.addEventListener('click', e => {
      const tag = e.target.closest('[data-co]');
      if (tag) { e.stopPropagation(); go('/company/' + tag.dataset.co); return; }
      const it = e.target.closest('.news-item'); if (!it) return;
      const dot = $('.new-dot', it); dot && dot.remove();
      openArticle(newsCache.get(Number(it.dataset.nid)));
    });
  }

  // =====================================================================
  // 투자 (#/invest)
  // =====================================================================
  const IV = { mk: 'all', sector: '', sort: 'base', open: false, pf: null, spark: {}, idxModal: null };

  function recalcPf(pf) {
    if (!pf) return;
    let value = 0;
    for (const it of pf.items) {
      const c = company(it.company_id); if (c) it.price = c.price;
      it.value = Math.round(it.price * it.qty); it.profit = it.value - it.cost; it.pct = it.cost ? it.profit / it.cost * 100 : 0;
      value += it.value;
    }
    pf.value = value; pf.profit = value - pf.cost; pf.pct = pf.cost ? pf.profit / pf.cost * 100 : 0;
  }
  function pfHtml(pf) {
    if (!pf) return `<div class="muted small">투자 정보를 불러오지 못했어요</div>`;
    const cash = `<div class="row between small" style="margin-top:10px"><span class="muted">투자할 수 있는 현금</span><b class="num">${P(balance())}</b></div>`;
    if (!pf.items.length) {
      return `<div class="muted small">내 투자</div>
        <div style="font-weight:700;margin:6px 0 2px">아직 가진 주식이 없어요</div>
        <div class="small muted" style="line-height:1.5">아래에서 마음에 드는 회사를 골라 첫 투자를 해 보세요! 🌱</div>
        ${pf.realized ? `<div class="row between small" style="margin-top:10px"><span class="muted">실현 손익</span><b class="num ${cls(pf.realized)}">${signP(pf.realized)}</b></div>` : ''}${cash}`;
    }
    return `<div class="row between"><span class="muted small">내 투자 · ${pf.items.length}종목</span><span class="tiny faint">${IV.open ? '접기 ▴' : '종목 보기 ▾'}</span></div>
      <div class="small muted" style="margin-top:6px">총 투자금 <span class="num">${P(pf.cost)}</span> → 평가금액</div>
      <div class="profit-big num" data-pf="value">${P(pf.value)}</div>
      <div class="num ${cls(pf.profit)}" style="font-weight:700">총 수익 ${profitTxt(pf.profit, pf.pct)}</div>
      <div class="row between small" style="margin-top:10px"><span class="muted">실현 손익 (판 주식)</span><b class="num ${cls(pf.realized)}">${signP(pf.realized)}</b></div>${cash}
      ${IV.open ? `<div style="margin:12px -16px -16px;border-top:1px solid var(--line)">${pf.items.map(it => `
        <div class="item co-row" data-id="${it.company_id}">
          <div class="grow"><div class="name ellipsis">${esc(it.name)}${mkBadge(it.market)}</div>
            <div class="meta num">${qtyTxt(it.qty)}주 · 평균 ${P(it.avg)} · 현재 ${PX(it)}</div></div>
          <div><div class="px num">${P(it.value)}</div><div class="ch num ${cls(it.profit)}">${signP(it.profit)} (${pct(it.pct)})</div></div>
        </div>`).join('')}</div>` : ''}`;
  }
  function paintPf() {
    const card = $('#pf-card'); if (!card) return;
    card.innerHTML = pfHtml(IV.pf);
  }

  function idxVals(code) {
    const m = state.market, v = m.indices?.[code] ?? 1000, o = m.indexOpen?.[code] || 1000;
    return { v, o, ch: (v - o) / o * 100 };
  }
  function paintIdx(code) {
    const box = $(`.idx[data-code="${code}"]`); if (!box) return;
    const { v, ch } = idxVals(code);
    $('[data-v]', box).textContent = v.toFixed(2);
    const c = $('[data-ch]', box); c.className = 'small num ' + cls(ch); c.textContent = chTxt(ch);
    drawLine($('canvas', box), IV.spark[code], { base: idxVals(code).o });
  }

  function filteredCos() {
    let list = state.market.companies.slice();
    if (IV.mk !== 'all') list = list.filter(c => c.market === IV.mk);
    if (IV.sector) list = list.filter(c => c.sector === IV.sector);
    if (IV.sort === 'up') list.sort((a, b) => dayCh(b) - dayCh(a));
    else if (IV.sort === 'down') list.sort((a, b) => dayCh(a) - dayCh(b));
    else if (IV.sort === 'price') list.sort((a, b) => b.price - a.price);
    return list;
  }
  function coRowHtml(c) {
    const ch = dayCh(c), held = IV.pf?.items.some(i => i.company_id === c.id);
    return `<div class="item co-row" data-id="${c.id}">
      <div class="grow"><div class="name ellipsis">${esc(c.name)}${mkBadge(c.market)}${held ? ' <span class="tag" style="margin-left:2px">보유</span>' : ''}</div>
        <div class="meta">${esc(sectorLabel(c.sector))} · 변동성 ${esc(volName(c.vol))}</div></div>
      <div><div class="px num">${PX(c)}</div><div class="ch num ${cls(ch)}">오늘 ${chTxt(ch)}</div>${minHtml(c)}</div>
    </div>`;
  }
  function paintCos() {
    const box = $('#co-list'); if (!box) return;
    const list = filteredCos();
    box.innerHTML = list.length ? list.map(coRowHtml).join('') : '<div class="empty">조건에 맞는 회사가 없어요</div>';
  }

  async function openIndex(code) {
    const name = MK[code];
    const IM = { code, range: '1d', pts: null, canvas: null, token: 0 };
    IV.idxModal = IM;
    const m = modal(`<div class="row between"><h3 style="margin:0">${name} 지수</h3><button class="link small" data-close>닫기 ✕</button></div>
      <p class="tiny muted" style="margin:6px 0 10px;line-height:1.5">${code === 'PAYPI' ? '페이피는 크고 안정적인 회사들이 모인 시장이에요 (코스피처럼).' : '페이닥은 작고 변동이 큰 회사들이 모인 시장이에요 (코스닥처럼).'} 기준값은 1,000이에요.</p>
      <div class="big-price num" id="im-v"></div><div class="small num" id="im-ch"></div>
      <div class="chart-box" style="box-shadow:none;padding:8px 0 0"><canvas id="im-canvas"></canvas>${rangesHtml('1d')}</div>
      <button class="btn" id="im-invest" style="margin-top:12px">📈 ${name} 지수펀드에 투자하기</button>`,
    { onClose: () => { if (IV.idxModal === IM) IV.idxModal = null; } });
    IM.canvas = $('#im-canvas', m.el);
    $('#im-invest', m.el).onclick = () => { const f = (state.market.funds || []).find(x => x.code === code); m.close(); if (f) go('/company/' + f.id); };
    IM.paint = () => {
      const { v, ch } = idxVals(code);
      const ve = $('#im-v', m.el), ce = $('#im-ch', m.el); if (!ve) return;
      ve.textContent = v.toFixed(2);
      ce.className = 'small num ' + cls(ch); ce.textContent = '오늘 ' + chTxt(ch);
      if (IM.pts) drawLine(IM.canvas, IM.pts, { base: IM.range === '1d' ? idxVals(code).o : IM.pts[0]?.[1], axis: true });
    };
    const load = async range => {
      IM.range = range; const tk = ++IM.token;
      $$('.ranges .chip', m.el).forEach(b => b.classList.toggle('on', b.dataset.r === range));
      try { const pts = await get(`/market/index/${code}/history?range=${range}`); if (tk !== IM.token) return; IM.pts = pts; IM.paint(); }
      catch (e) { toast(e.message, 'err'); }
    };
    $('.ranges', m.el).addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) load(b.dataset.r); });
    redraws.push(() => { if (!IM.canvas.isConnected) return false; IM.paint(); });
    IM.paint();
    load('1d');
  }

  page('invest', {
    title: '투자', tab: 'invest',
    async render(el) {
      await ensureMarket();
      const [pf, news, sp1, sp2] = await Promise.all([
        get('/portfolio').catch(() => null),
        get('/news?limit=3').catch(() => []),
        get('/market/index/PAYPI/history?range=1d').catch(() => []),
        get('/market/index/PAYDAQ/history?range=1d').catch(() => []),
      ]);
      IV.pf = pf; IV.spark = { PAYPI: sp1, PAYDAQ: sp2 }; remember(news);
      const m = state.market;
      el.innerHTML = `<h1 class="title">투자</h1>
        <div class="card" id="pf-card" style="cursor:pointer"></div>
        <h2 class="sec">시장 지수</h2>
        <div class="idx-cards">${['PAYPI', 'PAYDAQ'].map(code => `<div class="idx" data-code="${code}">
          <div class="n">${MK[code]} <span class="faint" style="font-weight:500">${code === 'PAYPI' ? '대형·안정' : '소형·변동 큼'}</span></div>
          <div class="v num" data-v></div><div class="small num" data-ch></div><canvas></canvas></div>`).join('')}</div>
        <h2 class="sec">📈 지수펀드</h2>
        <div class="list" id="fund-list">${(m.funds || []).map(coRowHtml).join('')}</div>
        <p class="tiny faint" style="line-height:1.55;margin:8px 2px 0">지수펀드는 페이피·페이닥 지수를 그대로 따라가요. 1주 가격 = 지수 값이라서, 회사 하나를 고르기 어려울 때 시장 전체에 나눠 투자할 수 있어요.</p>
        <p class="tiny faint" style="line-height:1.55;margin:10px 2px 0">모든 회사는 1,000P에서 시작했어요. 주가는 1분마다 움직이고, 뉴스는 5분마다 2~4개씩 나와요. 뉴스 효과는 약 3분에 걸쳐 천천히 반영되니 먼저 읽고 판단하면 유리해요!</p>
        <h2 class="sec">📰 최신 뉴스 <a href="#/news">기사 코너 ›</a></h2>
        <div class="list" id="inv-news">${news.length ? news.map(n => newsItemHtml(n)).join('') : '<div class="empty">아직 뉴스가 없어요</div>'}</div>
        <h2 class="sec">회사 목록</h2>
        <div class="seg" id="iv-mk">${[['all', '전체'], ['PAYPI', '페이피'], ['PAYDAQ', '페이닥']].map(([k, l]) => `<button data-k="${k}" class="${IV.mk === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="chips" id="iv-sec" style="margin-top:10px"><button class="chip ${IV.sector ? '' : 'on'}" data-k="">전체</button>${Object.entries(m.sectors).map(([k, s]) => `<button class="chip ${IV.sector === k ? 'on' : ''}" data-k="${k}">${s.emoji} ${esc(s.name)}</button>`).join('')}</div>
        <div class="chips" id="iv-sort" style="margin:8px 0 10px">${[['base', '기본'], ['up', '상승률'], ['down', '하락률'], ['price', '가격 높은순']].map(([k, l]) => `<button class="chip ${IV.sort === k ? 'on' : ''}" data-k="${k}" style="font-size:12px;padding:5px 10px">${l}</button>`).join('')}</div>
        <div class="list" id="co-list"></div>`;
      paintPf(); paintCos();
      ['PAYPI', 'PAYDAQ'].forEach(paintIdx);
      redraws.push(() => { if (!$('#co-list')) return false; ['PAYPI', 'PAYDAQ'].forEach(paintIdx); });

      $('#pf-card').addEventListener('click', e => {
        const row = e.target.closest('.co-row');
        if (row) { go('/company/' + row.dataset.id); return; }
        if (IV.pf && IV.pf.items.length) { IV.open = !IV.open; paintPf(); }
      });
      $$('.idx', el).forEach(b => b.addEventListener('click', () => openIndex(b.dataset.code)));
      bindNewsList($('#inv-news'));
      const segBind = (id, key, after) => $(id).addEventListener('click', e => {
        const b = e.target.closest('[data-k]'); if (!b) return;
        IV[key] = b.dataset.k;
        $$(id + ' [data-k]').forEach(x => x.classList.toggle('on', x === b));
        after();
      });
      segBind('#iv-mk', 'mk', paintCos); segBind('#iv-sec', 'sector', paintCos); segBind('#iv-sort', 'sort', paintCos);
      for (const id of ['#co-list', '#fund-list']) $(id).addEventListener('click', e => { const r = e.target.closest('.co-row'); if (r) go('/company/' + r.dataset.id); });
    },
    onTick(d) {
      for (const code of ['PAYPI', 'PAYDAQ']) {
        if (d.indices?.[code] != null) appendPoint(IV.spark[code], d.t, d.indices[code], '1d');
        paintIdx(code);
      }
      const IM = IV.idxModal;
      if (IM && IM.canvas?.isConnected && IM.pts && d.indices?.[IM.code] != null) { appendPoint(IM.pts, d.t, d.indices[IM.code], IM.range); IM.paint(); }
      for (const row of $$('#co-list .co-row, #fund-list .co-row')) {
        const c = company(row.dataset.id); if (!c) continue;
        const ch = dayCh(c);
        $('.px', row).textContent = PX(c);
        const ce = $('.ch', row); ce.className = 'ch num ' + cls(ch); ce.textContent = '오늘 ' + chTxt(ch);
        const me1 = $('.m1', row); if (me1) { me1.className = 'tiny num m1 ' + cls(minDiff(c)); me1.textContent = minTxt(c); }
        flash(row, c.price - (d.old?.[c.id] ?? c.price));
      }
      if (IV.pf && $('#pf-card')) {
        const before = IV.pf.value;
        recalcPf(IV.pf); paintPf();
        flash($('#pf-card [data-pf="value"]'), IV.pf.value - before);
      }
    },
    onNews(n) {
      remember([n]);
      const box = $('#inv-news'); if (!box) return;
      $('.empty', box)?.remove();
      box.insertAdjacentHTML('afterbegin', newsItemHtml(n, { isNew: true }));
      $$('.news-item', box).slice(3).forEach(x => x.remove());
    },
    onMe() { paintPf(); },
  });

  // =====================================================================
  // 회사 상세 (#/company/<id>)
  // =====================================================================
  const CV = { range: '1d', side: 'buy' };

  page('company', {
    title: '회사', tab: 'invest',
    async render(el, params) {
      await ensureMarket();
      const id = Number(params[0]);
      const c = company(id);
      if (!c) { el.innerHTML = `<div class="empty">회사를 찾을 수 없어요 😢<br><br><a class="link" href="#/invest">투자 화면으로</a></div>`; return; }
      document.title = c.name + ' · Paylo';
      const S = CV.s = { id, pts: null, token: 0, hold: null, trades: [], realized: 0 };

      el.innerHTML = `<button class="link small" id="co-back" style="color:var(--sub)">‹ 뒤로</button>
        <div style="margin-top:10px" class="small muted">${esc(sectorLabel(c.sector))} ${mkBadge(c.market)}</div>
        <h1 class="title" style="margin:4px 2px 6px">${esc(c.name)}</h1>
        ${c.description ? `<p class="small muted" style="margin:0 2px 10px;line-height:1.55">${esc(c.description)}</p>` : ''}
        <div class="big-price num" id="co-px"></div>
        <div class="small num" id="co-ch" style="font-weight:600"></div>
        <div class="chart-box"><canvas id="co-chart"></canvas>
          <div class="tiny muted center num" id="co-rch" style="margin-top:4px"></div>${rangesHtml(CV.range)}</div>
        <div id="co-hold"></div>
        <h2 class="sec">주문하기</h2>
        <div class="card" id="co-trade"></div>
        <h2 class="sec">내 매수·매도 기록</h2>
        <div class="list" id="co-trades"></div>
        <h2 class="sec">회사 정보</h2>
        <div class="card"><dl class="kv" id="co-info" style="margin:0"></dl></div>
        <h2 class="sec">관련 뉴스 <a href="#/news">기사 코너 ›</a></h2>
        <div class="list" id="co-news"><div class="empty">불러오는 중…</div></div>`;

      $('#co-back').onclick = () => go('/invest');
      paintPrice(c);
      paintInfo(c);
      buildTrade(c);

      $('.chart-box .ranges').addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) loadChart(c, b.dataset.r); });
      redraws.push(() => { if (CV.s !== S || !$('#co-chart')) return false; drawChart(c); });
      bindNewsList($('#co-news'));

      await Promise.all([
        loadChart(c, CV.range),
        loadMine(c),
        get(`/news?company=${id}&limit=10`).then(list => {
          const box = $('#co-news'); if (!box || CV.s !== S) return;
          remember(list);
          box.innerHTML = list.length ? list.map(n => newsItemHtml(n)).join('') : '<div class="empty">아직 관련 뉴스가 없어요</div>';
        }).catch(() => { const box = $('#co-news'); if (box) box.innerHTML = '<div class="empty">뉴스를 불러오지 못했어요</div>'; }),
      ]);
    },
    onTick(d) {
      const S = CV.s; if (!S || !$('#co-px')) return;
      const c = company(S.id); if (!c) return;
      const old = d.old?.[c.id] ?? c.price;
      paintPrice(c); flash($('#co-px'), c.price - old);
      if (S.pts && d.prices?.[c.id] != null) { appendPoint(S.pts, d.t, c.price, CV.range); drawChart(c); }
      paintHold(c); paintInfo(c); updateSum(c);
    },
    onNews(n) {
      remember([n]);
      const S = CV.s, box = $('#co-news'); if (!S || !box) return;
      const c = company(S.id); if (!c) return;
      const rel = n.company_id === c.id || n.scope === 'economy' || (n.scope === 'sector' && n.sector === c.sector) || String(n.title).includes(c.name);
      if (!rel) return;
      $('.empty', box)?.remove();
      box.insertAdjacentHTML('afterbegin', newsItemHtml(n, { isNew: true }));
    },
    onMe() { const S = CV.s; const c = S && company(S.id); if (c && $('#co-trade')) updateSum(c); },
  });

  function paintPrice(c) {
    const px = $('#co-px'), ch = $('#co-ch'); if (!px) return;
    const diff = c.price - c.day_open, p = dayCh(c);
    px.textContent = PX(c);
    ch.className = 'small num ' + cls(diff);
    const md = minDiff(c);
    ch.innerHTML = `오늘 ${arrow(diff)} ${P(Math.abs(diff))} (${pct(p)}) <span class="${cls(md)}" style="margin-left:8px">· 1분 ${md ? arrow(md) + ' ' + P(Math.abs(md)) : '변화 없음'}</span>`;
  }
  function drawChart(c) {
    const cv = $('#co-chart'), S = CV.s; if (!cv || !S || !S.pts) return;
    const base = CV.range === '1d' ? c.day_open : S.pts[0]?.[1];
    drawLine(cv, S.pts, { base, axis: true });
    const r = $('#co-rch');
    if (r && S.pts.length >= 2) {
      const first = base || S.pts[0][1], last = S.pts[S.pts.length - 1][1], x = (last - first) / first * 100;
      const label = RANGES.find(([k]) => k === CV.range)?.[1];
      r.innerHTML = `${CV.range === '1d' ? '오늘 시가 대비' : label + ' 동안'} <span class="${cls(x)}">${chTxt(x)}</span>`;
    } else if (r) r.textContent = '';
  }
  async function loadChart(c, range) {
    const S = CV.s; if (!S) return;
    CV.range = range; const tk = ++S.token;
    $$('.chart-box .ranges .chip').forEach(b => b.classList.toggle('on', b.dataset.r === range));
    try {
      const pts = await get(`/market/company/${c.id}/history?range=${range}`);
      if (tk !== S.token || CV.s !== S) return;
      S.pts = pts; drawChart(c);
    } catch (e) { toast(e.message, 'err'); }
  }
  async function loadMine(c) {
    const S = CV.s;
    const [pf, trades] = await Promise.all([get('/portfolio').catch(() => null), get(`/market/company/${c.id}/trades`).catch(() => [])]);
    if (CV.s !== S) return;
    const it = pf?.items.find(i => i.company_id === c.id);
    S.hold = it ? { qty: it.qty, avg: it.avg, cost: it.cost } : null;
    S.trades = trades;
    S.realized = trades.filter(t => t.side === 'sell').reduce((s, t) => s + (t.realized || 0), 0);
    paintHold(c); paintTrades(); updateSum(c);
  }
  function paintHold(c) {
    const box = $('#co-hold'), S = CV.s; if (!box || !S) return;
    const h = S.hold;
    if (!h || !h.qty) {
      box.innerHTML = S.realized ? `<div class="card" style="margin-top:12px"><div class="row between small"><span class="muted">이 회사 실현 손익</span><b class="num ${cls(S.realized)}">${signP(S.realized)}</b></div></div>` : '';
      return;
    }
    const value = Math.round(c.price * h.qty), profit = value - h.cost, p = h.cost ? profit / h.cost * 100 : 0;
    box.innerHTML = `<div class="card" style="margin-top:12px">
      <div class="row between"><b>내 주식</b><span class="small muted num">${qtyTxt(h.qty)}주 보유</span></div>
      <div class="profit-big num" style="margin-top:6px">${P(value)}</div>
      <div class="num ${cls(profit)}" style="font-weight:700">${profitTxt(profit, p)}</div>
      <dl class="kv small" style="margin:12px 0 0">
        <dt>보유 수량</dt><dd class="num">${qtyTxt(h.qty)}주</dd>
        <dt>평균 매수가</dt><dd class="num">${P(h.avg)}</dd>
        <dt>총 투자금</dt><dd class="num">${P(h.cost)}</dd>
        <dt>평가금액</dt><dd class="num">${P(value)}</dd>
        <dt>실현 손익</dt><dd class="num ${cls(S.realized)}">${signP(S.realized)}</dd>
      </dl></div>`;
  }
  function paintTrades() {
    const box = $('#co-trades'), S = CV.s; if (!box || !S) return;
    if (!S.trades.length) { box.innerHTML = '<div class="empty">아직 거래한 적이 없어요</div>'; return; }
    const nth = {}; let b = 0, s = 0;
    [...S.trades].sort((x, y) => x.id - y.id).forEach(t => { nth[t.id] = t.side === 'buy' ? ++b : ++s; });
    box.innerHTML = S.trades.map(t => t.side === 'buy'
      ? `<div class="item" style="cursor:default"><div class="ico" style="background:#ffecec">🛒</div>
          <div class="grow"><div class="t">${nth[t.id]}차 매수 · ${qtyTxt(t.qty)}주</div><div class="s">${dt(t.created_at)} · 1주 ${PX({ fund: CV.s && company(CV.s.id)?.fund, price: t.price })}</div></div>
          <div class="amt num up">${P(t.amount)}</div></div>`
      : `<div class="item" style="cursor:default"><div class="ico" style="background:#e9f0ff">💰</div>
          <div class="grow"><div class="t">${nth[t.id]}차 매도 · ${qtyTxt(t.qty)}주</div><div class="s">${dt(t.created_at)} · 1주 ${PX({ fund: CV.s && company(CV.s.id)?.fund, price: t.price })}${t.tax ? ` · 거래세 ${P(t.tax)}` : ''}</div></div>
          <div class="right"><div class="amt num down">${P(t.amount - t.tax)}</div><div class="tiny num ${cls(t.realized)}" style="font-weight:600">손익 ${signP(t.realized)}</div></div></div>`).join('');
  }
  function paintInfo(c) {
    const box = $('#co-info'); if (!box) return;
    const sp = c.start_price || 1000, x = (c.price - sp) / sp * 100;
    if (c.fund) {
      const n = state.market.companies.filter(k => k.market === c.market).length;
      box.innerHTML = `<dt>따라가는 지수</dt><dd>${MK[c.market]} (${esc(c.market)})</dd>
        <dt>담긴 회사</dt><dd class="num">${n}곳</dd>
        <dt>1주 가격</dt><dd>지수 값 (소수점 반올림)</dd>
        <dt>오늘 시가</dt><dd class="num">${P(c.day_open)}</dd>
        <dt>기준값</dt><dd class="num">${P(sp)}</dd>
        <dt>기준 대비</dt><dd class="num ${cls(x)}">${chTxt(x)}</dd>`;
      return;
    }
    box.innerHTML = `<dt>시장</dt><dd>${MK[c.market] || esc(c.market)} (${esc(c.market)})</dd>
      <dt>분야</dt><dd>${esc(sectorLabel(c.sector))}</dd>
      <dt>변동성</dt><dd>${esc(volName(c.vol))}</dd>
      <dt>발행 주식</dt><dd class="num">${Number(c.shares).toLocaleString('ko-KR')}주</dd>
      <dt>시가총액</dt><dd class="num">${P(c.price * c.shares)}</dd>
      <dt>오늘 시가</dt><dd class="num">${P(c.day_open)}</dd>
      <dt>시작가</dt><dd class="num">${P(sp)}</dd>
      <dt>시작 대비</dt><dd class="num ${cls(x)}">${chTxt(x)}</dd>`;
  }

  // ---------- 주문 상자 ----------
  const sellTax = () => state.market?.tradeTax ?? 0.002; // 거래세는 법으로 바뀜
  const maxQty = c => CV.side === 'buy' ? (c.fund ? Math.floor(balance() / c.price * 100 + 1e-6) / 100 : Math.floor(balance() / c.price)) : (CV.s?.hold?.qty || 0);
  function buildTrade(c) {
    const box = $('#co-trade'); if (!box) return;
    box.innerHTML = `<div class="seg" id="tr-side"><button data-s="buy">매수 (사기)</button><button data-s="sell">매도 (팔기)</button></div>
      <div class="field" style="margin:14px 0 8px"><label>수량 (주)${c.fund ? ' · 0.01주 단위로 살 수 있어요' : ''}</label>
        <input class="input big num" id="tr-qty" inputmode="${c.fund ? 'decimal' : 'numeric'}" autocomplete="off" placeholder="0"></div>
      <div class="chips" id="tr-quick" style="margin-bottom:12px">
        ${(c.fund ? ['0.01', '0.1', '1', '10'] : ['1', '10', '100']).map(q => `<button class="chip" data-q="${q}">+${q}</button>`).join('')}
        <button class="chip" data-q="max">최대</button><button class="chip" data-q="clear">지우기</button></div>
      <dl class="kv small" id="tr-sum" style="margin:0 0 12px"></dl>
      <div class="hint" id="tr-hint" style="margin:-4px 2px 10px"></div>
      <button class="btn" id="tr-go"></button>`;
    const inp = $('#tr-qty');
    $('#tr-side').addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (!b) return; CV.side = b.dataset.s; inp.value = ''; updateSum(company(c.id)); });
    $('#tr-quick').addEventListener('click', e => {
      const b = e.target.closest('[data-q]'); if (!b) return;
      const cc = company(c.id), cur = parseQty(inp.value, cc), q = b.dataset.q;
      if (q === 'clear') inp.value = '';
      else if (q === 'max') { const m = maxQty(cc); inp.value = m > 0 ? m : ''; if (m <= 0) toast(CV.side === 'buy' ? '현금이 부족해서 1주도 살 수 없어요' : '팔 수 있는 주식이 없어요', 'err'); }
      else inp.value = cc.fund ? String(Math.round((cur + Number(q)) * 100) / 100) : cur + Number(q);
      updateSum(cc);
    });
    inp.addEventListener('input', () => {
      if (c.fund) { let v = inp.value.replace(/[^\d.]/g, ''); const i = v.indexOf('.'); if (i >= 0) v = v.slice(0, i + 1) + v.slice(i + 1).replace(/\./g, '').slice(0, 2); inp.value = v.replace(/^0+(?=\d)/, ''); }
      else inp.value = inp.value.replace(/\D/g, '').replace(/^0+/, '');
      updateSum(company(c.id));
    });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') $('#tr-go').click(); });
    $('#tr-go').onclick = () => submitTrade(company(c.id));
    updateSum(c);
  }
  function updateSum(c) {
    const sum = $('#tr-sum'), btn = $('#tr-go'); if (!sum || !btn || !c) return;
    const buy = CV.side === 'buy';
    $$('#tr-side [data-s]').forEach(b => b.classList.toggle('on', b.dataset.s === CV.side));
    const q = parseQty($('#tr-qty').value, c), max = maxQty(c), gross = Math.round(c.price * q);
    let html = `<dt>1주 가격</dt><dd class="num">${PX(c)}</dd><dt>주문 수량</dt><dd class="num">${qtyTxt(q)}주</dd>`;
    let hint = '';
    if (buy) {
      html += `<dt>주문 금액</dt><dd class="num">${P(gross)}</dd><dt>내 현금</dt><dd class="num">${P(balance())}</dd>
        <dt>매수 후 현금</dt><dd class="num">${P(balance() - gross)}</dd>`;
      hint = `최대 ${qtyTxt(max)}주까지 살 수 있어요 · 매수 수수료는 없어요`;
    } else {
      const h = CV.s?.hold, tax = Math.floor(gross * sellTax());
      const costPart = h && h.qty ? (q >= h.qty ? h.cost : Math.round(h.cost * q / h.qty)) : 0;
      const exp = gross - tax - costPart;
      html += `<dt>판매 금액</dt><dd class="num">${P(gross)}</dd><dt>거래세 (${+(sellTax() * 100).toFixed(2)}%)</dt><dd class="num">-${P(tax)}</dd>
        <dt>받을 금액</dt><dd class="num">${P(gross - tax)}</dd>
        ${q && h ? `<dt>예상 수익</dt><dd class="num ${cls(exp)}">${arrow(exp)} ${signP(exp)}</dd>` : ''}`;
      hint = max ? `보유 ${qtyTxt(max)}주 중에서 팔 수 있어요 · 거래세는 나라 금고(국고)로 가요` : '아직 이 회사 주식이 없어요';
    }
    sum.innerHTML = html;
    const over = q > max;
    $('#tr-hint').innerHTML = over ? `<span class="up">${buy ? '현금이 부족해요' : '가진 수량보다 많아요'} (최대 ${qtyTxt(max)}주)</span>` : esc(hint);
    btn.className = 'btn ' + (buy ? 'red' : 'blue');
    btn.textContent = q ? `${qtyTxt(q)}주 ${buy ? '사기' : '팔기'}` : (buy ? '매수하기' : '매도하기');
    btn.disabled = !q || over;
  }
  async function submitTrade(c) {
    if (!c) return;
    const q = parseQty($('#tr-qty')?.value, c);
    if (!q) return toast('수량을 입력해 주세요', 'err');
    const buy = CV.side === 'buy', S = CV.s;
    const g = Math.round(c.price * q), est = buy ? g : g - Math.floor(g * sellTax());
    const r = await askPin(`${c.name} ${qtyTxt(q)}주 ${buy ? '매수' : '매도'}`,
      pin => post(buy ? '/market/buy' : '/market/sell', { company_id: c.id, qty: q, pin }),
      `${buy ? '약' : '받을 금액 약'} ${P(est)} · 가격은 주문하는 순간 기준이에요`);
    if (!r) return;
    if (buy) toast(`${c.name} ${qtyTxt(r.qty)}주를 1주 ${PX({ fund: c.fund, price: r.price })}에 샀어요 (${P(r.amount)})`, 'ok');
    else toast(`${c.name} ${qtyTxt(r.qty)}주를 팔았어요 · ${P(r.gross - r.tax)} 입금 · 손익 ${signP(r.realized)}`, 'ok');
    await loadMe().catch(() => {});
    if (CV.s !== S) return;
    const inp = $('#tr-qty'); if (inp) inp.value = '';
    await loadMine(company(c.id));
  }

  // =====================================================================
  // 뉴스 · 기사 코너 (#/news[/<sector>])
  // =====================================================================
  const NV = { q: '', sector: '', items: [], done: false, token: 0, PAGE: 20 };

  page('news', {
    title: '뉴스', tab: 'more',
    async render(el, params) {
      await ensureMarket();
      NV.sector = params[0] && state.market.sectors[params[0]] ? params[0] : '';
      el.innerHTML = `<div style="text-align:center;padding:10px 0 10px;border-bottom:3px double var(--ink);margin-bottom:6px">
          <div style="font-family:Georgia,'Batang','Nanum Myeongjo',serif;font-size:27px;font-weight:900;letter-spacing:-.5px">📰 Paylo 경제신문</div>
          <div class="tiny muted" style="margin-top:4px">${day(Date.now())} · 우리 가족 투자 소식</div></div>
        <p class="tiny faint" style="line-height:1.55;margin:0 2px 12px;text-align:center">기사는 5분마다 2~4개씩 새로 나와요. 기사 내용은 약 3분에 걸쳐 주가에 반영되니, 먼저 읽고 좋은 소식인지 나쁜 소식인지 직접 판단해 보세요!</p>
        <input class="input" id="nw-q" placeholder="🔍 기사 검색 (회사 이름, 단어…)" value="${esc(NV.q)}">
        <div class="chips" id="nw-sec" style="margin:10px 0 12px"><button class="chip ${NV.sector ? '' : 'on'}" data-k="">전체</button>${Object.entries(state.market.sectors).map(([k, s]) => `<button class="chip ${NV.sector === k ? 'on' : ''}" data-k="${k}">${s.emoji} ${esc(s.name)}</button>`).join('')}</div>
        <div class="list" id="nw-list"><div class="empty">불러오는 중…</div></div>
        <button class="btn gray" id="nw-more" style="margin-top:10px;display:none">더 보기</button>`;
      $('#nw-q').addEventListener('input', debounce(e => { NV.q = e.target.value.trim(); loadNews(true); }, 300));
      $('#nw-sec').addEventListener('click', e => {
        const b = e.target.closest('[data-k]'); if (!b) return;
        NV.sector = b.dataset.k;
        $$('#nw-sec [data-k]').forEach(x => x.classList.toggle('on', x === b));
        history.replaceState(null, '', '#/news' + (NV.sector ? '/' + NV.sector : ''));
        loadNews(true);
      });
      $('#nw-more').onclick = () => loadNews(false);
      bindNewsList($('#nw-list'));
      await loadNews(true);
    },
    onNews(n) {
      remember([n]);
      const box = $('#nw-list'); if (!box || NV.q || NV.sector) return;
      $('.empty', box)?.remove();
      NV.items.unshift(n);
      // 새 기사가 맨 위(헤드라인)가 되도록 기존 헤드라인 크기를 되돌림
      const lead = $('.news-item .h', box); if (lead) lead.style.fontSize = '';
      box.insertAdjacentHTML('afterbegin', newsItemHtml(n, { isNew: true, lead: true }));
    },
  });

  async function loadNews(reset) {
    const box = $('#nw-list'), more = $('#nw-more'); if (!box) return;
    const tk = ++NV.token;
    if (reset) { NV.items = []; NV.done = false; }
    const qs = new URLSearchParams({ limit: NV.PAGE });
    if (NV.q) qs.set('q', NV.q);
    if (NV.sector) qs.set('sector', NV.sector);
    if (!reset && NV.items.length) qs.set('before', NV.items[NV.items.length - 1].id);
    if (more) { more.disabled = true; more.textContent = '불러오는 중…'; }
    let list;
    try { list = await get('/news?' + qs); }
    catch (e) { if (tk === NV.token) { toast(e.message, 'err'); if (more) { more.disabled = false; more.textContent = '더 보기'; } } return; }
    if (tk !== NV.token || !$('#nw-list')) return;
    remember(list);
    const firstPage = reset;
    NV.items.push(...list);
    NV.done = list.length < NV.PAGE;
    const html = list.map((n, i) => newsItemHtml(n, { lead: firstPage && i === 0 && !NV.q })).join('');
    if (firstPage) box.innerHTML = html || `<div class="empty">${NV.q || NV.sector ? '조건에 맞는 기사가 없어요' : '아직 기사가 없어요. 조금만 기다려 주세요!'}</div>`;
    else box.insertAdjacentHTML('beforeend', html);
    if (more) { more.style.display = NV.done ? 'none' : ''; more.disabled = false; more.textContent = '더 보기'; }
  }
})();
