import { useEffect, useState } from '../vendor/hooks.mjs';
import { renderSVG } from '../vendor/uqr.mjs';
import { html, Icon, Link, Sheet, Chip, Dot } from '../ui.js';
import { useStore, openHub, hubPath, me, setMe, toast, navigate, currentPath, hubLink, isDemo } from '../store.js';
import { Overview } from './overview.js';
import { WorldTab } from './world.js';
import { Lineages } from './lineages.js';
import { Chronicle, GameDetail } from './chronicle.js';
import { RecordGame } from './record.js';
import { Settings } from './settings.js';

const TABS = [
  { key: 'overview', label: 'Overview', icon: 'home' },
  { key: 'world', label: 'World', icon: 'map' },
  { key: 'lineages', label: 'Lineages', icon: 'users' },
  { key: 'chronicle', label: 'Chronicle', icon: 'book' },
];

export function Hub({ route }) {
  const s = useStore();
  const [share, setShare] = useState(false);
  useEffect(() => { openHub(route.code); }, [route.code]);

  // Keep the URL tidy (ABCD-2345) once we know the hub.
  useEffect(() => {
    if (s.hub && currentPath().split('/')[2] !== s.hub.displayCode) {
      const rest = currentPath().split('/').slice(3).join('/');
      navigate(`/h/${s.hub.displayCode}${rest ? `/${rest}` : ''}`, { replace: true });
    }
  }, [s.hub?.displayCode]);

  if (s.error) {
    return html`<div class="page no-nav"><div class="hero"><h1>Hub not found</h1>
      <p class="muted">${s.error}. Check the code with whoever shared it.</p>
      <${Link} href="/" class="btn primary">Back to start<//></div></div>`;
  }
  if (!s.hub) return html`<div class="boot">Opening the chronicle…</div>`;

  const state = s.hub.state;
  const tab = route.tab;

  if (tab === 'record') return html`<${RecordGame} state=${state} sub=${route.sub} />`;

  let body;
  if (tab === 'world') body = html`<${WorldTab} state=${state} />`;
  else if (tab === 'lineages') body = html`<${Lineages} state=${state} />`;
  else if (tab === 'chronicle' && route.sub) body = html`<${GameDetail} state=${state} gameId=${route.sub} />`;
  else if (tab === 'chronicle') body = html`<${Chronicle} state=${state} />`;
  else if (tab === 'settings') body = html`<${Settings} state=${state} onShare=${() => setShare(true)} />`;
  else body = html`<${Overview} state=${state} onShare=${() => setShare(true)} />`;

  const activeTab = TABS.some((t) => t.key === tab) ? tab : tab === 'settings' ? null : 'overview';

  return html`
    <header class="topbar">
      <div class="topbar-inner">
        <${Link} href="/" class="iconbtn" aria-label="All hubs"><${Icon} name="back" /><//>
        <div class="grow">
          <div class="title">${state.name}</div>
          <div class="sub"><span class=${`live-dot ${s.live ? 'on' : ''}`} title=${s.live ? 'Live: changes appear instantly' : 'Reconnecting…'}></span>${s.hub.displayCode}</div>
        </div>
        <button class="iconbtn" onClick=${() => setShare(true)} aria-label="Share hub"><${Icon} name="share" /></button>
        <${Link} href=${hubPath('settings')} class="iconbtn" aria-label="Settings"><${Icon} name="sliders" /><//>
      </div>
    </header>
    <main class="page">${(tab === 'overview' || !tab) && html`<${WhoAmI} state=${state} />`}${body}</main>
    <nav class="bottomnav"><div class="bottomnav-inner">
      ${TABS.map((t) => html`<${Link} href=${hubPath(t.key === 'overview' ? '' : t.key)} class=${activeTab === t.key ? 'on' : ''}>
        <${Icon} name=${t.icon} size=${22} />${t.label}<//>`)}
    </div></nav>
    ${share && html`<${ShareSheet} hub=${s.hub} onClose=${() => setShare(false)} />`}
  `;
}

export function ShareSheet({ hub, onClose }) {
  const link = hubLink(hub.displayCode);
  const svg = renderSVG(link, { pixelSize: 6, border: 1 });
  async function copy() {
    try { await navigator.clipboard.writeText(link); toast('Link copied'); } catch { toast('Copy failed - long-press the link instead'); }
  }
  async function nativeShare() {
    try { await navigator.share({ title: hub.state.name, text: `Join our Oath chronicle "${hub.state.name}"`, url: link }); } catch { /* cancelled */ }
  }
  return html`<${Sheet} title="Invite your group" onClose=${onClose}>
    <p class="small muted">Anyone with this code or link can view and update the hub. Scan the QR code at the table to join.</p>
    <div class="qr" dangerouslySetInnerHTML=${{ __html: svg }}></div>
    <div class="codebox" style=${{ marginTop: '12px' }}>${hub.displayCode}</div>
    <p class="small center" style=${{ wordBreak: 'break-all', marginTop: '8px' }}><a href=${link}>${link}</a></p>
    <div class="row" style=${{ marginTop: '10px' }}>
      <button class="btn block" onClick=${copy}><${Icon} name="copy" size=${18} />Copy link</button>
      ${navigator.share && html`<button class="btn primary block" onClick=${nativeShare}><${Icon} name="share" size=${18} />Share</button>`}
    </div>
  <//>`;
}

// Ask once per hub & device who is holding the phone, so the activity log can say who changed what.
function WhoAmI({ state }) {
  const players = state.players.filter((p) => !p.retired);
  if (me() || players.length < 2) return null;
  return html`<div class="banner" style=${{ padding: '10px 12px' }}>
    <div class="row between"><b class="small">Which one is you?</b>
      <button class="btn ghost sm" onClick=${() => setMe({ name: null })}>Skip</button></div>
    <p class="tiny muted" style=${{ margin: '0 0 6px' }}>Only used so the change log can say who updated what.</p>
    <div class="chips">${players.map((p) => html`<${Chip} onClick=${() => setMe({ playerId: p.id, name: p.name })}><${Dot} color=${p.color} />${p.name}<//>`)}</div>
  </div>`;
}
