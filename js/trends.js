// 트렌드: 계정별 키워드 분석 → 지금 만들 주제 → 바로 만들기
import { h, fill, api, post, del, act, toast, S, num, ago, field, sel, seg } from './lib.js';
const mem = { id: null, seeds: {} };
const safe = (u) => (/^https:\/\//.test(u || '') ? u : null);
const out = (href, text) => h('a', { href: safe(href), target: '_blank', rel: 'noopener' }, text);
const li = (a, info) => h('div.li', a, h('div.small.sub', info.filter(Boolean).join(' · ')));

export default async function view(root) {
  const A = S.state.accounts;
  if (!A.length) { root.append(h('div.empty', '계정을 먼저 추가해 주세요. ', h('a', { href: '#/' }, '계정 추가'))); return {}; }
  if (!S.acct(mem.id)) mem.id = A[0].id;
  const top = h('div.panel.stack'), body = h('div'), pick = new Set(); let d = null;
  root.append(h('div', { style: { marginBottom: '20px' } }, h('h1', '트렌드'), h('p.sub', '사람들이 실제로 검색하는 말을 모아 지금 만들 주제를 고릅니다.')), top, body);

  function drawTop() {
    const inp = h('input', { type: 'text', value: mem.seeds[mem.id] ?? S.acct(mem.id).brand.topics.join(', '), placeholder: '쉼표로 나눠 10개까지', oninput: (e) => { mem.seeds[mem.id] = e.target.value; } });
    const run = act(async () => { await post('/trends/run', { account_ids: [mem.id], seeds: inp.value.split(/[,\n]/).map((s) => s.trim()).filter(Boolean) }); d.running = true; drawTop(); });
    fill(top,
      h('div.chips', A.map((a) => h('button', { type: 'button', className: 'chip' + (a.id === mem.id ? ' on' : ''), 'aria-pressed': String(a.id === mem.id), onclick: act(async () => { mem.id = a.id; pick.clear(); d = null; await refresh(); }) }, h('i', { style: { background: S.color(a) } }), a.name))),
      h('div.row', { style: { alignItems: 'end' } }, h('div.grow', { style: { minWidth: '240px' } }, field('살펴볼 키워드', inp)),
        h('button.btn.pri', { disabled: d?.running, onclick: run }, d?.running ? '분석 중' : '분석하기'),
        A.length > 1 ? h('button.btn', { onclick: act(async () => { await post('/trends/run', { account_ids: A.map((a) => a.id) }); toast(`계정 ${A.length}개를 동시에 분석합니다`); await refresh(); }) }, '모든 계정 분석') : null));
  }

  function ideas(r) {
    const opt = r.ideas.map((i) => ({ ...i })), btn = h('button.btn.pri', { disabled: true }, '고른 주제로 만들기');
    const upd = () => { btn.disabled = !pick.size; btn.textContent = pick.size ? `고른 주제 ${pick.size}개 만들기` : '고른 주제로 만들기'; };
    btn.onclick = act(async () => {
      const n = pick.size;
      for (const k of [...pick]) { const i = opt[k]; await post('/posts', { account_ids: [mem.id], topics: [i.title], type: i.format, angle: i.angle, keyword: i.keyword, instruction: i.hook ? `표지나 첫 장면 후보: ${i.hook}` : '' }); pick.delete(k); }
      toast(`${n}개를 만들기 시작했습니다`); location.hash = '#/';
    });
    const row = (i, n) => h('div.idea', h('input', { type: 'checkbox', 'aria-label': `${i.title} 고르기`, onchange: (e) => { e.target.checked ? pick.add(n) : pick.delete(n); upd(); } }),
      h('div.stack.s', h('input', { type: 'text', value: i.title, 'aria-label': '주제', oninput: (e) => { i.title = e.target.value; } }), i.hook ? h('p.small', `첫 문장: ${i.hook}`) : null, h('p.small.sub', [i.why, ...(i.evidence || []).filter((x) => !i.why.includes(x))].filter(Boolean).join(' · '))),
      h('div.stack.s', seg({ carousel: '카드뉴스', reel: '릴스' }, i.format, (v) => { i.format = v; }), h('span.small.faint', S.state.opts.angles[i.angle])));
    return h('section.panel', h('div.row.between', { style: { marginBottom: '8px' } }, h('div', h('h2', '지금 만들 주제'), h('p.small.sub', `${ago(r.at)} 분석, ${r.by === 'ai' ? 'AI가 근거를 보고 골랐습니다' : '검색어 모양을 보고 규칙으로 골랐습니다'}`)), btn),
      opt.length ? opt.map(row) : h('p.sub', '새로 만들 주제를 찾지 못했습니다. 키워드를 바꿔 보세요.'));
  }

  function table(r) {
    const g = r.keywords.some((k) => k.growth != null), box = h('div'); let all = false;
    const row = (k) => h('tr', h('td', h('div.sc', h('b', k.score), h('i', { style: { width: `${Math.max(3, k.score * 0.62)}px` } }))), h('td', h('b', k.kw)), h('td', k.intent),
      g ? h('td.num', k.growth == null ? '-' : h('span', { className: k.growth > 0 ? 'up' : 'down' }, `${k.growth > 0 ? '+' : ''}${k.growth}%`)) : null, h('td.small.sub', k.why.join(' · ') || '직접 넣은 키워드'));
    const draw = () => fill(box, h('div.scroll', h('table', h('thead', h('tr', h('th', '점수'), h('th', '검색어'), h('th', '찾는 것'), g ? h('th', '4주 변화') : null, h('th', '근거'))), h('tbody', r.keywords.slice(0, all ? 40 : 12).map(row)))),
      r.keywords.length > 12 ? h('button.btn.text.sm', { onclick: () => { all = !all; draw(); } }, all ? '접기' : `${r.keywords.length}개 모두 보기`) : null);
    draw(); return h('section.panel', h('h2', { style: { marginBottom: '10px' } }, '검색어'), box);
  }

  function marks() {
    let kind = 'youtube'; const inp = h('input', { type: 'text', placeholder: '유튜브 채널 주소나 @핸들', 'aria-label': '벤치마크 계정' });
    const s = sel({ youtube: '유튜브', instagram: '인스타그램' }, kind, (v) => { kind = v; inp.placeholder = v === 'youtube' ? '유튜브 채널 주소나 @핸들' : '인스타그램 사용자 이름'; }), o = d.report?.outliers || [];
    return h('section.panel', h('h2', '벤치마크'), h('p.small.sub', { style: { margin: '4px 0 12px' } }, '지켜볼 채널을 넣으면, 그 채널의 평소보다 유난히 잘된 콘텐츠를 찾아 줍니다.'),
      h('form.row.nowrap', { onsubmit: act(async (e) => { e.preventDefault(); d.benchmarks = await post(`/trends/${mem.id}/benchmarks`, { kind, ref: inp.value }); toast('추가했습니다. 다시 분석하면 반영됩니다'); draw(); }) }, h('div', { style: { width: '130px', flex: 'none' } }, s), inp, h('button.btn', { type: 'submit' }, '추가')),
      h('div.chips', { style: { marginTop: '12px' } }, d.benchmarks.map((b) => h('button.chip', { type: 'button', title: '누르면 뺍니다', onclick: act(async () => { d.benchmarks = await del(`/trends/${mem.id}/benchmarks/${b.id}`); draw(); }) }, b.label, h('span.faint', '빼기')))),
      h('div', { style: { marginTop: '10px' } }, o.map((v) => li(out(v.link, v.title || '(제목 없음)'), [v.from, `평소의 ${v.outlier}배`, v.views ? `조회 ${num(v.views)}` : v.likes != null ? `좋아요 ${num(v.likes)}` : '', ago(v.at)]))));
  }
  const listing = (t, sub, rows) => h('section.panel', h('h2', t), h('p.small.sub', { style: { margin: '4px 0 8px' } }, sub), rows);

  function draw() {
    const r = d.report;
    if (!r) return fill(body, h('div.empty', d.running ? '분석하는 중입니다.' : '아직 분석한 적이 없습니다. 「분석하기」를 눌러 보세요.'), marks());
    const miss = [!r.sources.naver && '네이버 검색 흐름', !r.sources.youtube && '유튜브 급상승 영상', !r.sources.ai && 'AI 주제 추천'].filter(Boolean);
    fill(body, h('div.stack', { style: { marginTop: '20px', gap: '20px' } },
      r.errors.length ? h('div.note.warn.small', '일부 자료를 받지 못했습니다: ' + r.errors.join(', ')) : null, ideas(r), table(r),
      miss.length ? h('div.note.small', `설정에 키를 넣으면 더해지는 것: ${miss.join(', ')}. `, h('a', { href: '#/settings' }, '설정 열기')) : null,
      r.hot.length || r.own.best.length ? h('div.two',
        r.hot.length ? listing('유튜브에서 빠르게 오르는 영상', '최근 30일에 올라온 영상을 하루 조회수로 줄 세웠습니다', r.hot.slice(0, 10).map((v) => li(out(`https://www.youtube.com/watch?v=${v.id}`, v.title), [v.channel, `하루 ${num(v.perDay)}회`, v.sec <= 60 ? '1분 이내' : Math.round(v.sec / 60) + '분', v.ratio >= 1 ? `구독자의 ${v.ratio}배` : '']))) : null,
        r.own.best.length ? listing('내 계정에서 잘된 글', '도달한 사람 중 저장하거나 공유한 비율', [r.own.best.map((b) => li(h('a', { href: `#/post/${b.id}` }, b.topic), [`저장·공유 ${b.rate}%`, `도달 ${num(b.reach)}`])), h('p.small.sub', { style: { marginTop: '10px' } }, r.own.byType.map((t) => `${t.key === 'reel' ? '릴스' : '카드뉴스'} 평균 ${t.rate}%`).join(' · '))]) : null) : null,
      h('div.two', marks(), listing('최근 뉴스', '최근 2주 안에 나온 관련 기사', r.news.length ? r.news.slice(0, 8).map((n) => li(out(n.link, n.title), [n.seed, ago(n.at)])) : h('p.sub', '관련 기사가 없습니다.'))),
      listing('오늘 구글 급상승', '브랜드와 관련 있는 말만 파랗게 표시합니다. 관련 없는 이슈에는 올라타지 않는 편이 낫습니다.', h('div.chips', r.rising.map((x) => h('span', { className: 'tag' + (x.related ? '' : ' gray'), title: x.news || '' }, x.word))))));
  }
  async function refresh() {
    const id = mem.id, n = await api(`/trends/${id}`); if (id !== mem.id) return;
    const changed = !d || n.report?.at !== d.report?.at || n.running !== d.running;
    d = n; if (changed) { pick.clear(); drawTop(); draw(); }
  }
  await refresh();
  return { refresh };
}
