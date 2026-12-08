import { $, h, fill, api, post, toast, act, S, loadState, field } from './lib.js';
import content from './content.js';
import postView from './post.js';
import schedule from './schedule.js';
import trends from './trends.js';
import settings from './settings.js';

const ROUTES = [[/^\/post\/(\d+)$/, postView, '/'], [/^\/schedule$/, schedule], [/^\/trends$/, trends], [/^\/settings$/, settings], [/^\/$/, content]];
const MENU = [['/', '콘텐츠'], ['/schedule', '예약'], ['/trends', '트렌드'], ['/settings', '계정·설정']];
let current = null, seq = 0;
const here = () => (location.hash.slice(1) || '/').split('?')[0];

function nav() {
  const p = here(), active = ROUTES.find(([re]) => re.test(p))?.[2] || p, c = S.state.counts, todo = (c.review || 0) + (c.failed || 0) + (c.missed || 0);
  fill($('#nav'), MENU.map(([m, t]) => h('a', { href: '#' + m, className: m === active ? 'on' : '', 'aria-current': m === active ? 'page' : null }, t, m === '/' && todo ? h('b', { title: '확인할 글' }, todo) : null)));
}
async function route() {
  const my = ++seq, [p, qs] = (location.hash.slice(1) || '/').split('?'), q = new URLSearchParams(qs);
  if (q.has('ok') || q.has('err')) { toast(q.get('ok') || q.get('err'), q.has('err')); history.replaceState(null, '', '#' + p); }
  const hit = ROUTES.find(([re]) => re.test(p)) || ROUTES.at(-1), m = p.match(hit[0]);
  if (current?.leave && !(await current.leave())) { history.replaceState(null, '', current.hash); return; }
  current?.destroy?.(); current = null;
  try {
    await loadState(); if (my !== seq) return;
    $('#top').hidden = false; nav();
    const root = h('div'), v = await hit[1](root, { id: m?.[1] && Number(m[1]), q }); if (my !== seq) { v?.destroy?.(); return; }
    current = { ...v, hash: location.hash || '#/' }; $('#view').replaceChildren(root); scrollTo(0, 0);
  } catch (e) {
    if (my === seq && !$('.login')) fill($('#view'), h('div.empty', h('p', e.message), h('p', { style: { marginTop: '16px' } }, h('button.btn', { onclick: route }, '다시 열기'))));
  }
}
addEventListener('hashchange', route);
addEventListener('beforeunload', (e) => { if (current?.dirty?.()) e.preventDefault(); });

// ── 진행 중인 작업 ──
const KIND = { write: '글쓰기', cards: '카드 만들기', reel: '영상 만들기', publish: '발행', insights: '성과 가져오기', trend: '트렌드 분석' };
async function loadJobs() {
  const show = (await api('/jobs').catch(() => [])).filter((j) => j.kind !== 'insights'), run = show.filter((j) => j.state === 'running').length, b = $('#jobs');
  b.className = 'jobs' + (show.length ? ' run' : '');
  b.textContent = show.length ? `작업 ${show.length}건${run > 1 ? ` · ${run}건 동시에` : ''}` : '쉬는 중';
  fill($('#jobpanel'), show.length
    ? show.map((j) => h('div.jobrow', h('b', `${j.account || ''} ${KIND[j.kind]}`), h('div', [j.topic, j.progress || (j.state === 'running' ? '진행 중' : '차례 기다리는 중')].filter(Boolean).join(' · '))))
    : h('p', '진행 중인 작업이 없습니다.'));
}
$('#jobs').onclick = () => { const p = $('#jobpanel'); p.hidden = !p.hidden; $('#jobs').setAttribute('aria-expanded', String(!p.hidden)); };
addEventListener('click', (e) => { if (!e.target.closest('#jobs,#jobpanel')) { $('#jobpanel').hidden = true; $('#jobs').setAttribute('aria-expanded', 'false'); } });

// ── 실시간 갱신 ──
const later = (fn, ms) => { let t; return () => { clearTimeout(t); t = setTimeout(fn, ms); }; };
const onJobs = later(loadJobs, 150);
const onData = later(async () => { try { await loadState(); nav(); await current?.refresh?.(); } catch { /* 다음 신호에 다시 */ } }, 250);
let es;
function listen() {
  es?.close(); es = new EventSource('api/events');
  es.addEventListener('jobs', onJobs);
  for (const t of ['posts', 'accounts', 'settings']) es.addEventListener(t, onData);
  es.addEventListener('trend', (e) => { const d = JSON.parse(e.data); if (d.error) toast(d.error, true); onData(); });
  es.onopen = () => { onJobs(); onData(); };
}

function loginScreen() {
  current?.destroy?.(); current = null; es?.close(); $('#top').hidden = true;
  const id = h('input', { type: 'text', name: 'username', autocomplete: 'username', autocapitalize: 'none', spellcheck: false, required: true }), pw = h('input', { type: 'password', name: 'password', autocomplete: 'current-password', required: true });
  const btn = h('button.btn.pri', { type: 'submit' }, '로그인'), busy = (on) => { btn.disabled = on; btn.textContent = on ? '들어가는 중' : '로그인'; };
  const go = async () => { if (btn.disabled) return; busy(true); try { await post('/login', { id: id.value, password: pw.value }); } catch (e) { busy(false); pw.value = ''; pw.focus(); throw e; } listen(); await route(); if (btn.isConnected) busy(false); };
  fill($('#view'), h('form.login.panel.stack', { onsubmit: act(async (e) => { e.preventDefault(); await go(); }) },
    h('h1', '인스타 스튜디오'), field('아이디', id), field('비밀번호', pw), btn));
  id.focus();
}
addEventListener('need-login', loginScreen);
await route();
if (S.state) listen();
