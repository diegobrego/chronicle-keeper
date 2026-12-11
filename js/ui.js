// Small shared UI building blocks.
import { h } from './vendor/preact.mjs';
import { useEffect } from './vendor/hooks.mjs';
import htm from './vendor/htm.mjs';
import { COLOR, SUIT, SUITS, IMPERIAL_PURPLE } from './constants.js';
import { navigate } from './store.js';

export const html = htm.bind(h);

const P = (d) => html`<path d=${d} />`;
const ICONS = {
  home: P('M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z'),
  map: P('M9 4 3 6.5V20l6-2.5 6 2.5 6-2.5V4l-6 2.5zM9 4v13.5M15 6.5V20'),
  users: html`<circle cx="9" cy="8" r="3.5" />${P('M2.5 20v-1a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v1M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14a5 5 0 0 1 3 4.6V20')}`,
  book: P('M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5'),
  crown: P('M3 18.5h18M3.5 7l4.5 4.5L12 5l4 6.5L20.5 7 19 16H5z'),
  plus: P('M12 5v14M5 12h14'),
  x: P('M6 6l12 12M18 6 6 18'),
  check: P('M5 12.5l4.5 4.5L19 7'),
  back: P('M15 18l-6-6 6-6'),
  next: P('M9 18l6-6-6-6'),
  share: P('M12 3v12M7.5 7.5 12 3l4.5 4.5M5 13v6.5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V13'),
  undo: P('M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11'),
  sliders: html`${P('M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1')}<circle cx="15" cy="6" r="2" /><circle cx="9" cy="12" r="2" /><circle cx="17" cy="18" r="2" />`,
  gem: P('M6.5 3.5h11l4 5.5L12 21 2.5 9zM2.5 9h19M9.5 3.5 8 9l4 12 4-12-1.5-5.5'),
  tower: P('M5.5 21V9.5L4 8V3.5h3v2h2.5v-2h5v2H17v-2h3V8l-1.5 1.5V21zM10 21v-4.5h4V21'),
  star: P('M12 3.5l2.5 5.3 5.8.7-4.3 4 1.1 5.8L12 16.5l-5.1 2.8 1.1-5.8-4.3-4 5.8-.7z'),
  trash: P('M4 7h16M9.5 7V4h5v3M6 7l1 13h10l1-13'),
  edit: P('M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4'),
  copy: html`<rect x="8" y="8" width="12" height="12" rx="2" />${P('M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3')}`,
  flag: P('M5 21V4h12l-2 4 2 4H5'),
  scroll: P('M7 4h12v13a3 3 0 0 1-3 3H6a2 2 0 0 1-2-2v-2h12v2M7 4a2 2 0 0 0-2 2v10M10 8h6M10 12h6'),
  download: P('M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14'),
  up: P('M12 19V5M6 11l6-6 6 6'),
  down: P('M12 5v14M6 13l6 6 6-6'),
  sun: html`<circle cx="12" cy="12" r="4" />${P('M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8')}`,
};

export function Icon({ name, size = 20, ...rest }) {
  return html`<svg class="icon" width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ...${rest}>${ICONS[name]}</svg>`;
}

/** An in-app link. `href` is a route like "/h/ABCD-2345/world"; it becomes "#/h/ABCD-2345/world". */
export function Link({ href, class: cls, children, ...rest }) {
  return html`<a href=${`#${href}`} class=${cls} ...${rest} onClick=${(e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    navigate(href);
  }}>${children}</a>`;
}

export function Chip({ on, onClick, children, disabled, class: cls = '', title }) {
  return html`<button type="button" class=${`chip ${on ? 'on' : ''} ${cls}`} onClick=${onClick} disabled=${disabled} title=${title} aria-pressed=${!!on}>${children}</button>`;
}

export function Seg({ options, value, onChange, full }) {
  return html`<div class=${`seg ${full ? 'full' : ''}`} role="radiogroup">
    ${options.map((o) => html`<button type="button" role="radio" aria-checked=${value === o.key} class=${value === o.key ? 'on' : ''}
      onClick=${() => onChange(o.key)} disabled=${o.disabled}>${o.label}</button>`)}
  </div>`;
}

export function Stepper({ value, onChange, min = 0, max = 99, label }) {
  return html`<span class="stepper" aria-label=${label}>
    <button type="button" aria-label="less" disabled=${value <= min} onClick=${() => onChange(Math.max(min, value - 1))}>−</button>
    <span class="val">${value}</span>
    <button type="button" aria-label="more" disabled=${value >= max} onClick=${() => onChange(Math.min(max, value + 1))}>+</button>
  </span>`;
}

export function colorHex(key) { return COLOR[key]?.hex || '#bbb'; }

export function Dot({ color, lg, imperial, title }) {
  return html`<span class=${`dot ${lg ? 'lg' : ''} ${imperial ? 'imperial' : ''}`} style=${{ background: colorHex(color) }} title=${title}></span>`;
}

export function SuitDot({ suit }) {
  const s = SUIT[suit];
  return html`<span class="dot" style=${{ background: s?.color || 'transparent', borderStyle: s ? 'solid' : 'dashed' }} title=${s?.label || 'No suit'}></span>`;
}

export function SuitPicker({ value, onChange, allowNone = true }) {
  return html`<div class="chips">
    ${allowNone && html`<${Chip} on=${!value} onClick=${() => onChange(null)}>None<//>`}
    ${SUITS.map((s) => html`<${Chip} on=${value === s.key} onClick=${() => onChange(s.key)}><${SuitDot} suit=${s.key} />${s.label}<//>`)}
  </div>`;
}

export function RoleBadge({ status }) {
  if (status === 'chancellor') return html`<span class="badge chancellor"><${Icon} name="crown" size=${12} />Chancellor</span>`;
  if (status === 'citizen') return html`<span class="badge citizen">Citizen</span>`;
  return html`<span class="badge">Exile</span>`;
}

export function PlayerTag({ player, showRole }) {
  if (!player) return html`<span class="faint">unknown</span>`;
  return html`<span class="row" style=${{ gap: '.4rem', display: 'inline-flex' }}>
    <${Dot} color=${player.color} imperial=${player.status === 'chancellor' || player.status === 'citizen'} />
    <span>${player.name}</span>${showRole && html` <${RoleBadge} status=${player.status} />`}
  </span>`;
}

export function Sheet({ title, onClose, children, actions }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, []);
  return html`<div class="sheet-backdrop" onClick=${(e) => e.target === e.currentTarget && onClose?.()}>
    <div class="sheet" role="dialog" aria-modal="true" aria-label=${title}>
      <div class="sheet-grip"></div>
      <div class="sheet-head"><h2>${title}</h2><button class="iconbtn" onClick=${onClose} aria-label="Close"><${Icon} name="x" /></button></div>
      ${children}
      ${actions && html`<div class="sheet-actions">${actions}</div>`}
    </div>
  </div>`;
}

export function Field({ label, children }) {
  return html`<label class="field"><span>${label}</span>${children}</label>`;
}

export function Empty({ icon = 'scroll', title, children }) {
  return html`<div class="empty-state"><${Icon} name=${icon} size=${30} /><div class="serif" style=${{ fontSize: '1.05rem', color: 'var(--ink)' }}>${title}</div>${children && html`<div class="small" style=${{ marginTop: '.3rem' }}>${children}</div>`}</div>`;
}

export const imperialColor = IMPERIAL_PURPLE;

export function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function timeAgo(iso) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return fmtDate(iso);
}
