// 화면 공통 도구
export const $ = (s, r = document) => r.querySelector(s);
/** h('div.panel', {onclick}, '글', 자식…) 글은 항상 글자로만 들어가서 스크립트가 끼어들 수 없다 */
export function h(sel, ...rest) {
  const [tag, ...cls] = sel.split('.'); const el = document.createElement(tag || 'div'); if (cls.length) el.className = cls.join(' ');
  let props = {}; if (rest.length && rest[0] && typeof rest[0] === 'object' && !(rest[0] instanceof Node) && !Array.isArray(rest[0])) props = rest.shift();
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'style' && typeof v === 'object') for (const [a, b] of Object.entries(v)) a.startsWith('--') ? el.style.setProperty(a, b) : (el.style[a] = b);
    else if (k in el && !['list', 'form'].includes(k)) el[k] = v; else el.setAttribute(k, v === true ? '' : v);
  }
  const add = (c) => { if (c == null || c === false) return; if (Array.isArray(c)) c.forEach(add); else el.append(c instanceof Node ? c : String(c)); };
  rest.forEach(add); return el;
}
export const fill = (el, ...c) => { el.replaceChildren(); const t = h('div', ...c); el.append(...t.childNodes); return el; };

let timer; export function toast(msg, bad = false) { const t = $('#toast'); t.textContent = msg; t.className = 'on' + (bad ? ' bad' : ''); clearTimeout(timer); timer = setTimeout(() => { t.className = ''; }, bad ? 6000 : 3200); }
export async function api(path, { method = 'GET', body } = {}) {
  let r; try { r = await fetch('api' + path, { method, headers: { 'X-Studio': '1', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) }); } catch { throw new Error('프로그램이 꺼져 있습니다. 다시 켜 주세요.'); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && j.login) { dispatchEvent(new Event('need-login')); throw new Error('로그인이 필요합니다'); }
  if (!r.ok) throw new Error(j.error || '처리하지 못했습니다'); return j;
}
export const post = (p, body = {}) => api(p, { method: 'POST', body });
export const patch = (p, body) => api(p, { method: 'PATCH', body });
export const del = (p) => api(p, { method: 'DELETE' });
/** 버튼을 누르는 동안 두 번 눌리지 않게 막고, 오류는 아래쪽에 보여 준다 */
export const act = (fn) => async (e) => { const b = e?.currentTarget; if (b?.disabled) return; if (b && 'disabled' in b) b.disabled = true; try { return await fn(e); } catch (x) { toast(x.message, true); } finally { if (b && 'disabled' in b) b.disabled = false; } };
export async function upload(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  const r = await fetch(`api/upload?ext=${encodeURIComponent(ext)}`, { method: 'PUT', headers: { 'X-Studio': '1' }, body: file }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || '올리지 못했습니다'); return j;
}
export const pickFile = (accept, multiple = false) => new Promise((ok) => { const i = h('input', { type: 'file', accept, multiple, onchange: () => ok([...i.files]) }); i.click(); });

const K = { timeZone: 'Asia/Seoul' };
export const when = (ms) => new Intl.DateTimeFormat('ko-KR', { ...K, month: 'long', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(ms);
export const hm = (ms) => new Intl.DateTimeFormat('ko-KR', { ...K, hour: '2-digit', minute: '2-digit', hour12: false }).format(ms);
export const dayKey = (ms) => new Intl.DateTimeFormat('sv-SE', K).format(ms);
export const toInput = (ms) => new Intl.DateTimeFormat('sv-SE', { ...K, dateStyle: 'short', timeStyle: 'short' }).format(ms).replace(' ', 'T');
export const fromInput = (v) => Date.parse(v + ':00+09:00');
export const num = (n) => (n == null ? '-' : n >= 1e8 ? (n / 1e8).toFixed(1).replace(/\.0$/, '') + '억' : n >= 1e4 ? (n / 1e4).toFixed(n >= 1e5 ? 0 : 1).replace(/\.0$/, '') + '만' : Number(n).toLocaleString('ko-KR'));
export function ago(ms) { const m = Math.round((Date.now() - ms) / 60000); return m < 1 ? '방금' : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.round(m / 60)}시간 전` : `${Math.round(m / 1440)}일 전`; }

export function ask(title, text, yes = '확인', { danger = false, input = null } = {}) {
  return new Promise((ok) => {
    const i = input && h('input', { type: 'text', placeholder: input, 'aria-label': title });
    const d = h('dialog', h('form.stack', { method: 'dialog', onsubmit: (e) => { e.preventDefault(); d.close('y'); } }, h('h2', title), text && h('p.sub', text), i, h('div.row', { style: { justifyContent: 'flex-end' } }, h('button.btn', { type: 'button', onclick: () => d.close('') }, '취소'), h(`button.btn.${danger ? 'danger' : 'pri'}`, { type: 'submit' }, yes))));
    d.addEventListener('close', () => { d.remove(); ok(d.returnValue === 'y' ? (i ? i.value.trim() || true : true) : false); });
    document.body.append(d); d.showModal();
  });
}
export const field = (label, control, hint) => h('label.f', label, control, hint && h('small', hint));
export const sel = (opts, value, onchange) => h('select', { onchange: (e) => onchange?.(e.target.value) }, Object.entries(opts).map(([k, v]) => h('option', { value: k, selected: String(k) === String(value) }, v)));
export const seg = (opts, value, onchange) => { const b = h('div.seg', { role: 'group' }, Object.entries(opts).map(([k, v]) => h('button', { type: 'button', className: k === value ? 'on' : '', 'aria-pressed': String(k === value), onclick: (e) => { [...b.children].forEach((x) => { x.className = ''; x.setAttribute('aria-pressed', 'false'); }); e.currentTarget.className = 'on'; e.currentTarget.setAttribute('aria-pressed', 'true'); onchange(k); } }, v))); return b; };

export const S = { state: null, acct: (id) => S.state.accounts.find((a) => a.id === id), color: (a) => a?.brand.colors.primary || '#888' };
export async function loadState() { S.state = await api('/state'); return S.state; }
export const who = (a) => h('span.who', h('i', { style: { background: S.color(a) } }), a?.name || '지운 계정');
export const STATUS = { making: ['만드는 중', 'gray'], review: ['검토 전', ''], scheduled: ['예약됨', 'ok'], publishing: ['발행 중', 'ok'], published: ['발행됨', 'ok'], failed: ['발행 실패', 'bad'], missed: ['시각 지남', 'warn'] };
export const badge = (p) => h('span', { className: 'tag ' + STATUS[p.status][1] }, STATUS[p.status][0]);
