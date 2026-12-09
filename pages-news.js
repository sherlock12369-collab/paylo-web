// pages-news.js : 가족 경제 신문 (매일 밤 9시에 나오는 신문 · 지난 30일 신문 보기)
(() => {
  const { $, esc, P, get, page } = window.Paylo;
  const pc = x => (x > 0 ? '+' : '') + (x || 0).toFixed(1) + '%';
  const cl = x => x > 0 ? 'up' : x < 0 ? 'down' : 'flat';
  const dateText = d => new Date(d + 'T12:00:00+09:00').toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
  const short = d => new Date(d + 'T12:00:00+09:00').toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric', weekday: 'short' });

  const story = s => `<div class="np-story"><div class="np-h">${esc(s.icon)} ${esc(s.title)}</div>${s.body ? `<p>${esc(s.body)}</p>` : ''}</div>`;
  const moveTag = m => m == null ? '<span class="np-new">NEW</span>' : m > 0 ? `<span class="up">▲${m}</span>` : m < 0 ? `<span class="down">▼${-m}</span>` : '<span class="flat">-</span>';

  // 첫 기사 제목은 섹션 제목으로 썼으니 내용만 보여 줌
  function societyHtml(s) {
    const [first, ...rest] = s.items;
    if (!first) return '<p class="np-note">재판도, 벌금도, 경매도 없는 평화로운 하루였어요.</p>';
    return (first.title === s.headline ? `<p class="np-body">${esc(first.body)}</p>` : story(first)) + rest.map(story).join('');
  }

  function paper(e) {
    const mk = e.market, r = e.rich, pr = e.prices;
    const stockRow = s => `<li><span class="ellipsis">${esc(s.name)}</span><span class="num ${cl(s.pct)}">${pc(s.pct)}</span></li>`;
    const dv = pr.prevValue == null ? null : Math.round((pr.value - pr.prevValue) * 10) / 10;
    return `<article class="np">
      <header class="np-mast">
        <div class="np-meta"><span>제${e.no}호</span><span>${dateText(e.date)}</span><span>${esc(mk.weather.icon)} 경제 날씨: ${esc(mk.weather.text)}</span></div>
        <h1>가족 경제 신문</h1>
        <div class="np-meta"><span>매일 밤 9시 발행</span><span>${e.early ? '📝 미리 만든 신문 (밤 9시에 다시 나와요)' : e.late ? '서버가 쉬어서 조금 늦게 나온 신문' : '오늘의 소식을 한눈에'}</span></div>
      </header>

      <section class="np-lead">
        <div class="np-kicker">1면 · 오늘의 큰 소식</div>
        <h2>${esc(e.lead.icon)} ${esc(e.lead.title)}</h2>
        <p>${esc(e.lead.body)}</p>
        ${e.front.length ? `<div class="np-front">${e.front.map(story).join('')}</div>` : ''}
      </section>

      <div class="np-cols">
        <section class="np-sec">
          <div class="np-kicker">📈 증시</div>
          <h3>${esc(mk.headline)}</h3>
          ${mk.indices.length ? `<div class="np-idx">${mk.indices.map(i => `<div><b>${esc(i.label)}</b><span class="num">${i.to.toFixed(2)}</span><span class="num ${cl(i.pct)}">${pc(i.pct)}</span></div>`).join('')}</div>` : ''}
          <div class="np-two">
            <div><div class="np-sub up">🔺 많이 오른 회사</div><ul class="np-list">${mk.up.map(stockRow).join('') || '<li class="faint">없어요</li>'}</ul></div>
            <div><div class="np-sub down">🔻 많이 내린 회사</div><ul class="np-list">${mk.down.map(stockRow).join('') || '<li class="faint">없어요</li>'}</ul></div>
          </div>
          ${mk.ups + mk.downs ? `<p class="np-note">오른 회사 ${mk.ups}곳 · 내린 회사 ${mk.downs}곳</p>` : ''}
        </section>

        <section class="np-sec">
          <div class="np-kicker">🏆 부자 순위</div>
          <h3>${esc(r.headline)}</h3>
          <ol class="np-rank">${r.top.map(t => `<li><span class="np-no">${t.rank}</span><span class="grow ellipsis">${esc(t.name)}</span><span class="num">${P(t.total)}</span><span class="np-mv">${moveTag(t.move)}</span></li>`).join('')}</ol>
          ${r.climbers.length ? `<p class="np-note">🚀 껑충: ${r.climbers.map(c => `${esc(c.name)} ${c.from}→${c.to}위`).join(', ')}</p>` : ''}
          ${r.fallers.length ? `<p class="np-note">🛝 미끄럼: ${r.fallers.map(c => `${esc(c.name)} ${c.from}→${c.to}위`).join(', ')}</p>` : ''}
          <p class="np-note faint">총자산 = 현금 + 예·적금 + 주식 + 땅 − 대출 (랭킹과 같아요)</p>
        </section>

        <section class="np-sec">
          <div class="np-kicker">🏘️ 사회</div>
          <h3>${esc(e.society.headline)}</h3>
          ${societyHtml(e.society)}
        </section>

        <section class="np-sec">
          <div class="np-kicker">🪙 물가</div>
          <h3>${esc(pr.headline)}</h3>
          <div class="np-idx">
            <div><b>화폐가치</b><span class="num">${pr.value}</span>${dv == null ? '<span class="flat">처음 100</span>' : dv ? `<span class="num ${cl(dv)}">${dv > 0 ? '+' : ''}${dv}</span>` : '<span class="flat">어제와 같아요</span>'}</div>
            <div><b>땅 한 칸</b><span class="num">${P(pr.land)}</span></div>
            <div><b>뽑기 한 번</b><span class="num">${P(pr.gacha)}</span></div>
          </div>
          <p class="np-note">${esc(pr.body)}</p>
        </section>
      </div>
      <footer class="np-foot">— Paylo 가족 경제 신문 편집부 · 기사는 게임 속 기록으로 자동으로 써요 —</footer>
    </article>`;
  }

  async function render(el, [date]) {
    const d = await get('/newspaper');
    const e = date ? await get('/newspaper/' + encodeURIComponent(date)) : d.latest;
    if (!e) { el.innerHTML = '<h1 class="title">📰 가족 경제 신문</h1><div class="card empty">아직 나온 신문이 없어요.<br>매일 밤 9시에 새 신문이 나와요!</div>'; return; }
    el.innerHTML = `${paper(e)}
      <h2 class="sec">지난 신문 <span class="small muted" style="font-weight:500">최근 30일</span></h2>
      <div class="list">${d.list.map(x => `<a class="item np-past ${x.date === e.date ? 'on' : ''}" href="#/paper/${x.date}">
        <div class="ico">${esc(x.icon)}</div><div class="grow"><div class="t ellipsis">${esc(x.title)}</div><div class="s">제${x.no}호 · ${short(x.date)}</div></div><div class="faint">›</div></a>`).join('')}</div>`;
  }

  page('paper', { title: '가족 경제 신문', tab: 'more', render });
})();
