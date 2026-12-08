// GitHub 미리보기용 가짜 서버. 브라우저 안에서만 움직이고 새로고침하면 처음으로 돌아간다.
// 진짜 프로그램의 응답을 받아 둔 demo-data.js 위에서, 화면이 부르는 주소에 대신 답한다.
(() => {
  const { state, posts: P, trends: T } = structuredClone(window.DEMO), KST = 9 * 3600_000, DAY = 86400_000, H = 3600_000;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), NO = (m) => { throw Object.assign(new Error(m), { status: 400 }); };
  const A = state.accounts, acct = (id) => A.find((a) => a.id === Number(id)), find = (id) => P.find((p) => p.id === Number(id)) || NO('게시물을 찾을 수 없습니다');
  let nextId = Math.max(...P.map((p) => p.id)) + 1, jobs = [];
  const mem = { get: () => { try { return sessionStorage.getItem('demo'); } catch { return inMemory; } }, set: (v) => { inMemory = v; try { v ? sessionStorage.setItem('demo', v) : sessionStorage.removeItem('demo'); } catch { /* 저장이 막힌 브라우저 */ } } }; let inMemory = null;

  // ── 실시간 신호 ──
  const ears = new Set(), emit = (type, data = {}) => ears.forEach((e) => (e.on[type] || []).forEach((f) => f({ data: JSON.stringify(data) })));
  window.EventSource = class { constructor() { this.on = {}; ears.add(this); setTimeout(() => this.onopen?.(), 0); } addEventListener(t, f) { (this.on[t] ||= []).push(f); } close() { ears.delete(this); } };

  // ── 시간표 ──
  const slotTimes = (a, dir, n) => { // dir 1: 앞으로, -1: 지난 자리
    const out = [], today = Math.floor((Date.now() + KST) / DAY) * DAY - KST;
    for (let d = 0; d < 60 && out.length < n; d++) { const day = today + dir * d * DAY, w = new Date(day + KST).getUTCDay(); const ts = a.slots.filter((s) => s.dow === w).map((s) => { const [x, y] = s.time.split(':').map(Number); return day + (x * 60 + y) * 60_000; }).filter((t) => dir * (t - Date.now()) > 5 * 60_000).sort((x, y) => dir * (x - y)); out.push(...ts); }
    return out.slice(0, n);
  };
  const free = (a) => slotTimes(a, 1, 40).find((t) => !P.some((p) => p.account_id === a.id && p.status === 'scheduled' && Math.abs(p.scheduled_at - t) < 15 * 60_000)) ?? null;
  const fmt = (ms) => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(ms);
  const used = new Set(), past = (a) => { const t = slotTimes(a, -1, 9).find((x) => !used.has(a.id + ':' + x)); used.add(a.id + ':' + t); return t; };
  P.forEach((p, i) => {
    const a = acct(p.account_id); p.updated_at = Date.now() - (i + 1) * 47 * 60_000;
    if (p.status === 'scheduled') p.scheduled_at = free(a); else if (p.status === 'published') p.published_at = p.scheduled_at = past(a); else if (p.status === 'failed') p.scheduled_at = past(a); else p.scheduled_at = null;
  });
  for (const t of Object.values(T)) { const r = t.report, now = Date.now(); r.at = now - 2 * H; for (const L of [r.news, r.outliers]) for (const x of L) x.at = now - x.at; }

  // ── 만드는 척하기: 예시로 만들어 둔 카드와 영상을 넣고, 그렇다고 알려 준다 ──
  async function make(p, what) {
    const reel = p.type === 'reel', job = { kind: 'write', account: acct(p.account_id)?.name, topic: p.topic, state: 'running', progress: '글 쓰는 중' };
    const src = P.find((x) => x !== p && x.demo && x.type === p.type && x.account_id === p.account_id) || P.find((x) => x !== p && x.demo && x.type === p.type);
    jobs.push(job); p.busy = true; emit('jobs'); emit('posts'); await wait(1600);
    Object.assign(job, { kind: reel ? 'reel' : 'cards' }); const n = reel ? src.content.scenes.length : src.content.cards.length;
    for (let i = 1; i <= n; i++) { job.progress = `${reel ? '장면' : '카드'} 그리는 중 ${i}/${n}`; emit('jobs'); await wait(reel ? 700 : 350); }
    jobs = jobs.filter((x) => x !== job); emit('jobs'); if (!P.includes(p)) return;
    Object.assign(p, { status: 'review', busy: false, fresh: true, rev: p.rev + 1, content: structuredClone(src.content), media: structuredClone(src.media), count: n, issues: [], updated_at: Date.now(), error: `${what} 미리보기라서 주제와 상관없이 만들어 둔 예시가 들어갔습니다.` }); emit('posts');
  }
  const add = (account_id, type, topic) => { const p = { id: nextId++, account_id: Number(account_id), type, topic, status: 'making', error: null, rev: 1, fresh: false, media: null, scheduled_at: null, permalink: null, published_at: null, insights: null, updated_at: Date.now(), count: 0, uncertain: false, content: null, issues: [], busy: true }; P.unshift(p); make(p, '글을 만들었습니다.'); return p.id; };
  function approve(p, when) {
    if (p.busy || !p.fresh) NO('아직 만드는 중입니다');
    if (acct(p.account_id).status !== 'ok') NO('인스타그램을 다시 연결한 뒤 예약해 주세요');
    if (when === 'now') { Object.assign(p, { status: 'publishing', error: null }); emit('posts'); setTimeout(() => { if (p.status === 'publishing') { Object.assign(p, { status: 'published', published_at: Date.now() }); emit('posts'); } }, 2500); return { text: '지금' }; }
    const t = when === 'next' ? free(acct(p.account_id)) : Number(when); if (!t) NO('발행 시간표를 먼저 정해 주세요'); if (t < Date.now()) NO('지난 시각에는 예약할 수 없습니다');
    Object.assign(p, { status: 'scheduled', scheduled_at: t, error: null, updated_at: Date.now() }); emit('posts'); return { text: fmt(t) };
  }
  const brief = ({ content, issues, busy, demo, ...p }) => p, KEY = '미리보기에서는 키나 계정을 저장하지 않습니다. 실제 프로그램에서 넣어 주세요.';

  // ── 주소별 응답 ──
  const on = (m, re, fn) => ({ m, re, fn }), ROUTES = [
    on('POST', /^\/login$/, () => { mem.set('1'); return { ok: true }; }), on('POST', /^\/logout$/, () => { mem.set(null); return { ok: true }; }),
    on('GET', /^\/state$/, () => ({ ...state, accounts: A.map((a) => ({ ...a, next_slot: free(a) })), counts: Object.fromEntries(Object.entries(Object.groupBy(P, (p) => p.status)).map(([k, v]) => [k, v.length])) })),
    on('GET', /^\/jobs$/, () => jobs),
    on('GET', /^\/posts$/, (_, q) => P.filter((p) => (!q.get('account') || p.account_id === +q.get('account')) && (!q.get('status') || q.get('status').split(',').includes(p.status))).map(brief)),
    on('GET', /^\/posts\/(\d+)$/, ([id]) => find(id)),
    on('POST', /^\/posts$/, (_, q, b) => { const ts = (b.topics || []).filter(Boolean); if (!ts.length) NO('주제를 적어 주세요'); if (ts.length * b.account_ids.length > 12) NO('미리보기에서는 한 번에 12개까지 해 볼 수 있습니다'); return { ids: b.account_ids.flatMap((id) => ts.map((t) => add(id, b.type === 'reel' ? 'reel' : 'carousel', String(t).slice(0, 120)))) }; }),
    on('POST', /^\/posts\/approve-many$/, (_, q, b) => { const r = { ok: [], no: [] }; for (const id of b.ids) { try { approve(find(id), 'next'); r.ok.push(id); } catch (e) { r.no.push({ id, reason: e.message }); } } return r; }),
    on('PATCH', /^\/posts\/(\d+)$/, ([id], q, b) => { const p = find(id); Object.assign(p, { content: b.content, rev: p.rev + 1, updated_at: Date.now(), count: (b.content.cards || b.content.scenes).length, media: { ...p.media, notes: ['고친 글은 저장됐지만, 미리보기에서는 그림을 다시 그리지 않습니다.'] }, ...(p.status === 'scheduled' ? { status: 'review', scheduled_at: null } : {}) }); emit('posts'); return p; }),
    on('DELETE', /^\/posts\/(\d+)$/, ([id]) => { P.splice(P.indexOf(find(id)), 1); emit('posts'); return { ok: true }; }),
    on('POST', /^\/posts\/(\d+)\/approve$/, ([id], q, b) => approve(find(id), b.when ?? 'next')),
    on('POST', /^\/posts\/(\d+)\/unschedule$/, ([id]) => { Object.assign(find(id), { status: 'review', scheduled_at: null }); emit('posts'); return { ok: true }; }),
    on('POST', /^\/posts\/(\d+)\/rewrite$/, ([id]) => { const p = find(id); p.status = 'making'; make(p, '다시 썼습니다.'); return { ok: true }; }),
    on('POST', /^\/posts\/(\d+)\/rerender$/, ([id]) => { const p = find(id); p.busy = true; emit('posts'); setTimeout(() => { p.busy = false; emit('posts'); }, 1800); return { ok: true }; }),
    on('POST', /^\/posts\/(\d+)\/to-reel$/, ([id]) => { const p = find(id); return { id: add(p.account_id, 'reel', p.topic) }; }),
    on('POST', /^\/posts\/(\d+)\/posted$/, ([id]) => { Object.assign(find(id), { status: 'published', published_at: Date.now(), error: null }); emit('posts'); return { ok: true }; }),
    on('POST', /^\/accounts$/, () => { const a = structuredClone(A[0]), id = Math.max(0, ...A.map((x) => x.id)) + 1; Object.assign(a, { id, name: '새 브랜드', status: 'new', status_note: '', ig_username: null, slots: a.slots }); Object.assign(a.brand, { name: '새 브랜드', handle: '', about: '', audience: '', topics: [], hashtags: [], banned: [], rules: [], colors: { primary: '#1f2937', accent: '#e2725b', paper: '#f7f6f3', ink: '#1c1c1c' } }); A.push(a); T[id] = { report: null, benchmarks: [], running: false }; emit('accounts'); return a; }),
    on('PATCH', /^\/accounts\/(\d+)$/, ([id], q, b) => { const a = acct(id); if (b.brand) { a.brand = b.brand; a.name = b.brand.name || a.name; } if (b.slots) a.slots = b.slots; if (b.autodraft != null) a.autodraft = b.autodraft; emit('accounts'); return a; }),
    on('DELETE', /^\/accounts\/(\d+)$/, ([id]) => { A.splice(A.indexOf(acct(id)), 1); for (const p of P.filter((x) => x.account_id === +id)) P.splice(P.indexOf(p), 1); emit('accounts'); return { ok: true }; }),
    on('POST', /^\/accounts\/(\d+)\/disconnect$/, ([id]) => { Object.assign(acct(id), { status: 'new', ig_username: null }); emit('accounts'); return { ok: true }; }),
    on('GET', /^\/trends\/(\d+)$/, ([id]) => T[id]),
    on('POST', /^\/trends\/run$/, (_, q, b) => { for (const id of b.account_ids) { const t = T[id]; if (!t.report) NO('새로 만든 계정에는 예시 자료가 없습니다. 다른 계정으로 봐 주세요'); t.running = true; const job = { kind: 'trend', account: acct(id).name, state: 'running', progress: '검색어 모으는 중' }; jobs.push(job); setTimeout(() => { jobs = jobs.filter((x) => x !== job); t.running = false; t.report.at = Date.now(); emit('jobs'); emit('trend', { account_id: id }); }, 2600); } emit('jobs'); return { ok: true }; }),
    on('POST', /^\/trends\/(\d+)\/benchmarks$/, ([id], q, b) => { const v = String(b.ref || '').trim(); if (!v) NO('채널이나 계정을 적어 주세요'); T[id].benchmarks.push({ id: Date.now(), kind: b.kind, ref: v, label: v }); return T[id].benchmarks; }),
    on('DELETE', /^\/trends\/(\d+)\/benchmarks\/(\d+)$/, ([id, bid]) => (T[id].benchmarks = T[id].benchmarks.filter((x) => x.id !== +bid))),
    on('POST', /^\/admin$/, () => NO('미리보기에서는 비밀번호를 바꿀 수 없습니다')),
    on('PUT', /^\/upload$/, () => NO('미리보기에서는 파일을 올릴 수 없습니다')),
    on('PUT', /^\/settings$/, () => NO(KEY)), on('POST', /^\/settings\/test\//, () => ({ ok: false, message: KEY })), on('POST', /^\/accounts\/\d+\/(connect|login)$|^\/higgsfield\//, () => NO(KEY)),
  ];
  const real = window.fetch.bind(window);
  window.fetch = async (url, o = {}) => {
    const s = String(url?.url || url); if (!s.startsWith('api/')) return real(url, o);
    const [path, qs] = s.slice(3).split('?'), m = o.method || 'GET', r = ROUTES.find((x) => x.m === m && x.re.test(path)), J = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
    await wait(60);
    if (!mem.get() && path !== '/login') return J({ error: '로그인이 필요합니다', login: true }, 401);
    if (!r) return J({ error: '미리보기에서는 쓸 수 없는 기능입니다' }, 400);
    try { return J(r.fn(path.match(r.re).slice(1), new URLSearchParams(qs), typeof o.body === 'string' ? JSON.parse(o.body) : {})); } catch (e) { return J({ error: e.message }, e.status || 400); }
  };

  // ── 화면에 덧붙이는 것 ──
  const say = (t) => { const el = document.getElementById('toast'); el.textContent = t; el.className = 'on'; setTimeout(() => { el.className = ''; }, 3200); };
  addEventListener('click', (e) => { const a = e.target.closest?.('a[href]'), h = a?.getAttribute('href') || ''; if (h.startsWith('api/')) { e.preventDefault(); say('실제 프로그램에서는 그림과 본문을 한 번에 내려받습니다'); } else if (/^https:\/\/(example\.com|www\.youtube\.com\/watch)/.test(h)) { e.preventDefault(); say('지어낸 예시라 연결된 곳이 없습니다'); } }, true);
  new MutationObserver(() => { const f = document.querySelector('form.login'); if (!f || f.dataset.demo) return; f.dataset.demo = '1'; f.querySelector('[name=username]').value = 'demo'; f.querySelector('[name=password]').value = 'demo'; const p = document.createElement('p'); p.className = 'small sub'; p.textContent = '미리보기라서 그대로 누르면 들어갑니다. 실제 비밀번호는 적지 마세요.'; f.append(p); }).observe(document.documentElement, { childList: true, subtree: true });
})();
