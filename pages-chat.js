// pages-chat.js : 💬 대화 — AI 주민과 메신저처럼 이야기하기
// #/chat → 주민 목록, #/chat/<주민 번호> → 대화 (넓은 화면에서는 둘 다 나란히)
(() => {
  const { $, $$, esc, state, get, post, toast, modal, page, go, debounce } = window.Paylo;

  const MOODS = {
    happy: ['😊', '기분 좋음'], excited: ['🤩', '신남'], good: ['🙂', '괜찮음'], normal: ['😐', '보통'], neutral: ['😐', '보통'], calm: ['😌', '차분함'],
    sad: ['😢', '슬픔'], angry: ['😠', '화남'], annoyed: ['😒', '삐짐'], grumpy: ['😒', '삐짐'], tired: ['😴', '피곤함'], bored: ['🥱', '심심함'],
    shy: ['😳', '부끄러움'], love: ['🥰', '아주 좋음'], scared: ['😨', '무서움'], worried: ['😟', '걱정'], proud: ['😎', '뿌듯함'],
  };
  // 기분 → [이모지, 이름]. 숫자(-100~100)나 이모지가 와도 보여 줌
  const mood = m => {
    if (m == null || m === '') return ['😐', '보통'];
    if (typeof m === 'number') return m >= 60 ? MOODS.happy : m >= 20 ? MOODS.good : m > -20 ? MOODS.normal : m > -60 ? MOODS.sad : MOODS.angry;
    if (typeof m === 'object') return [m.emoji || mood(m.key || m.name)[0], m.label || m.name || mood(m.key)[1]];
    return MOODS[m] || (/\p{Extended_Pictographic}/u.test(m) ? [m, ''] : ['😐', String(m)]);
  };
  // 친밀도: -100 ~ 100 (막대는 0 ~ 100 만 채움, 마이너스면 💔)
  const aff = a => Math.max(-100, Math.min(100, Math.round(Number(a) || 0)));
  const heart = a => { const v = aff(a); return `<span class="heart-bar" title="친밀도 ${v}"><span class="hb-ic">${v < 0 ? '💔' : v >= 70 ? '💖' : v >= 30 ? '❤️' : '🤍'}</span><span class="hb-track"><i style="width:${Math.max(0, v)}%"></i></span><span class="hb-n num">${v}</span></span>`; };
  const time = t => t ? new Date(t).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' }) : '';
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const readOnly = () => !!state.viewAs;
  const nm = n => String(n || '').replace(/^🤖\s*/u, ''); // 이름 앞의 🤖 는 아바타로 보여 주므로 뺌

  // 서버가 뜻 이름을 영어 id 로만 줄 때 보여 줄 한국어 이름
  const INT_KO = { greet: '인사', bye: '작별 인사', thanks: '고마워요', how_are_you: '기분 묻기', who_are_you: '누구야?', ask_wealth: '돈 · 재산 묻기',
    ask_stock_tip: '주식 이야기', ask_land_price: '땅값 묻기', offer_sell_land: '땅 팔래?', offer_buy_land: '땅 살래?', invest_my_company: '내 회사에 투자해 줘',
    ask_politics: '선거 · 국회 이야기', ask_news: '신문 · 뉴스 이야기', ask_credit: '신용등급 묻기', ask_borrow: '돈 빌려 달라', offer_lend: '돈 빌려줄게', offer_gift: '돈 줄게 (선물)', bored: '심심해', compliment: '칭찬', insult: '나쁜 말', joke: '농담 · 장난',
    ask_hobby: '취미 묻기', ask_family: '가족 묻기', agree: '응 · 좋아', disagree: '아니 · 싫어', help: '도와줘', unknown: '잘 모르겠어요' };
  // 성격 id 가 영어로 오면 한국어 이름으로 (ai-deals.js 의 성격 이름과 같음)
  const PER_KO = { greedy: '🤑 욕심쟁이', timid: '😨 겁쟁이', adventurer: '🤠 모험가', thrifty: '🐷 알뜰이', chatty: '😊 수다쟁이', show_off: '😎 자랑쟁이' };
  const per = k => PER_KO[k] || k || 'AI 주민';
  let bots = [], q = '', intents = null;
  let cur = null; // { bot, messages: [{ from_user, text, created_at, action }] }
  let busy = false;

  // ---------- 왼쪽: 주민 목록 ----------
  const botItem = (b, on) => {
    const [me, ml] = mood(b.mood);
    const last = b.last ? (b.last.from_user ? '나: ' : '') + b.last.text : `${per(b.personality)} · 말 걸어 보세요`;
    return `<a class="item chat-bot ${on ? 'on' : ''}" href="#/chat/${b.id}" data-bot="${b.id}">
      <div class="ico chat-av">${esc(b.emoji || '🤖')}<span class="chat-mood" title="${esc(ml)}">${me}</span></div>
      <div class="grow"><div class="row between"><div class="t ellipsis">${esc(nm(b.name))} <span class="tag">${esc(per(b.personality))}</span></div>${b.last ? `<span class="tiny faint" style="flex:none">${esc(Paylo.ago(b.last.created_at))}</span>` : ''}</div>
        <div class="s ellipsis">${esc(last)}</div>${heart(b.affinity)}</div></a>`;
  };
  function paintList(el) {
    const box = $('#chat-list', el); if (!box) return;
    box.innerHTML = bots.map(b => botItem(b, cur && cur.bot.id === b.id)).join('') || `<div class="empty">${q ? '찾는 주민이 없어요' : '아직 AI 주민이 없어요'}</div>`;
  }
  async function loadBots(el) {
    bots = await get('/chat/bots' + (q ? '?q=' + encodeURIComponent(q) : ''));
    paintList(el);
  }

  // ---------- 오른쪽: 대화 ----------
  function bubble(m, i, list) {
    if (m.system) return `<div class="chat-note">${esc(m.text)}${m.href ? ` · <a class="link" href="${esc(m.href)}">${esc(m.link || '보기')} ›</a>` : ''}</div>`;
    const mine = m.from_user;
    // 바로 앞의 내 말을 가르칠 수 있게 (봇 말풍선에만)
    let prev = -1; if (!mine) for (let j = i - 1; j >= 0; j--) { if (list[j].system) continue; if (list[j].from_user) prev = j; break; }
    const isLast = !mine && !list.slice(i + 1).some(x => !x.from_user && !x.system);
    return `<div class="chat-msg ${mine ? 'me' : 'bot'}">
      <div class="chat-bub">${esc(m.text)}</div>
      <div class="chat-meta"><span>${time(m.created_at)}</span>${prev >= 0 && !readOnly() ? `<button class="chat-teach ${isLast ? 'show' : ''}" data-teach="${prev}">🤔 이 말 뜻 가르치기</button>` : ''}</div></div>`;
  }
  function paintMsgs(el, scroll = true) {
    const box = $('#chat-msgs', el); if (!box || !cur) return;
    const list = cur.messages;
    box.innerHTML = list.length ? list.map(bubble).join('') : `<div class="chat-note">${esc(nm(cur.bot.name))}에게 먼저 인사해 보세요 👋</div>`;
    if (scroll) box.scrollTop = box.scrollHeight;
  }
  function paintHead(el) {
    const h = $('#chat-head', el); if (!h || !cur) return;
    const b = cur.bot, [me, ml] = mood(b.mood);
    h.innerHTML = `<a class="chat-back" href="#/chat" aria-label="목록으로">‹</a>
      <div class="ico chat-av">${esc(b.emoji || '🤖')}</div>
      <div class="grow"><div class="t ellipsis">${esc(nm(b.name))} <span class="tag">${esc(per(b.label || b.personality))}</span></div>
        <div class="row" style="gap:8px"><span class="tiny muted">${me} ${esc(ml)}</span>${heart(b.affinity)}</div></div>`;
  }
  function typing(el, on) {
    const box = $('#chat-msgs', el); if (!box) return;
    $('.chat-typing', box)?.remove();
    if (on) { box.insertAdjacentHTML('beforeend', '<div class="chat-msg bot chat-typing"><div class="chat-bub"><span></span><span></span><span></span></div></div>'); box.scrollTop = box.scrollHeight; }
  }
  // 봇 대답에 붙은 행동(action) → 대화 가운데 작은 안내 + 바로 가기
  function actionNote(a) {
    if (!a) return null;
    if (typeof a === 'string') return { text: '✨ ' + a };
    const price = a.price != null ? Paylo.P(a.price) : '';
    switch (a.type) {
      case 'filtered': return null; // 대답에 이미 주의 문구가 있음
      case 'land_quote': return { text: `🏠 ${a.land || '땅'} 값: ${price}` };
      case 'land_offer': return { text: `🤝 ${a.land || '땅'}을 ${price}에 사겠다는 제안이 왔어요`, href: '#/town/deals', link: 'AI 거래 보기' };
      case 'land_sale': return { text: `🏡 ${a.land || '땅'} ${price} 거래 이야기`, href: '#/town/deals', link: 'AI 거래 보기' };
      case 'money_deal': return { text: a.kind === 'borrow' ? `💸 ${price} 빌리기 (7일 뒤 ${Paylo.P(a.repay)} 갚기) · PIN으로 받아들이면 돈이 들어와요`
        : a.kind === 'lend' ? `💸 ${price} 빌려주기 (7일 뒤 ${Paylo.P(a.repay)} 받기) · PIN으로 받아들이면 돈이 나가요` : `🎁 ${price} 선물하기 · PIN으로 받아들이면 보내져요`, href: '#/town/deals', link: '받아들이러 가기' };
      case 'open_deals': return { text: '📋 마을 > AI 거래에서 확인해요', href: '#/town/deals', link: '바로 가기' };
      case 'invest_interest': return { text: `🏢 ${a.company || '회사'} 투자에 ${a.likely ? '관심이 많아요' : '조금 관심 있어요'}` };
    }
    const t = a.text || a.message || a.label || a.hint;
    return t ? { text: '✨ ' + t } : null;
  }

  async function send(el) {
    const inp = $('#chat-input', el);
    const text = inp.value.trim();
    if (!text || busy || !cur) return;
    if (readOnly()) return toast('관리자 보기 모드에서는 할 수 없어요 (읽기 전용)', 'err');
    busy = true; inp.value = '';
    const bot = cur.bot;
    cur.messages.push({ from_user: true, text, created_at: Date.now() });
    paintMsgs(el);
    const wait = sleep(500 + Math.random() * 1000);
    setTimeout(() => { if (busy && cur?.bot === bot && el.isConnected) typing(el, true); }, 150);
    let out = null, err = null;
    try { out = await post('/chat/' + bot.id, { text }); } catch (e) { err = e; }
    await wait;
    busy = false;
    if (!el.isConnected || cur?.bot !== bot) return;
    typing(el, false);
    if (err) { toast(err.message, 'err'); cur.messages.pop(); paintMsgs(el); inp.value = text; inp.focus(); return; }
    if (out.filtered) cur.messages.push({ system: true, text: '🙈 ' + out.filtered });
    cur.messages.push({ from_user: false, text: out.text, created_at: Date.now(), intent: out.intent });
    const note = actionNote(out.action);
    if (note) cur.messages.push({ system: true, ...note });
    if (out.mood != null) bot.mood = out.mood;
    if (out.affinity != null) bot.affinity = out.affinity;
    paintMsgs(el); paintHead(el);
    const li = bots.find(b => b.id === bot.id);
    if (li) { li.mood = bot.mood; li.affinity = bot.affinity; li.last = { text: out.text, from_user: false, created_at: Date.now() }; paintList(el); }
    inp.focus();
  }

  async function teach(text) {
    if (!intents) intents = await get('/chat/intents');
    let pick = null;
    const m = modal(`<h3>🤔 이 말은 무슨 뜻이었나요?</h3>
      <div class="card" style="background:var(--brand-soft);box-shadow:none;margin-bottom:12px">“${esc(text)}”</div>
      <p class="small muted" style="margin-top:0">알맞은 뜻을 고르면 AI 주민들이 다음부터 알아들어요.</p>
      <div class="chat-intents">${intents.map(i => `<button class="chip" data-int="${esc(i.id)}">${esc(i.label && i.label !== i.id ? i.label : INT_KO[i.id] || i.id)}</button>`).join('')}</div>
      <div class="btns" style="margin-top:16px"><button class="btn gray" data-close>취소</button><button class="btn" id="t-ok" disabled>가르치기</button></div>`);
    $$('[data-int]', m.el).forEach(b => b.onclick = () => { pick = b.dataset.int; $$('[data-int]', m.el).forEach(x => x.classList.toggle('on', x === b)); $('#t-ok', m.el).disabled = false; });
    $('#t-ok', m.el).onclick = async () => {
      if (!pick) return;
      try { await post('/chat/teach', { text, intent: pick }); toast('고마워요! 이제 그 말 뜻을 알았어요 📚', 'ok'); m.close(); }
      catch (e) { toast(e.message, 'err'); }
    };
  }

  async function openBot(el, id) {
    const box = $('#chat-msgs', el);
    if (box) box.innerHTML = '<div class="empty">불러오는 중이에요…</div>';
    const h = await get(`/chat/${id}/history?limit=80`);
    const fromList = bots.find(b => b.id === h.bot.id) || {};
    cur = { bot: { ...fromList, ...h.bot, mood: h.bot.mood ?? fromList.mood, affinity: h.bot.affinity ?? fromList.affinity }, messages: h.messages };
    paintHead(el); paintMsgs(el); paintList(el);
    if (window.matchMedia('(hover: hover)').matches) $('#chat-input', el)?.focus();
  }

  async function render(el, params) {
    const id = Number(params[0]) || null;
    busy = false; cur = null;
    el.innerHTML = `<div class="chat-wrap ${id ? 'has-sel' : ''}">
      <aside class="chat-side">
        <h1 class="title">💬 대화</h1>
        <input class="input" id="chat-q" placeholder="🔍 주민 이름이나 성격으로 찾기" value="${esc(q)}" autocomplete="off">
        <div class="list" id="chat-list" style="margin-top:10px"><div class="empty">불러오는 중이에요…</div></div>
      </aside>
      <section class="chat-main">
        ${id ? `<div class="chat-head" id="chat-head"></div>
        <div class="chat-msgs" id="chat-msgs"></div>
        <form class="chat-form" id="chat-form" autocomplete="off">
          <input class="input" id="chat-input" maxlength="200" placeholder="${readOnly() ? '보기 모드에서는 보낼 수 없어요' : '메시지를 입력하세요'}" ${readOnly() ? 'disabled' : ''} enterkeyhint="send">
          <button class="btn" ${readOnly() ? 'disabled' : ''}>보내기</button>
        </form>` : '<div class="chat-pick"><div style="font-size:42px">💬</div>왼쪽에서 이야기할 AI 주민을 골라요</div>'}
      </section></div>`;
    $('#chat-q', el).oninput = debounce(e => { q = e.target.value.trim(); loadBots(el).catch(er => toast(er.message, 'err')); }, 250);
    $('#chat-list', el).onclick = e => {
      const a = e.target.closest('[data-bot]'); if (!a) return;
      if (cur && Number(a.dataset.bot) === cur.bot.id) e.preventDefault();
    };
    if (id) {
      $('#chat-form', el).onsubmit = e => { e.preventDefault(); send(el); };
      $('#chat-msgs', el).onclick = e => {
        const t = e.target.closest('[data-teach]');
        if (t) return teach(cur.messages[Number(t.dataset.teach)].text).catch(er => toast(er.message, 'err'));
        const msg = e.target.closest('.chat-msg.bot'); // 다른 봇 말풍선을 누르면 가르치기 버튼이 보임
        if (msg) $('.chat-teach', msg)?.classList.toggle('show');
      };
    }
    const listP = loadBots(el);
    if (id) await Promise.all([listP.catch(() => {}), openBot(el, id)]); else await listP;
  }

  page('chat', { title: '대화', render });
})();
