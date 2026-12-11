import { useState } from '../vendor/hooks.mjs';
import { html, Icon, Chip, Seg, Sheet, Field, Dot, SuitDot, SuitPicker, RoleBadge, Stepper, Empty, Link } from '../ui.js';
import { dispatch, store, hubPath } from '../store.js';
import { COLORS, FOUNDATIONS, MAX_ACTIVE_LEGACIES, eraStandings } from '../constants.js';

export function Lineages({ state }) {
  const [open, setOpen] = useState(null);
  const [showRetired, setShowRetired] = useState(false);
  const standings = new Map(eraStandings(state).map((x) => [x.playerId, x.points]));
  const players = state.players.filter((p) => showRetired || !p.retired);
  const retiredCount = state.players.filter((p) => p.retired).length;
  const current = open && state.players.find((p) => p.id === open);

  return html`
    <div style=${{ marginTop: '14px' }}><div class="kicker">Players & their lineages</div><h1>Lineages</h1></div>
    ${store.pending && html`<${Link} href=${hubPath('record')} class="banner imperial small" style=${{ display: 'block', textDecoration: 'none' }}>
      A Chronicle Phase is open: legacies are being updated there, and saving it will replace changes made here. <b>Open it</b><//>`}
    <${AddPlayer} state=${state} />
    ${players.length === 0 && html`<div class="card"><${Empty} icon="users" title="No players yet">Add everyone in your group. Each player keeps their legacies across games.<//></div>`}
    ${players.map((p) => html`<${PlayerCard} key=${p.id} state=${state} player=${p} points=${standings.get(p.id) || 0} onOpen=${() => setOpen(p.id)} />`)}
    ${retiredCount > 0 && html`<button class="btn ghost sm" style=${{ marginTop: '10px' }} onClick=${() => setShowRetired(!showRetired)}>
      ${showRetired ? 'Hide' : 'Show'} retired players (${retiredCount})</button>`}
    ${current && html`<${PlayerSheet} state=${state} player=${current} onClose=${() => setOpen(null)} />`}
  `;
}

function AddPlayer({ state }) {
  const [name, setName] = useState('');
  const used = new Set(state.players.filter((p) => !p.retired).map((p) => p.color));
  const [color, setColor] = useState(null);
  const pick = color || COLORS.find((c) => !used.has(c.key))?.key || null;
  async function add(e) {
    e.preventDefault();
    if (!name.trim()) return;
    await dispatch('player.add', { name: name.trim(), color: pick });
    setName(''); setColor(null);
  }
  return html`<form class="card stack" onSubmit=${add}>
    <div class="row">
      <input class="input grow" placeholder="Add a player" value=${name} maxlength="40" onInput=${(e) => setName(e.target.value)} aria-label="Player name" />
      <button class="btn primary" disabled=${!name.trim()}><${Icon} name="plus" size=${18} />Add</button>
    </div>
    ${name.trim() && html`<div class="chips">${COLORS.map((c) => html`<${Chip} on=${pick === c.key} onClick=${() => setColor(c.key)}><${Dot} color=${c.key} />${c.label}${used.has(c.key) ? ' ·' : ''}<//>`)}</div>`}
  </form>`;
}

function PlayerCard({ state, player, points, onOpen }) {
  const active = player.legacies.filter((l) => l.state === 'active');
  const dormant = player.legacies.filter((l) => l.state === 'dormant');
  const wins = state.games.filter((g) => g.winnerId === player.id).length;
  const played = state.games.filter((g) => g.participants.some((x) => x.playerId === player.id)).length;
  return html`<button class="card" style=${{ display: 'block', width: '100%', textAlign: 'left', cursor: 'pointer', opacity: player.retired ? 0.6 : 1 }} onClick=${onOpen}>
    <div class="row between">
      <div class="row"><${Dot} lg color=${player.color} imperial=${player.status !== 'exile'} />
        <span class="serif" style=${{ fontSize: '1.15rem', fontWeight: 600 }}>${player.name}</span>
        <${RoleBadge} status=${player.status} />
      </div>
      <div class="center"><div class="serif" style=${{ fontSize: '1.3rem', fontWeight: 700, lineHeight: 1 }}>${points}</div><div class="tiny faint">points</div></div>
    </div>
    <div class="chips" style=${{ marginTop: '10px' }}>
      ${active.map((l) => html`<span class="chip static soft"><${Icon} name="star" size=${14} /><${SuitDot} suit=${l.suit} />${l.name || 'Unnamed legacy'}</span>`)}
      ${dormant.length > 0 && html`<span class="chip static" style=${{ borderStyle: 'dashed' }}>${dormant.length} dormant</span>`}
      ${active.length === 0 && dormant.length === 0 && html`<span class="small faint">No legacies yet</span>`}
    </div>
    ${player.overLegacyLimit && html`<div class="warn" style=${{ marginTop: '6px' }}>More than ${MAX_ACTIVE_LEGACIES} active legacies: discard down to ${MAX_ACTIVE_LEGACIES}.</div>`}
    <div class="tiny faint" style=${{ marginTop: '8px' }}>${played} game${played === 1 ? '' : 's'} · ${wins} win${wins === 1 ? '' : 's'}${player.advisers ? ` · ${player.advisers} starting adviser${player.advisers === 1 ? '' : 's'} stored` : ''}${player.retired ? ' · retired' : ''}</div>
  </button>`;
}

export function legacyNames(state) {
  const set = new Set();
  for (const p of state.players) for (const l of p.legacies) if (l.name) set.add(l.name);
  for (const g of state.games) for (const list of Object.values(g.legaciesAfter || {})) for (const l of list) if (l.name) set.add(l.name);
  return [...set].sort((a, b) => a.localeCompare(b));
}

function PlayerSheet({ state, player, onClose }) {
  const [name, setName] = useState(player.name);
  const [notes, setNotes] = useState(player.notes || '');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);
  const games = state.games.filter((g) => g.participants.some((x) => x.playerId === player.id));
  const wins = games.filter((g) => g.winnerId === player.id);
  const allTime = state.games.reduce((sum, g) => sum + (g.lineage?.[player.id] || 0), 0);
  const chancellorGames = games.filter((g) => g.participants.find((x) => x.playerId === player.id)?.role === 'chancellor').length;
  const activeCount = player.legacies.filter((l) => l.state === 'active').length;

  const saveName = () => name.trim() && name.trim() !== player.name && dispatch('player.update', { id: player.id, name: name.trim() });
  const saveNotes = () => notes !== (player.notes || '') && dispatch('player.update', { id: player.id, notes }, { quiet: true });

  async function remove() {
    const played = games.length > 0;
    if (!confirm(played ? `${player.name} has played games, so they'll be retired (kept in the history) instead of deleted. Continue?` : `Remove ${player.name}?`)) return;
    await dispatch('player.remove', { id: player.id });
    onClose();
  }

  return html`<${Sheet} title=${player.name} onClose=${onClose}>
    <datalist id="dl-legacies">${legacyNames(state).map((n) => html`<option value=${n} />`)}</datalist>
    <div class="stack">
      <${Field} label="Name"><input class="input" value=${name} maxlength="40" onInput=${(e) => setName(e.target.value)} onBlur=${saveName} /><//>
      <div><div class="kicker" style=${{ marginBottom: '4px' }}>Lineage color</div>
        <div class="chips">${COLORS.map((c) => html`<${Chip} on=${player.color === c.key} onClick=${() => dispatch('player.update', { id: player.id, color: c.key }, { quiet: true })}><${Dot} color=${c.key} />${c.label}<//>`)}</div></div>

      <div>
        <div class="row between"><h3 style=${{ margin: 0 }}>Legacies</h3><span class="small muted">${activeCount}/${MAX_ACTIVE_LEGACIES} active</span></div>
        <p class="tiny muted" style=${{ margin: '.2rem 0 .4rem' }}>Active legacies are faceup and public. Dormant ones are facedown, so a name is optional.</p>
        ${player.legacies.length === 0 && html`<p class="small faint">No legacies.</p>`}
        ${player.legacies.map((l) => html`<div class="legacy-row" key=${l.id}>
          <${SuitDot} suit=${l.suit} />
          <span class="nm">${l.name || html`<span class="faint">${l.state === 'dormant' ? 'Facedown legacy' : 'Unnamed legacy'}</span>`}
            ${l.alters && html` <span class="badge gold">Alters ${l.alters}</span>`}</span>
          <${Seg} options=${[{ key: 'active', label: 'Active' }, { key: 'dormant', label: 'Dormant' }]} value=${l.state}
            onChange=${(v) => dispatch('legacy.update', { playerId: player.id, legacyId: l.id, patch: { state: v } })} />
          <button class="iconbtn" aria-label="Edit legacy" onClick=${() => setEditing(l)}><${Icon} name="edit" size=${18} /></button>
        </div>`)}
        ${adding
          ? html`<${LegacyForm} onCancel=${() => setAdding(false)} onSave=${async (l) => { await dispatch('legacy.add', { playerId: player.id, legacy: l }); setAdding(false); }} />`
          : html`<button class="btn sm" style=${{ marginTop: '8px' }} onClick=${() => setAdding(true)}><${Icon} name="plus" size=${16} />Add legacy</button>`}
      </div>

      <div class="row between">
        <div><div style=${{ fontWeight: 600 }}>Stored starting advisers</div><div class="small muted">Facedown advisers kept for the next game</div></div>
        <${Stepper} value=${player.advisers || 0} min=${0} max=${3} onChange=${(v) => dispatch('player.update', { id: player.id, advisers: v }, { quiet: true })} />
      </div>

      <${Field} label="Notes (the story of this lineage)"><textarea class="input" value=${notes} onInput=${(e) => setNotes(e.target.value)} onBlur=${saveNotes}></textarea><//>

      <dl class="kv">
        <dt>Games played</dt><dd>${games.length}</dd>
        <dt>Wins</dt><dd>${wins.length}</dd>
        <dt>Games as Chancellor</dt><dd>${chancellorGames}</dd>
        <dt>Lineage points, all eras</dt><dd>${allTime}</dd>
      </dl>

      <div class="row wrap">
        ${player.retired && html`<button class="btn sm" onClick=${() => dispatch('player.update', { id: player.id, retired: false })}>Bring back</button>`}
        <button class="btn sm danger" onClick=${remove}><${Icon} name="trash" size=${16} />${games.length ? 'Retire player' : 'Remove player'}</button>
      </div>
    </div>
    ${editing && html`<${Sheet} title="Edit legacy" onClose=${() => setEditing(null)}>
      <${LegacyForm} initial=${editing} onCancel=${() => setEditing(null)}
        onDelete=${async () => { if (confirm('Discard this legacy?')) { await dispatch('legacy.remove', { playerId: player.id, legacyId: editing.id }); setEditing(null); } }}
        onSave=${async (l) => { await dispatch('legacy.update', { playerId: player.id, legacyId: editing.id, patch: l }); setEditing(null); }} />
    <//>`}
  <//>`;
}

export function LegacyForm({ initial, onSave, onCancel, onDelete, defaultState = 'active', hideState = false }) {
  const [l, setL] = useState(() => ({ name: '', suit: null, state: defaultState, alters: null, ...(initial || {}) }));
  const set = (patch) => setL({ ...l, ...patch });
  return html`<div class="pcard stack" style=${{ background: 'var(--bg)' }}>
    <${Field} label="Legacy name"><input class="input" list="dl-legacies" value=${l.name} placeholder=${l.state === 'dormant' ? 'Optional while facedown' : 'Name on the card'}
      onInput=${(e) => set({ name: e.target.value })} /><//>
    <div><div class="kicker" style=${{ marginBottom: '4px' }}>Suit (scores 1 point per matching card at sites you rule)</div>
      <${SuitPicker} value=${l.suit} onChange=${(suit) => set({ suit })} /></div>
    ${!hideState && html`<div class="row between"><span style=${{ fontWeight: 600 }}>Side</span>
      <${Seg} options=${[{ key: 'active', label: 'Active (faceup)' }, { key: 'dormant', label: 'Dormant' }]} value=${l.state} onChange=${(state) => set({ state })} /></div>`}
    <${Field} label="Alters a foundation?">
      <select class="input" value=${l.alters || ''} onChange=${(e) => set({ alters: e.target.value || null })}>
        <option value="">No</option>
        ${FOUNDATIONS.map((f) => html`<option value=${f.key}>${f.key}: ${f.normal} → ${f.altered}</option>`)}
      </select>
    <//>
    <div class="row">
      ${onDelete && html`<button class="btn sm danger" onClick=${onDelete}><${Icon} name="trash" size=${16} /></button>`}
      <span class="grow"></span>
      <button class="btn sm" onClick=${onCancel}>Cancel</button>
      <button class="btn sm primary" onClick=${() => onSave(l)}>Save</button>
    </div>
  </div>`;
}
