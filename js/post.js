// 게시물 한 개: 왼쪽 미리보기, 오른쪽 편집, 아래 승인·예약
import { h, fill, api, post, patch, del, act, toast, S, who, badge, when, toInput, fromInput, field, sel, ask, upload, pickFile, num } from './lib.js';

const ITEMS = { list: ['굵은 글씨', '설명'], steps: ['할 일', '설명'], compare: ['왼쪽 칸', '오른쪽 칸'], check: ['확인할 것', '설명'] };
const BODY = ['cover', 'point', 'number', 'cta'];
const NEW_CARD = { layout: 'point', kicker: '', title: '', highlight: '', body: '', items: [], left: '', right: '', number: '', action: '', source: '' };
const NEW_SCENE = { layout: 'point', title: '', highlight: '', items: [], number: '', narration: '', clip_query: '', clip: '' };
const METRICS = [['reach', '도달'], ['views', '조회'], ['saved', '저장'], ['shares', '공유'], ['likes', '좋아요'], ['comments', '댓글'], ['follows', '팔로우']];

export default async function view(root, { id }) {
  let p = await api(`/posts/${id}`), c = structuredClone(p.content), dirty = false, at = 0;
  const reel = p.type === 'reel', a = () => S.acct(p.account_id), locked = () => ['publishing', 'published', 'making'].includes(p.status) || !c;
  const head = h('div'), stage = h('div.stage'), form = h('div.stack.l'), bar = h('div.barwrap'), itemBox = h('div');
  root.append(head, h('div.post', stage, h('div', form, bar)));
  const list = () => (reel ? c?.scenes : c?.cards) || [];
  const touch = () => { if (!dirty) { dirty = true; drawBar(); drawStage(); } };
  const bind = (o, k, tag = 'input', props = {}) => h(tag, { ...(tag === 'input' ? { type: 'text' } : {}), value: o[k] ?? '', disabled: locked(), oninput: (e) => { o[k] = e.target.value; touch(); }, ...props });
  const small = (t, fn, off) => h('button.btn.text.sm', { type: 'button', disabled: !!off, onclick: fn }, t);

  function drawHead() {
    fill(head, h('div', { style: { marginBottom: '22px' } },
      h('p.small', h('a.sub', { href: '#/', style: { textDecoration: 'none' } }, '← 목록')), h('h1', { style: { margin: '6px 0 4px' } }, p.topic),
      h('div.row', who(a()), badge(p), p.status === 'scheduled' ? h('span.small.sub', when(p.scheduled_at)) : null, p.permalink ? h('a.small', { href: p.permalink, target: '_blank', rel: 'noopener' }, '인스타그램에서 보기') : null)));
  }

  function drawStage() {
    const m = p.media, old = dirty || !p.fresh, kids = [];
    if (reel) kids.push(m?.video ? h('video', { src: `media/${m.video}`, poster: `media/${m.cover}`, controls: true, playsInline: true, className: old ? 'stale' : '' }) : h('div.ph', p.busy || p.status === 'making' ? '영상을 만드는 중입니다' : p.error || '아직 영상이 없습니다'));
    else {
      const f = m?.files?.[at];
      kids.push(f ? h('img', { src: `media/${f}`, alt: c?.cards?.[at]?.title || '', className: 'big' + (old ? ' stale' : '') }) : h('div.ph', m ? '저장하면 이미지가 만들어집니다' : p.busy || p.status === 'making' ? '카드를 만드는 중입니다' : p.error || '아직 이미지가 없습니다'));
    }
    kids.push(h('div.strip', list().map((_, i) => h('button', {
      type: 'button', className: i === at ? 'on' : '', 'aria-label': `${i + 1}번 ${reel ? '장면' : '카드'}`, style: !reel && m?.files?.[i] ? { backgroundImage: `url("media/${m.files[i]}")` } : {},
      onclick: () => { at = i; drawStage(); drawItem(); },
    }, reel || !m?.files?.[i] ? i + 1 : ''))));
    if (p.busy) kids.push(h('p.small.sub', '새로 만드는 중입니다. 끝나면 자동으로 바뀝니다.')); else if (old && m) kids.push(h('p.small.sub', '흐린 화면은 고치기 전 모습입니다.'));
    if (m?.notes?.length) kids.push(h('div.note.warn.small', m.notes.map((n) => h('p', n))));
    const cr = [...(c?.photos || []), ...(m?.credits || [])].filter((x) => x.credit);
    if (cr.length) kids.push(h('p.small.faint', '사진·영상: ', cr.map((x, i) => [i ? ', ' : '', x.link ? h('a', { href: x.link, target: '_blank', rel: 'noopener' }, x.credit) : x.credit])));
    // 영상은 다시 그리면 재생이 끊기므로 같은 파일이면 그대로 둔다
    const v = stage.querySelector('video');
    if (reel && v && m?.video && v.getAttribute('src') === `media/${m.video}`) { v.className = old ? 'stale' : ''; kids[0] = v; }
    stage.replaceChildren(...kids);
  }

  // ── 카드/장면 한 개 ──
  function change(fn) { fn(list()); at = Math.max(0, Math.min(at, list().length - 1)); touch(); drawStage(); drawItem(); }
  const move = (d) => () => change((L) => { const j = at + d; [L[at], L[j]] = [L[j], L[at]]; at = j; });
  const add = () => change((L) => { L.splice(at + 1, 0, structuredClone(reel ? NEW_SCENE : NEW_CARD)); at++; });
  const drop = () => change((L) => L.splice(at, 1));
  function itemsEditor(k, cols) {
    const one = cols.length === 1, box = h('div', { className: 'items' + (one ? ' one' : '') });
    const row = (x, i) => h('div',
      one ? h('input', { type: 'text', value: x, disabled: locked(), placeholder: cols[0], 'aria-label': `${cols[0]} ${i + 1}`, oninput: (e) => { k.items[i] = e.target.value; touch(); } })
        : [bind(x, 'head', 'input', { placeholder: cols[0], 'aria-label': `${cols[0]} ${i + 1}` }), bind(x, 'text', 'input', { placeholder: cols[1], 'aria-label': `${cols[1]} ${i + 1}` })],
      locked() ? null : small('빼기', () => { k.items.splice(i, 1); touch(); draw(); }));
    const draw = () => fill(box, k.items.map(row), locked() || k.items.length >= (one ? 4 : 6) ? null : h('div', { style: { display: 'block' } }, small('항목 추가', () => { k.items.push(one ? '' : { head: '', text: '' }); touch(); draw(); })));
    draw(); return box;
  }
  function clipBox(k) {
    return h('div.stack.s', h('span.small.sub', { style: { fontWeight: 600 } }, '내 영상 쓰기'), k.clip
      ? h('div.row', h('span.tag.ok', '내 영상 사용'), locked() ? null : h('button.btn.sm', { type: 'button', onclick: () => { k.clip = ''; touch(); drawItem(); } }, '빼기'))
      : h('div', h('button.btn.sm', { type: 'button', disabled: locked(), onclick: act(async () => { const [f] = await pickFile('video/mp4,video/quicktime'); if (!f) return; toast('올리는 중입니다'); k.clip = (await upload(f)).path; touch(); drawItem(); }) }, '영상 올리기')));
  }
  function drawItem() {
    const k = list()[at]; if (!k) return fill(itemBox, h('button.btn', { onclick: add }, reel ? '장면 추가' : '카드 추가'));
    const L = k.layout, lay = sel(reel ? S.state.opts.scenes : S.state.opts.layouts, L, (v) => { k.layout = v; touch(); drawItem(); }); lay.disabled = locked();
    const tools = locked() ? null : h('div.row', { style: { gap: '2px' } }, small('앞으로', move(-1), at === 0), small('뒤로', move(1), at === list().length - 1), small('뒤에 추가', add), small('삭제', drop));
    const box = (t, el) => h('div.stack.s', h('span.small.sub', { style: { fontWeight: 600 } }, t), el);
    fill(itemBox, h('div.stack', h('div.row.between', h('h2', `${at + 1}번 ${reel ? '장면' : '카드'}`), tools), reel ? [
      h('div.grid2', field('종류', lay), field('강조할 말', bind(k, 'highlight'), '화면 글씨 안에 있는 낱말')),
      field('화면 글씨', bind(k, 'title', 'textarea', { rows: 2 })),
      L === 'number' ? field('큰 숫자', bind(k, 'number')) : null,
      L === 'list' ? box('목록', itemsEditor(k, ['항목'])) : null,
      field('읽어 줄 말 (자막)', bind(k, 'narration', 'textarea', { rows: 3 })),
      h('div.grid2', field('배경 영상 검색어 (영어)', bind(k, 'clip_query'), S.state.checks.stock ? 'Pexels에서 찾아 넣습니다' : 'Pexels 키가 없어 색 배경으로 나갑니다'), clipBox(k)),
    ] : [
      h('div.grid3', field('종류', lay), field('위쪽 작은 글씨', bind(k, 'kicker')), field('강조할 말', bind(k, 'highlight'), '제목 안에 있는 낱말')),
      field('제목', bind(k, 'title', 'textarea', { rows: 3 })),
      L === 'number' ? field('큰 숫자', bind(k, 'number')) : null,
      L === 'compare' ? h('div.grid2', field('왼쪽 칸 이름', bind(k, 'left')), field('오른쪽 칸 이름', bind(k, 'right'))) : null,
      ITEMS[L] ? box('내용', itemsEditor(k, ITEMS[L])) : null,
      BODY.includes(L) ? field('본문', bind(k, 'body', 'textarea', { rows: 3 })) : null,
      L === 'cta' ? field('버튼 문구', bind(k, 'action')) : null,
      !['cover', 'cta'].includes(L) ? field('출처', bind(k, 'source'), '수치나 제도를 썼다면 적어 주세요') : null,
    ]));
  }

  // ── 본문·디자인 ──
  function photoBox() {
    const box = h('div.stack.s');
    const draw = () => fill(box, h('span.small.sub', { style: { fontWeight: 600 } }, '사진 (첫 장은 표지에 들어갑니다)'),
      h('div.photos', (c.photos || []).map((x, i) => h('figure', { style: { backgroundImage: `url("${x.path.replace('cache/stock', 'stock')}")` } }, locked() ? null : h('button', { type: 'button', onclick: () => { c.photos.splice(i, 1); touch(); draw(); } }, '빼기')))),
      locked() ? null : h('div.row',
        h('button.btn.sm', { type: 'button', onclick: act(async () => { const fs = await pickFile('image/jpeg,image/png,image/webp', true); for (const f of fs) c.photos = [...(c.photos || []), { path: (await upload(f)).path, credit: '', link: '' }]; touch(); draw(); }) }, '내 사진 올리기'),
        S.state.checks.stock ? h('button.btn.sm', { type: 'button', onclick: act(async () => { const r = await api(`/photos?q=${encodeURIComponent(c.photo_query || 'desk notebook')}&seed=${Math.floor(Math.random() * 99)}`); if (!r.length) throw new Error('사진을 찾지 못했습니다. 검색어를 바꿔 주세요'); c.photos = r.slice(0, 3); touch(); draw(); }) }, '다른 사진 찾기') : null));
    draw(); return box;
  }
  const insights = (i) => h('div.panel.stack', h('h2', '성과'), h('div.nums', METRICS.filter(([k]) => i[k] != null).map(([k, t]) => h('div', h('b', num(i[k])), h('span', t))), i.ig_reels_avg_watch_time ? h('div', h('b', (i.ig_reels_avg_watch_time / 1000).toFixed(1) + '초'), h('span', '평균 시청')) : null));
  function drawForm() {
    if (!c) return fill(form, h('div.panel', h('p', p.status === 'making' ? '글을 쓰는 중입니다. 보통 1분 안팎 걸립니다.' : p.error || '내용이 없습니다.')));
    drawItem();
    const o = S.state.opts, cnt = h('span.small.faint');
    const count = () => { cnt.textContent = `${((c.caption || '').length + (c.hashtags || []).reduce((s, t) => s + t.length + 2, 2)).toLocaleString()} / 2,200자`; }; count();
    const choose = (label, opts, key) => { const s = sel(opts, c[key] ?? '', (v) => { c[key] = v; touch(); if (key === 'theme') drawForm(); }); s.disabled = locked(); return field(label, s); };
    const music = c.bgm?.startsWith('uploads/') ? { ...o.bgms, [c.bgm]: '내 음악' } : o.bgms;
    fill(form,
      p.error ? h('div', { className: 'note ' + (p.status === 'failed' ? 'bad' : 'warn') }, p.error) : null, p.insights ? insights(p.insights) : null,
      h('div.panel', itemBox),
      h('div.panel.stack', h('div.row.between', h('h2', '본문과 해시태그'), cnt),
        bind(c, 'caption', 'textarea', { rows: 9, 'aria-label': '본문', oninput: (e) => { c.caption = e.target.value; touch(); count(); } }),
        field('해시태그', h('input', { type: 'text', value: (c.hashtags || []).map((t) => '#' + t).join(' '), disabled: locked(), oninput: (e) => { c.hashtags = e.target.value.split(/[\s,#]+/).filter(Boolean); touch(); count(); } }), '5개까지')),
      h('div.panel.stack', h('h2', reel ? '소리와 화면' : '디자인'),
        reel ? h('div.grid3', choose('목소리', o.voices, 'voice'), choose('배경음악', music, 'bgm'), choose('영상 방식', { '': `설정대로 (${S.state.settings.video_engine === 'higgsfield' ? '힉스필드' : '무료'})`, free: '무료 방식', higgsfield: '힉스필드' }, 'engine'))
          : h('div.grid2', choose('디자인', o.themes, 'theme'), c.theme === 'photo' ? field('사진 검색어 (영어)', bind(c, 'photo_query')) : null),
        !reel && c.theme === 'photo' ? photoBox() : null,
        reel && !locked() ? h('div', h('button.btn.sm', { type: 'button', onclick: act(async () => { const [f] = await pickFile('.mp3,.m4a,.wav'); if (f) { c.bgm = (await upload(f)).path; touch(); drawForm(); } }) }, '내 음악 올리기')) : null));
  }

  // ── 아래 막대: 저장, 승인, 예약 ──
  async function save() { p = await patch(`/posts/${id}`, { rev: p.rev, content: c }); c = structuredClone(p.content); dirty = false; draw(); }
  const undo = () => { c = structuredClone(p.content); dirty = false; draw(); };
  const kill = act(async () => {
    if (!(await ask('이 글을 지울까요?', p.status === 'published' ? '기록만 지워지고 인스타그램의 글은 그대로 남습니다.' : '만든 이미지와 글이 함께 지워집니다. 되돌릴 수 없습니다.', '지우기', { danger: true }))) return;
    dirty = false; await del(`/posts/${id}`); location.hash = '#/';
  });
  const toReel = act(async () => { if (dirty) throw new Error('먼저 저장해 주세요'); const r = await post(`/posts/${id}/to-reel`); toast('카드 내용으로 릴스를 만들기 시작했습니다'); location.hash = `#/post/${r.id}`; });
  const rewrite = act(async () => { const w = await ask('다시 쓸까요?', '지금 내용은 새 글로 바뀝니다.', '다시 쓰기', { input: '바라는 점 (없으면 비워 두세요)' }); if (w) { await post(`/posts/${id}/rewrite`, { instruction: w === true ? '' : w }); await refresh(); } });
  const rerender = act(async () => { await post(`/posts/${id}/rerender`); await refresh(); });
  const posted = act(async () => { const l = await ask('인스타그램에 직접 올리셨나요?', '발행됨으로 표시하고 더 올리지 않습니다.', '직접 올림', { input: '게시물 주소 (선택)' }); if (l) { await post(`/posts/${id}/posted`, { link: l === true ? '' : l }); await refresh(); } });
  const unschedule = act(async () => { await post(`/posts/${id}/unschedule`); toast('예약을 풀었습니다'); await refresh(); });
  const go = (w, sure) => act(async () => {
    if (sure && !(await ask('지금 바로 올릴까요?', `@${a().ig_username || a().name} 계정에 바로 올라갑니다.`, '올리기'))) return;
    const r = await post(`/posts/${id}/approve`, { when: typeof w === 'function' ? w() : w }); toast(r.text === '지금' ? '발행을 시작했습니다' : `${r.text}에 예약했습니다`); await refresh();
  });
  // 같은 말이 카드마다 되풀이되면 한 줄로 묶는다
  const merge = (L) => { const g = new Map(); for (const { msg } of L) { const m = msg.match(/^(\d+)번 (카드|장면)(:|에) (.+)$/); const k = m ? `${m[2]}${m[3]} ${m[4]}` : msg; g.set(k, [...(g.get(k) || []), ...(m ? [m[1]] : [])]); } return [...g].map(([k, n]) => ({ msg: n.length ? `${n.join(', ')}번 ${k}` : k })); };
  const note = (kind, title, L) => L.length ? h(`div.note.${kind}.small`, h('b', title), h('ul', L.slice(0, 6).map((i) => h('li', i.msg)), L.length > 6 ? h('li', `외 ${L.length - 6}건`) : null)) : null;

  function drawBar() {
    const zip = (cls) => h(`a.btn${cls}`, { href: `api/posts/${id}/zip` }, '파일 받기');
    if (p.status === 'making') return fill(bar, h('div.bar.row.between', h('span.sub', '만드는 중입니다'), h('button.btn.text.danger', { onclick: kill }, '취소하고 지우기')));
    if (p.status === 'published') return fill(bar, h('div.bar.row', p.media ? zip('') : null, reel ? null : h('button.btn', { onclick: toReel }, '릴스로도 만들기'), h('button.btn.text.danger', { onclick: kill }, '기록 지우기')));
    if (p.status === 'publishing') return fill(bar, h('div.bar', '인스타그램에 올리는 중입니다.'));
    if (!c) return fill(bar, h('div.bar.row', S.state.checks.ai ? h('button.btn.pri', { onclick: rewrite }, '다시 쓰기') : null, h('button.btn.text.danger', { onclick: kill }, '지우기')));
    if (dirty) return fill(bar, h('div.bar.row.between', h('span', p.status === 'scheduled' ? '저장하면 예약이 풀리고 다시 승인해야 합니다' : '고친 내용이 있습니다'), h('div.row', h('button.btn', { onclick: undo }, '되돌리기'), h('button.btn.pri', { onclick: act(save) }, reel ? '저장하고 영상 다시 만들기' : '저장하고 다시 그리기'))));
    const blocks = p.issues.filter((i) => i.level === 'block'), warns = p.issues.filter((i) => i.level === 'warn'), next = a().next_slot, off = !!blocks.length || !p.fresh || p.busy, waiting = p.status === 'scheduled';
    const t = h('input', { type: 'datetime-local', value: toInput(p.scheduled_at > Date.now() ? p.scheduled_at : next || Date.now() + 3600_000), min: toInput(Date.now()), style: { width: 'auto' }, 'aria-label': '예약 시각' });
    fill(bar, h('div.bar.stack', note('bad', '고쳐야 예약할 수 있습니다', merge(blocks)), note('warn', '한 번 더 확인해 주세요', merge(warns)),
      p.uncertain ? h('div.note.bad.small', '이 글은 이미 올라갔을 수 있습니다. 인스타그램 앱에서 먼저 확인해 주세요. 다시 예약하면 프로그램이 올라간 글을 먼저 찾아보고, 있으면 다시 올리지 않습니다.') : null,
      waiting ? h('div.row.between', h('b', `${when(p.scheduled_at)}에 올라갑니다`), h('div.row', t, h('button.btn', { onclick: go(() => fromInput(t.value)) }, '시각 바꾸기'), h('button.btn', { onclick: unschedule }, '예약 풀기')))
        : h('div.row.between', h('button.btn.pri.big', { disabled: off || !next, onclick: go('next') }, next ? `승인하고 예약 · ${when(next)}` : '발행 시간표를 먼저 정해 주세요'), h('div.row', t, h('button.btn', { disabled: off, onclick: go(() => fromInput(t.value)) }, '이 시각에 예약'), h('button.btn', { disabled: off, onclick: go('now', true) }, '지금 올리기'))),
      h('div.row', { style: { gap: '2px' } }, p.media ? zip('.text') : null, ...(waiting ? [] : [S.state.checks.ai ? h('button.btn.text', { onclick: rewrite }, '다시 쓰기') : null, h('button.btn.text', { onclick: rerender }, '다시 만들기'), h('button.btn.text', { onclick: posted }, '직접 올림')]), reel ? null : h('button.btn.text', { onclick: toReel }, '릴스로도 만들기'), h('button.btn.text.danger', { onclick: kill }, '지우기'))));
  }

  function draw() { at = Math.max(0, Math.min(at, list().length - 1)); drawHead(); drawStage(); drawForm(); drawBar(); }
  async function refresh() {
    let n; try { n = await api(`/posts/${id}`); } catch { dirty = false; location.hash = '#/'; return; }
    // 고치는 중이면 입력칸은 건드리지 않는다
    if (dirty) { p = { ...p, media: n.media, busy: n.busy, fresh: n.fresh }; drawStage(); return; }
    const key = (x) => JSON.stringify([x.rev, x.status, x.media, x.busy, x.fresh, x.error, x.insights, x.scheduled_at, x.issues]);
    if (key(n) === key(p)) { p = n; return; }
    p = n; c = structuredClone(n.content); draw();
  }
  draw();
  return { refresh, dirty: () => dirty, leave: async () => !dirty || !!(await ask('저장하지 않고 나갈까요?', '고친 내용이 사라집니다.', '나가기')) };
}
