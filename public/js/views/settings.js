import { useEffect, useState } from 'preact/hooks';
import { html, Icon, Chip, Dot, Field, Stepper, timeAgo } from '../ui.js';
import { dispatch, store, me, setMe, fetchLog, undo, forgetHub, navigate } from '../store.js';

export function Settings({ state, onShare }) {
  const [name, setName] = useState(state.name);
  const [log, setLog] = useState(null);
  const who = me();
  const version = store.hub.version;

  useEffect(() => { fetchLog().then(setLog).catch(() => setLog([])); }, [version]);

  return html`
    <div style=${{ marginTop: '14px' }}><div class="kicker">Hub settings</div><h1>Settings</h1></div>

    <div class="card stack">
      <${Field} label="Hub name"><input class="input" value=${name} maxlength="80" onInput=${(e) => setName(e.target.value)}
        onBlur=${() => name.trim() && name !== state.name && dispatch('hub.update', { name })} /><//>
      <div class="row between">
        <div><div style=${{ fontWeight: 600 }}>End the era at</div><div class="small muted">lineage points (the rulebook suggests 20)</div></div>
        <${Stepper} value=${state.settings.eraTarget} min=${1} max=${200} onChange=${(v) => dispatch('hub.update', { eraTarget: v }, { quiet: true })} />
      </div>
      <button class="btn block" onClick=${onShare}><${Icon} name="share" size=${18} />Invite players (code, link, QR)</button>
    </div>

    <div class="card">
      <h2>On this device, I am…</h2>
      <div class="chips">
        ${state.players.filter((p) => !p.retired).map((p) => html`<${Chip} on=${who?.playerId === p.id} onClick=${() => setMe({ playerId: p.id, name: p.name })}><${Dot} color=${p.color} />${p.name}<//>`)}
        <${Chip} on=${who && !who.playerId} onClick=${() => setMe({ name: null })}>Just looking<//>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><h2>Recent changes</h2><button class="btn sm" onClick=${undo}><${Icon} name="undo" size=${16} />Undo last</button></div>
      ${!log && html`<p class="small muted">Loading…</p>`}
      ${log && log.length === 0 && html`<p class="small muted">Nothing yet.</p>`}
      ${log && html`<ul class="list">${log.slice(0, 30).map((e) => html`<li class="small" key=${e.id} style=${e.undone ? { opacity: 0.5, textDecoration: 'line-through' } : {}}>
        <div class="grow">${e.summary}<div class="meta">${e.author ? `${e.author} · ` : ''}${timeAgo(e.at)}</div></div></li>`)}</ul>`}
    </div>

    <div class="card stack">
      <h2>Backup</h2>
      <p class="small muted">Download everything in this hub as a file. You can restore it into a new hub from the start page, or move it to another server.</p>
      <a class="btn block" href=${`/api/hubs/${store.code}/export`} download><${Icon} name="download" size=${18} />Download backup (.json)</a>
      <button class="btn danger block" onClick=${() => { if (confirm('Remove this hub from this device? The hub itself stays online for everyone else.')) { forgetHub(store.code); navigate('/'); } }}>Forget this hub on this device</button>
    </div>
    <p class="footer-note">Chronicle Keeper · unofficial fan-made tool for Oath: New Foundations.</p>
  `;
}
