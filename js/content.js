// 콘텐츠: 새로 만들기 + 확인할 글 / 예약됨 / 발행됨
import { h, fill, api, post, act, toast, S, who, badge, when, ago, field, sel, seg } from './lib.js';

const TABS = { review: ['확인할 글', 'making,review,failed,missed'], scheduled: ['예약됨', 'scheduled,publishing'], published: ['발행됨', 'published'] };
const EMPTY = { review: '확인할 글이 없습니다. 위에 주제를 적어 만들거나, 트렌드에서 주제를 골라 보세요.', scheduled: '예약된 글이 없습니다.', published: '아직 발행한 글이 없습니다.' };
const mem = { tab: 'review', type: 'carousel', accts: null, filter: '' };
const clamp2 = { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' };

export function presetPicker(done) {
  const pick = new Set();
  return h('div.stack',
    h('div.chips', S.state.opts.presets.map((p) => h('button.chip', { type: 'button', 'aria-pressed': 'false', onclick: (e) => { pick.has(p.id) ? pick.delete(p.id) : pick.add(p.id); e.currentTarget.classList.toggle('on'); e.currentTarget.setAttribute('aria-pressed', String(pick.has(p.id))); } }, p.id === 'blank' ? '직접 만들기' : p.name))),
    h('div', h('button.btn.pri', { onclick: act(async () => { if (!pick.size) throw new Error('하나 이상 골라 주세요'); for (const id of pick) await post('/accounts', { preset: id }); await done(); }) }, '계정 추가')));
}
const onboarding = () => h('div.panel.stack', { style: { maxWidth: '640px', margin: '6vh auto' } },
  h('h1', '어떤 계정을 운영하나요?'), h('p.sub', '여러 개를 골라도 됩니다. 색, 로고, 말투, 금지 표현, 주제가 채워진 상태로 시작하고 나중에 모두 고칠 수 있습니다.'),
  presetPicker(async () => { dispatchEvent(new HashChangeEvent('hashchange')); }));

function todo() {
  const c = S.state.checks, L = [], re = S.state.accounts.filter((a) => a.status === 'reconnect');
  if (!c.ai) L.push('Claude 키가 없어 글은 빈칸을 채우는 뼈대로만 만들어집니다');
  if (!S.state.accounts.some((a) => a.status === 'ok')) L.push('인스타그램이 아직 연결되지 않았습니다');
  if (!c.media) L.push('발행 통로가 없어 예약발행을 할 수 없습니다');
  if (S.state.server.onServer && S.state.server.admin.first) L.push('처음 비밀번호를 그대로 쓰고 있습니다. 설정 맨 아래에서 바꿔 주세요');
  if (re.length) L.push(`다시 연결할 계정: ${re.map((a) => a.name).join(', ')}`);
  if (!c.ffmpeg) L.push('ffmpeg이 없어 영상을 만들 수 없습니다');
  if (!c.chrome) L.push('크롬이 없어 카드와 영상을 만들 수 없습니다');
  return L.length ? h('div.note.warn.row.between', h('ul', { style: { margin: 0 } }, L.map((t) => h('li', t))), h('a.btn.sm', { href: '#/settings' }, '설정 열기')) : null;
}

function composer() {
  const A = S.state.accounts;
  mem.accts ??= new Set();
  for (const id of mem.accts) if (!S.acct(id)) mem.accts.delete(id);
  if (!mem.accts.size) mem.accts.add(A[0].id);
  const o = { angle: 'auto', count: 8, seconds: 35, theme: '', refs: '', instruction: '' };
  const topic = h('textarea', { rows: 2, placeholder: '예) 대학원 연구계획서 첫 문단 쓰는 법' }), size = h('div'), btn = h('button.btn.pri.big', { type: 'submit' });
  const topics = () => topic.value.split('\n').map((s) => s.trim()).filter(Boolean);
  const label = () => { const n = Math.max(1, topics().length) * mem.accts.size; btn.textContent = n > 1 ? `${n}개 한꺼번에 만들기` : '만들기'; };
  const drawSize = () => fill(size, mem.type === 'carousel'
    ? field('카드 수', sel(Object.fromEntries([6, 7, 8, 9, 10, 12, 15, 20].map((n) => [n, n + '장'])), o.count, (v) => { o.count = +v; }))
    : field('길이', sel({ 20: '20초 안팎', 35: '35초 안팎', 60: '1분 안팎', 90: '1분 30초' }, o.seconds, (v) => { o.seconds = +v; })));
  topic.oninput = label; drawSize(); label();
  const chips = h('div.chips', { role: 'group', 'aria-label': '계정' }, A.map((a) => h('button.chip', {
    type: 'button', className: 'chip' + (mem.accts.has(a.id) ? ' on' : ''), 'aria-pressed': String(mem.accts.has(a.id)),
    onclick: (e) => {
      if (mem.accts.has(a.id)) { if (mem.accts.size === 1) return; mem.accts.delete(a.id); } else mem.accts.add(a.id);
      e.currentTarget.classList.toggle('on'); e.currentTarget.setAttribute('aria-pressed', String(mem.accts.has(a.id))); label();
    },
  }, h('i', { style: { background: S.color(a) } }), a.name)));
  return h('form.panel.stack', { onsubmit: act(async (e) => {
    e.preventDefault(); if (!topics().length) { topic.focus(); throw new Error('주제를 적어 주세요'); }
    const r = await post('/posts', { type: mem.type, account_ids: [...mem.accts], topics: topics(), ...o });
    topic.value = ''; label(); mem.tab = 'review'; toast(`${r.ids.length}개를 만들기 시작했습니다`);
  }) },
  h('div.row.between', h('h2', '새로 만들기'), seg({ carousel: '카드뉴스', reel: '릴스' }, mem.type, (v) => { mem.type = v; drawSize(); })),
  field('주제', topic, '여러 개를 만들려면 한 줄에 하나씩 적으세요'),
  h('div.row.between', chips, btn),
  h('details', h('summary', '자세히 정하기'), h('div.stack',
    h('div.grid3', field('구성', sel(S.state.opts.angles, o.angle, (v) => { o.angle = v; })), size, field('디자인', sel({ '': '계정 기본값', ...S.state.opts.themes }, '', (v) => { o.theme = v; }))),
    field('참고자료', h('textarea', { rows: 3, placeholder: '모집요강, 우리 자료, 기사 본문을 붙여 넣으면 그 안의 사실만 씁니다', oninput: (e) => { o.refs = e.target.value; } })),
    field('추가 요청', h('input', { type: 'text', placeholder: '예) 학부모가 읽는다고 생각하고', oninput: (e) => { o.instruction = e.target.value; } })))));
}

export default async function view(root) {
  if (!S.state.accounts.length) { root.append(onboarding()); return {}; }
  const warn = h('div'), tabs = h('div.tabs', { role: 'tablist' }), bulk = h('div.right.row'), list = h('div'), picked = new Set();
  let data = [];
  root.append(h('div.stack', warn, composer()), tabs, list);

  function drawTabs() {
    const c = S.state.counts, n = { review: (c.review || 0) + (c.failed || 0) + (c.missed || 0) + (c.making || 0), scheduled: (c.scheduled || 0) + (c.publishing || 0), published: c.published || 0 };
    fill(tabs, Object.entries(TABS).map(([k, [t]]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(mem.tab === k), className: mem.tab === k ? 'on' : '', onclick: () => { mem.tab = k; picked.clear(); refresh(); } }, `${t} ${n[k]}`)), bulk);
  }
  async function approvePicked() {
    const r = await post('/posts/approve-many', { ids: [...picked] }); picked.clear();
    if (r.no.length) toast(`${r.ok.length}개 예약, ${r.no.length}개는 남았습니다: ${r.no[0].reason}`, true); else toast(`${r.ok.length}개를 빈 시간에 차례로 예약했습니다`);
    await refresh();
  }
  function drawBulk() {
    const ready = data.filter((p) => p.status === 'review' && p.fresh), all = picked.size === ready.length;
    fill(bulk,
      mem.tab === 'review' && ready.length ? [
        picked.size ? h('button.btn.sm.pri', { type: 'button', onclick: act(approvePicked) }, `선택한 ${picked.size}개 예약`) : null,
        h('button.btn.sm.text', { type: 'button', onclick: () => { if (all) picked.clear(); else ready.forEach((p) => picked.add(p.id)); draw(); } }, all ? '선택 풀기' : '모두 선택')] : null,
      S.state.accounts.length > 1 ? h('div', { style: { width: '150px' } }, sel({ '': '모든 계정', ...Object.fromEntries(S.state.accounts.map((a) => ['a' + a.id, a.name])) }, mem.filter, (v) => { mem.filter = v; picked.clear(); refresh(); })) : null);
  }
  const line = (p) => p.status === 'scheduled' ? when(p.scheduled_at)
    : p.status === 'published' ? when(p.published_at) + (p.insights?.reach ? ` · 도달 ${p.insights.reach.toLocaleString()}` : '')
      : p.error && p.status !== 'making' ? p.error : ago(p.updated_at);
  const item = (p) => h('article.pc',
    p.status === 'review' && p.fresh ? h('label.sel', { title: '선택' }, h('input', { type: 'checkbox', checked: picked.has(p.id), 'aria-label': `${p.topic} 선택`, onchange: (e) => { e.target.checked ? picked.add(p.id) : picked.delete(p.id); drawBulk(); } })) : null,
    h('a', { href: `#/post/${p.id}` },
      h(`div.th.${p.type}`, { style: p.media?.cover ? { backgroundImage: `url("media/${p.media.cover}")` } : {} },
        p.media?.cover ? null : p.status === 'making' ? '만드는 중' : '아직 이미지가 없습니다',
        h('span.k', p.type === 'reel' ? (p.media?.duration ? `릴스 ${Math.round(p.media.duration)}초` : '릴스') : p.count ? `${p.count}장` : '카드뉴스')),
      h('div.b', h('div.row.between', who(S.acct(p.account_id)), badge(p)), h('strong', p.topic), h('span.small.sub', { style: clamp2 }, line(p)))));
  function draw() { drawTabs(); drawBulk(); fill(list, data.length ? h('div.cards', data.map(item)) : h('div.empty', EMPTY[mem.tab])); }
  async function refresh() {
    const my = mem.tab, f = mem.filter, d = await api(`/posts?status=${TABS[my][1]}${f ? `&account=${f.slice(1)}` : ''}`);
    if (my !== mem.tab || f !== mem.filter) return;
    data = my === 'scheduled' ? d.sort((a, b) => a.scheduled_at - b.scheduled_at) : d;
    for (const id of picked) if (!data.some((p) => p.id === id && p.status === 'review')) picked.delete(id);
    fill(warn, todo()); draw();
  }
  await refresh();
  return { refresh };
}
