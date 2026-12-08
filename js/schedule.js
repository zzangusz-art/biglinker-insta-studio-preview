// 예약: 2주 달력. 계정별 빈자리와 예약된 글을 함께 본다.
import { h, fill, api, S, hm, dayKey, who } from './lib.js';
const DAY = 86400_000, KST = 9 * 3600_000;
const WORD = { published: ' 발행됨', failed: ' 실패', missed: ' 시각 지남', publishing: ' 발행 중' };
const CLS = { published: ' done', failed: ' bad', missed: ' bad' };
const dow = (d) => new Date(d + KST).getUTCDay();
const slotsOn = (a, day) => a.slots.filter((s) => s.dow === dow(day)).map((s) => { const [x, y] = s.time.split(':').map(Number); return day + (x * 60 + y) * 60_000; });
const at = (p) => (p.status === 'published' ? p.published_at : p.scheduled_at);

export default async function view(root) {
  const body = h('div'); let off = 0;
  root.append(h('div', { style: { marginBottom: '20px' } }, h('h1', '예약'), h('p.sub', '점선은 시간표에 비어 있는 자리입니다. 글을 승인하면 가장 가까운 빈자리부터 채워집니다.')), body);
  async function refresh() {
    const all = (await api('/posts?status=scheduled,publishing,published,failed,missed')).filter(at), now = Date.now();
    const today = Math.floor((now + KST) / DAY) * DAY - KST, monday = today - ((dow(today) + 6) % 7) * DAY + off * 7 * DAY;
    const day = (d) => {
      const ps = all.filter((p) => dayKey(at(p)) === dayKey(d)), dt = new Date(d + KST);
      const ev = ps.map((p) => { const a = S.acct(p.account_id); return { t: at(p), el: h('a', { href: `#/post/${p.id}`, className: 'ev' + (CLS[p.status] || ''), style: { '--c': S.color(a) } }, h('strong', { title: p.topic }, p.topic), h('span', `${hm(at(p))} ${a?.name}${WORD[p.status] || ''}`)) }; });
      for (const a of S.state.accounts) for (const t of slotsOn(a, d)) if (t > now && !ps.some((p) => p.account_id === a.id && Math.abs((p.scheduled_at || 0) - t) < 15 * 60_000)) ev.push({ t, el: h('div.ev.free', { style: { '--c': S.color(a) } }, `${hm(t)} ${a.name}`) });
      return h('div', { className: 'day' + (d === today ? ' today' : d < today ? ' past' : '') }, h('b', `${dt.getUTCMonth() + 1}.${dt.getUTCDate()} ${'일월화수목금토'[dow(d)]}${d === today ? ' 오늘' : ''}`), ev.sort((x, y) => x.t - y.t).map((e) => e.el));
    };
    fill(body,
      h('div.row.between', { style: { marginBottom: '14px' } },
        h('div.row', { style: { gap: '18px' } }, S.state.accounts.map((a) => h('span.row', { style: { gap: '6px' } }, who(a), h('b.small', `예약 ${all.filter((p) => p.account_id === a.id && p.status === 'scheduled').length}`)))),
        h('div.row', h('button.btn.sm', { onclick: () => { off--; refresh(); } }, '이전 주'), off ? h('button.btn.sm', { onclick: () => { off = 0; refresh(); } }, '이번 주') : null, h('button.btn.sm', { onclick: () => { off++; refresh(); } }, '다음 주'))),
      [0, 1].map((w) => h('div.week', Array.from({ length: 7 }, (_, i) => day(monday + (w * 7 + i) * DAY)))),
      S.state.accounts.length ? null : h('div.empty', '계정을 먼저 추가해 주세요.'));
  }
  await refresh();
  return { refresh };
}
