// 계정·설정: 계정 연결, 브랜드, 시간표, 외부 서비스 키
import { h, fill, api, post, patch, del, act, toast, S, field, sel, seg, ask, upload, pickFile } from './lib.js';
import { presetPicker } from './content.js';

const DOW = { 1: '월', 2: '화', 3: '수', 4: '목', 5: '금', 6: '토', 0: '일' };
const open = { acct: null, part: '', add: false }; // 펼쳐 둔 곳은 화면을 새로 그려도 유지한다
const link = (href, t) => h('a', { href, target: '_blank', rel: 'noopener' }, t);
const logoUrl = (p) => (p ? (p.startsWith('brands/') ? p : 'uploads/' + p) : '');

export default async function view(root) {
  const gap = { style: { marginTop: '20px' } }, accts = h('section.panel'), sets = h('section.panel', gap), me = h('section.panel', gap), dirty = new Set();
  root.append(h('div', { style: { marginBottom: '20px' } }, h('div.row.between', h('h1', '계정·설정'), link('guide.html', '사용설명서')), h('p.sub', '키와 토큰은 암호로 바꿔 이 프로그램 안에만 저장하고, 저장한 뒤에는 화면에 다시 보여 주지 않습니다.')), accts, sets, me);

  // ── 계정 ──
  const toggle = (id, part) => () => { const same = open.acct === id && open.part === part; open.acct = same ? null : id; open.part = part; dirty.delete('acct'); drawAccts(); };
  function state(a) {
    if (a.status === 'ok') return h('span.tag.ok', '연결됨');
    if (a.status === 'reconnect') return h('span.tag.bad', '다시 연결 필요');
    return h('span.tag.gray', '연결 전');
  }
  function row(a) {
    const b = a.brand, on = (p) => open.acct === a.id && open.part === p, days = a.slots.length;
    const tab = (p, t) => h('button.btn.sm', { type: 'button', 'aria-expanded': String(on(p)), onclick: toggle(a.id, p) }, on(p) ? '닫기' : t);
    return h('div.acct.stack',
      h('div.row.between',
        h('div.row', h('span.dot', { style: { background: b.colors.primary, color: '#fff' } }, b.name.slice(0, 1)),
          h('div', h('div.row', { style: { gap: '8px' } }, h('b', a.name), state(a)),
            h('p.small.sub', [a.ig_username ? '@' + a.ig_username : '', a.status_note, days ? `일주일에 ${days}번 발행` : '시간표 없음', a.status === 'ok' && a.token_expires ? '로그인은 자동으로 연장됩니다' : ''].filter(Boolean).join(' · ')))),
        h('div.row', { style: { gap: '6px' } }, tab('connect', a.status === 'ok' ? '연결 관리' : '인스타그램 연결'), tab('slots', '시간표'), tab('brand', '브랜드'))),
      on('connect') ? connect(a) : on('slots') ? slots(a) : on('brand') ? brand(a) : null);
  }

  function connect(a) {
    if (a.status === 'ok') return h('div.note.row.between', h('span', `@${a.ig_username}에 연결돼 있습니다. 연결을 풀면 예약된 글은 발행되지 않습니다.`),
      h('button.btn.sm', { onclick: act(async () => { if (await ask('연결을 풀까요?', `@${a.ig_username}에 예약된 글이 있으면 발행되지 않습니다.`, '연결 풀기')) { await post(`/accounts/${a.id}/disconnect`); await reload(); } }) }, '연결 풀기'));
    const t = h('input', { type: 'password', autocomplete: 'off', placeholder: 'IGAA로 시작하는 긴 글자', 'aria-label': '액세스 토큰' });
    const oauth = S.state.checks.oauth ? h('button.btn.pri', { type: 'button', onclick: act(async () => { location.href = (await post(`/accounts/${a.id}/login`)).url; }) }, '인스타그램으로 로그인') : null;
    return h('div.note.stack', { style: { padding: '18px 20px' } },
      oauth ? h('div.row', oauth, h('span.small.sub', '또는 아래처럼 토큰을 붙여 넣어도 됩니다')) : null,
      h('ol.how',
        h('li', '인스타그램 앱에서 이 계정을 ', h('b', '프로페셔널 계정'), '(비즈니스나 크리에이터)으로 바꿉니다. 무료이고, 공개 계정이어야 합니다.'),
        h('li', link('https://developers.facebook.com/apps/', 'Meta 개발자 사이트'), '에서 앱을 하나 만들고 Instagram 제품을 추가합니다. 앱은 계정이 여러 개여도 하나면 됩니다.'),
        h('li', '앱 안의 ', h('b', 'Instagram > Instagram 로그인을 통한 API 설정'), '에서 계정을 추가하고 ', h('b', '토큰 생성'), '을 누릅니다. ', link('guide.html#instagram', '자세한 순서')),
        h('li', '나온 토큰을 복사해 아래에 붙여 넣습니다. 비밀번호는 이 프로그램에 적지 않습니다.')),
      h('form.row.nowrap', { onsubmit: act(async (e) => { e.preventDefault(); const r = await post(`/accounts/${a.id}/connect`, { token: t.value }); t.value = ''; open.acct = null; toast(`@${r.username} 연결됨${r.followers != null ? `, 팔로워 ${r.followers.toLocaleString()}명` : ''}`); await reload(); }) }, t, h('button.btn.pri', { type: 'submit' }, '연결')));
  }

  function slots(a) {
    const L = structuredClone(a.slots), box = h('div.slots'); let auto = a.autodraft;
    const mark = () => dirty.add('acct');
    const draw = () => fill(box, L.map((s, i) => h('div.slot', sel(DOW, s.dow, (v) => { s.dow = +v; mark(); }), h('input', { type: 'time', value: s.time, 'aria-label': `${i + 1}번째 시각`, onchange: (e) => { s.time = e.target.value; mark(); } }), h('button', { type: 'button', onclick: () => { L.splice(i, 1); mark(); draw(); } }, '빼기'))),
      h('button.btn.sm', { type: 'button', onclick: () => { L.push({ dow: 1, time: L.at(-1)?.time || '19:00' }); mark(); draw(); } }, '시각 추가'));
    draw();
    return h('div.note.stack', { style: { padding: '18px 20px' } }, h('p.small.sub', '글을 승인하면 이 시각의 빈자리에 차례로 들어갑니다. 한국 시간 기준입니다.'), box,
      h('label.row.nowrap', { style: { alignItems: 'flex-start' } }, h('input', { type: 'checkbox', checked: auto, disabled: !S.state.checks.ai, style: { marginTop: '4px' }, onchange: (e) => { auto = e.target.checked; mark(); } }),
        h('span', '빈자리가 있으면 초안을 미리 써 두기', h('br'), h('span.small.sub', S.state.checks.ai ? '트렌드에서 주제를 골라 초안까지만 만듭니다. 승인하기 전에는 올라가지 않습니다.' : 'Claude 키를 넣으면 켤 수 있습니다.'))),
      h('div', h('button.btn.pri', { onclick: act(async () => { await patch(`/accounts/${a.id}`, { slots: L.filter((s) => s.time), autodraft: auto }); dirty.delete('acct'); open.acct = null; toast('시간표를 저장했습니다'); await reload(); }) }, '저장')));
  }

  function brand(a) {
    const b = structuredClone(a.brand), o = S.state.opts, mark = () => dirty.add('acct');
    const txt = (k, tag = 'input', p = {}) => h(tag, { ...(tag === 'input' ? { type: 'text' } : { rows: 2 }), value: b[k] || '', oninput: (e) => { b[k] = e.target.value; mark(); }, ...p });
    const many = (k, sep, p = {}) => h(sep === '\n' ? 'textarea' : 'input', { ...(sep === '\n' ? { rows: 3 } : { type: 'text' }), value: (b[k] || []).join(sep === '\n' ? '\n' : ', '), oninput: (e) => { b[k] = e.target.value.split(sep).map((s) => s.trim()).filter(Boolean); mark(); }, ...p });
    const color = (k, t) => h('label.row.nowrap.small', h('input', { type: 'color', value: b.colors[k], oninput: (e) => { b.colors[k] = e.target.value; mark(); } }), t);
    const choose = (k, opts) => sel(opts, b[k], (v) => { b[k] = v; mark(); });
    const logo = (k, t, bg) => {
      const box = h('div.stack.s'), draw = () => fill(box, h('span.small.sub', { style: { fontWeight: 600 } }, t),
        h('div.row', b[k] ? h('img', { src: logoUrl(b[k]), alt: '', style: { height: '44px', maxWidth: '150px', objectFit: 'contain', background: bg, padding: '7px', borderRadius: '6px' } }) : h('span.small.faint', '없으면 이름을 글자로 넣습니다'),
          h('button.btn.sm', { type: 'button', onclick: act(async () => { const [f] = await pickFile('image/png,image/jpeg,image/webp'); if (f) { b[k] = (await upload(f)).file; mark(); draw(); } }) }, b[k] ? '바꾸기' : '올리기'), b[k] ? h('button.btn.sm.text', { type: 'button', onclick: () => { b[k] = ''; mark(); draw(); } }, '빼기') : null));
      draw(); return box;
    };
    const music = b.bgm?.startsWith('uploads/') ? { ...o.bgms, [b.bgm]: '내 음악' } : o.bgms;
    const kill = act(async () => { if (await ask(`「${a.name}」을 지울까요?`, '이 계정으로 만든 글과 이미지가 모두 지워집니다. 인스타그램에 이미 올라간 글은 그대로 남습니다.', '지우기', { danger: true })) { await del(`/accounts/${a.id}`); dirty.delete('acct'); open.acct = null; await reload(); } });
    return h('div.note.stack', { style: { padding: '18px 20px' } },
      h('div.grid3', field('이름', txt('name')), field('카드에 넣을 계정 이름', txt('handle', 'input', { placeholder: '@ 없이' })), field('홈페이지', txt('site'))),
      h('div.row', { style: { gap: '22px' } }, color('primary', '대표색'), color('accent', '강조색'), color('paper', '종이색'), color('ink', '글자색')),
      h('div.grid2', logo('logo', '로고', '#fff'), logo('logoWhite', '어두운 바탕용 로고', b.colors.primary)),
      h('label.row.nowrap.small', h('input', { type: 'checkbox', checked: b.logoText, onchange: (e) => { b.logoText = e.target.checked; mark(); } }), '로고 옆에 이름을 글자로도 넣기'),
      field('무엇을 하는 곳인가요', txt('about', 'textarea')), field('누가 읽나요', txt('audience', 'textarea')), field('말투', txt('tone')),
      field('주제 키워드', many('topics', /,/), '쉼표로 나눕니다. 트렌드 분석도 여기서 시작합니다'),
      h('div.grid2', field('쓰지 않을 말', many('banned', /,/), '글에 들어가면 예약이 막힙니다'), field('늘 넣을 해시태그', many('hashtags', /[,\s#]+/), '주제별 태그까지 합쳐 5개까지')),
      field('지켜야 할 규칙', many('rules', '\n'), '한 줄에 하나씩. 글을 쓸 때 그대로 따릅니다'), field('마지막 장 안내 문구', txt('cta')),
      h('div.grid3', field('기본 디자인', choose('theme', o.themes)), field('릴스 목소리', choose('voice', o.voices)), field('릴스 배경음악', choose('bgm', music))),
      h('div.row.between', h('button.btn.pri', { onclick: act(async () => { await patch(`/accounts/${a.id}`, { brand: b }); dirty.delete('acct'); toast('저장했습니다. 이미 만든 글은 「다시 만들기」를 눌러야 바뀝니다'); await reload(); }) }, '브랜드 저장'), h('button.btn.text.danger', { onclick: kill }, '계정 지우기')));
  }

  function drawAccts() {
    const A = S.state.accounts;
    fill(accts, h('div.row.between', { style: { marginBottom: '16px' } }, h('h2', '계정'), A.length ? h('button.btn.sm', { 'aria-expanded': String(open.add), onclick: () => { open.add = !open.add; drawAccts(); } }, open.add ? '닫기' : '계정 추가') : null),
      open.add || !A.length ? h('div.note', { style: { padding: '18px 20px', marginBottom: '18px' } }, presetPicker(async () => { open.add = false; await reload(); })) : null, h('div', A.map(row)));
  }

  // ── 외부 서비스 ──
  const isSecret = (k) => typeof S.state.settings[k] === 'object';
  /** 설정 묶음 하나: 입력칸 + 저장 + 실제로 되는지 확인 */
  function group({ id, title, desc, ok, how, fields, test, extra }) {
    const cfg = S.state.settings, vals = {}, msg = h('span.small'), status = ok == null ? null : h('span', { className: 'tag ' + (ok ? 'ok' : 'gray') }, ok ? '사용 중' : '아직 없음');
    const say = (r) => { msg.textContent = r.message; msg.style.color = r.ok ? 'var(--ok)' : 'var(--bad)'; };
    const inputs = (fields || []).map(([k, label, hint]) => {
      const v = cfg[k], sec = isSecret(k), env = sec && v.env;
      return field(label, h('input', { type: sec ? 'password' : 'text', autocomplete: 'off', spellcheck: false, value: sec ? '' : v, disabled: env, placeholder: env ? '서버 환경변수로 들어 있습니다' : sec && v.saved ? '저장됨. 바꿀 때만 적으세요' : '', oninput: (e) => { vals[k] = e.target.value; dirty.add(id); } }), hint);
    });
    const saved = (fields || []).some(([k]) => (isSecret(k) ? cfg[k].saved && !cfg[k].env : cfg[k] && k !== 'claude_model'));
    const save = act(async (e) => {
      e.preventDefault(); if (Object.keys(vals).length) await api('/settings', { method: 'PUT', body: vals });
      dirty.delete(id); if (test) { msg.textContent = '확인하는 중입니다'; msg.style.color = ''; const r = await post(`/settings/test/${test}`); await reload(true); keep.set(id, r); drawSets(); } else { toast('저장했습니다'); await reload(); }
    });
    const clear = act(async () => { if (!(await ask(`${title} 키를 지울까요?`, '저장된 값이 지워집니다.', '지우기'))) return; await api('/settings', { method: 'PUT', body: Object.fromEntries(fields.map(([k]) => [k, ''])) }); dirty.delete(id); keep.delete(id); await reload(); });
    if (keep.has(id)) say(keep.get(id));
    return h('div.set', h('div', h('div.row', { style: { gap: '8px' } }, h('h3', title), status), h('p.small.sub', desc)),
      h('form.stack', { onsubmit: save }, how ? h('ol.how', how.map((x) => h('li', x))) : null, inputs.length ? h(inputs.length > 1 ? 'div.grid2' : 'div', inputs) : null, extra || null,
        inputs.length ? h('div.row', h('button.btn', { type: 'submit' }, test ? '저장하고 확인' : '저장'), saved ? h('button.btn.text.sm', { type: 'button', onclick: clear }, '지우기') : null, msg) : null));
  }
  const keep = new Map(); // 마지막 확인 결과

  function higgs() {
    const c = S.state.checks, cfg = S.state.settings, msg = h('p.small'); if (keep.has('hf')) { const r = keep.get('hf'); msg.textContent = r.message; msg.style.color = r.ok ? 'var(--ok)' : 'var(--bad)'; }
    const put = (k, v) => api('/settings', { method: 'PUT', body: { [k]: v } });
    const engine = seg({ free: '무료 방식', higgsfield: '힉스필드' }, cfg.video_engine, async (v) => { try { await put('video_engine', v); toast(v === 'free' ? '무료 방식으로 만듭니다' : '새로 만드는 릴스부터 힉스필드를 씁니다'); } catch (e) { toast(e.message, true); } await reload(); });
    return h('div.set', h('div', h('div.row', { style: { gap: '8px' } }, h('h3', '릴스 영상'), h('span', { className: 'tag ' + (c.higgsfield ? 'ok' : 'gray') }, c.higgsfield ? '힉스필드 연결됨' : '무료 방식')),
      h('p.small.sub', '무료 방식은 목소리, 자막, 움직이는 글씨를 이 컴퓨터에서 만듭니다. 힉스필드를 결제하면 장면 배경을 AI 영상으로 바꿀 수 있습니다.')),
    h('div.stack', c.higgsfield ? [
      h('div.row', engine, h('button.btn', { onclick: act(async () => { keep.set('hf', await post('/settings/test/higgsfield')); drawSets(); }) }, '남은 크레딧 확인'), h('button.btn.text', { onclick: act(async () => { if (await ask('힉스필드 연결을 풀까요?', '릴스는 무료 방식으로 만들어집니다.', '연결 풀기')) { await post('/higgsfield/disconnect'); keep.delete('hf'); await reload(); } }) }, '연결 풀기')), msg,
      h('div.grid2', field('릴스 하나에 넣을 AI 영상', sel({ 1: '1개', 2: '2개', 3: '3개', 4: '4개' }, cfg.hf_clips, (v) => put('hf_clips', v).then(() => toast('저장했습니다'), (e) => toast(e.message, true))), '나머지 장면은 무료 방식으로 채웁니다'), field('릴스 하나에 쓸 최대 크레딧', h('input', { type: 'number', min: 0, value: cfg.hf_max_credits, onchange: act(async (e) => { await put('hf_max_credits', String(Math.max(0, Math.round(+e.target.value || 0)))); toast('저장했습니다'); }) }), '견적이 이보다 크면 결제하지 않고 무료 방식으로 만듭니다')),
    ] : [
      h('ol.how', h('li', link('https://higgsfield.ai/pricing', '힉스필드'), '에서 요금제를 결제합니다.'), h('li', '아래 단추를 눌러 힉스필드에 로그인하고 허용합니다. 키를 복사할 필요가 없습니다.'), h('li', '돌아오면 「힉스필드」를 골라 켭니다.')),
      h('div', h('button.btn', { onclick: act(async () => { location.href = (await post('/higgsfield/login')).url; }) }, '힉스필드 연결'))]));
  }

  function drawSets() {
    const c = S.state.checks, sv = S.state.server;
    fill(sets, h('h2', { style: { marginBottom: '20px' } }, '연결하는 서비스'), h('div',
      group({ id: 'ai', title: '글쓰기 (Claude)', desc: '주제만 적으면 카드 문구, 릴스 대본, 본문을 씁니다. 쓴 만큼 요금이 나옵니다.', ok: c.ai, test: 'ai', how: [[link('https://platform.claude.com/settings/keys', 'Claude 콘솔'), '에서 API 키를 만들어 붙여 넣습니다.'], ['키 없이 쓰려면 ', link('guide.html#write', 'Claude 앱에서 시키는 방법'), '이 있습니다. 둘 다 없으면 빈칸을 채우는 뼈대가 만들어집니다.']], fields: [['anthropic_key', 'API 키'], ['claude_model', '모델']] }),
      group({
        id: 'media', title: '발행 통로', desc: '인스타그램은 파일을 직접 받지 않고 인터넷 주소에서 가져갑니다. 그래서 잠깐 올려 둘 곳이 필요합니다.', ok: c.media, test: 'media',
        how: ['Cloudflare R2에서 버킷을 하나 만들고 공개 주소(r2.dev 또는 내 도메인)를 켭니다.', '「API 토큰 관리」에서 그 버킷에만 쓸 수 있는 키를 만들어 넣습니다.', ['발행이 끝난 파일은 자동으로 지웁니다. ', link('guide.html#media', '자세한 순서')]],
        extra: c.mediaVia === 'server' ? h('div.note.ok.small', `이 프로그램이 ${sv.publicUrl}에서 돌고 있어 R2 없이도 발행됩니다.`) : null,
        fields: [['r2_account_id', '계정 ID'], ['r2_bucket', '버킷 이름'], ['r2_key_id', '액세스 키 ID'], ['r2_secret', '비밀 액세스 키'], ['r2_public_url', '공개 주소', 'https://로 시작']],
      }),
      higgs(),
      group({ id: 'pexels', title: '사진·배경 영상 (Pexels)', desc: '무료. 「사진」 디자인과 릴스 배경에 씁니다.', ok: c.stock, test: 'pexels', how: [[link('https://www.pexels.com/api/', 'Pexels API'), '에서 가입하고 키를 받습니다.']], fields: [['pexels_key', 'API 키']] }),
      group({ id: 'youtube', title: '유튜브 급상승', desc: '무료(하루 사용량 제한). 키워드별로 빠르게 오르는 영상을 찾습니다.', ok: c.youtube, test: 'youtube', how: [[link('https://console.cloud.google.com/apis/library/youtube.googleapis.com', 'Google Cloud'), '에서 YouTube Data API v3를 켜고 API 키를 만듭니다.']], fields: [['youtube_key', 'API 키']] }),
      group({ id: 'naver', title: '네이버 검색 흐름', desc: '무료. 검색어가 4주 사이 늘었는지 줄었는지 봅니다.', ok: c.naver, test: 'naver', how: [[link('https://developers.naver.com/apps/#/register', '네이버 개발자센터'), '에서 애플리케이션을 등록하고 「데이터랩(검색어트렌드)」과 「검색」을 고릅니다.']], fields: [['naver_id', 'Client ID'], ['naver_secret', 'Client Secret']] }),
      h('details', { style: { paddingTop: '24px', borderTop: '1px solid var(--line)' }, open: ['app', 'research', 'late'].some((k) => dirty.has(k)) || open.more, ontoggle: (e) => { open.more = e.target.open; } }, h('summary', '고급 설정'), h('div',
        group({ id: 'app', title: '인스타그램 로그인 단추', desc: '토큰을 붙여 넣는 대신 로그인 단추로 연결합니다. 인터넷 서버에 올렸을 때만 됩니다.', ok: c.oauth, fields: [['ig_app_id', 'Instagram 앱 ID'], ['ig_app_secret', 'Instagram 앱 시크릿']], extra: sv.redirectUri ? h('p.small.sub', 'Meta 앱에 등록할 리디렉션 주소: ', h('code', sv.redirectUri)) : null }),
        group({ id: 'research', title: '인스타그램 벤치마크', desc: '다른 프로페셔널 계정의 공개 글에서 유난히 잘된 것을 찾습니다. 페이스북 로그인 방식 토큰이 따로 필요합니다.', ok: c.igResearch, fields: [['fb_research_token', '액세스 토큰'], ['fb_research_ig_id', '내 인스타그램 비즈니스 계정 ID']] }),
        group({ id: 'late', title: '늦은 예약', desc: '컴퓨터가 꺼져 있다가 켜졌을 때, 예약 시각이 이보다 많이 지났으면 올리지 않고 먼저 물어봅니다.', ok: null, fields: [['late_minutes', '몇 분까지 늦어도 올릴까요']] })))),
      sv.onServer ? null : h('p.small.sub', { style: { marginTop: '20px' } }, '지금은 이 컴퓨터에서 돌고 있습니다. 예약 시각에 컴퓨터와 프로그램이 켜져 있어야 올라갑니다. 늘 켜 두려면 ', link('guide.html#server', '서버에 올리기'), '를 보세요.'));
  }

  // ── 관리자 로그인 ──
  function drawMe() {
    const ad = S.state.server.admin, pwIn = (ac) => h('input', { type: 'password', autocomplete: ac, required: true, oninput: () => dirty.add('me') });
    const id = h('input', { type: 'text', value: ad.id, autocomplete: 'username', autocapitalize: 'none', spellcheck: false, required: true, oninput: () => dirty.add('me') }), cur = pwIn('current-password'), next = pwIn('new-password'), again = pwIn('new-password');
    const out = h('button.btn.sm', { type: 'button', onclick: act(async () => { if (dirty.size && !(await ask('저장하지 않고 나갈까요?', '고친 내용이 사라집니다.', '나가기'))) return; dirty.clear(); await post('/logout'); dispatchEvent(new Event('need-login')); }) }, '로그아웃');
    fill(me, h('div.row.between', { style: { marginBottom: '14px' } }, h('h2', '관리자 로그인'), out),
      ad.fixed ? h('p.sub', `아이디는 ${ad.id}입니다. 서버 환경변수로 정해져 있어 여기서는 바꿀 수 없습니다.`)
        : h('form.stack', { onsubmit: act(async (e) => { e.preventDefault(); if (next.value !== again.value) throw new Error('새 비밀번호 두 칸이 서로 다릅니다'); await post('/admin', { id: id.value, current: cur.value, password: next.value }); dirty.delete('me'); toast('바꿨습니다. 다른 기기에서는 다시 로그인해야 합니다'); await reload(); }) },
          ad.first ? h('div.note.warn.small', '처음 정해 둔 비밀번호를 쓰고 있습니다. 새 비밀번호로 바꿔 주세요.') : null,
          h('div.grid2', field('아이디', id), field('지금 비밀번호', cur), field('새 비밀번호', next, '10자 이상'), field('새 비밀번호 한 번 더', again)), h('div', h('button.btn', { type: 'submit' }, '바꾸기'))));
  }

  async function reload(quiet) { S.state = await api('/state'); sig = key(); if (!quiet) { drawAccts(); drawSets(); if (!dirty.has('me')) drawMe(); } else drawAccts(); }
  const key = () => JSON.stringify([S.state.accounts.map(({ next_slot, ...a }) => a), S.state.settings, S.state.checks, S.state.server.admin]);
  let sig = key();
  drawAccts(); drawSets(); drawMe();
  return {
    // 적던 내용이 날아가지 않도록, 고치는 중에는 다시 그리지 않는다
    refresh: () => { const k = key(); if (k === sig || dirty.size || root.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return; sig = k; drawAccts(); drawSets(); drawMe(); },
    dirty: () => dirty.size > 0,
    leave: async () => !dirty.size || !!(await ask('저장하지 않고 나갈까요?', '고친 내용이 사라집니다.', '나가기')),
  };
}
