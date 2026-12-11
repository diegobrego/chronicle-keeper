import { useState } from '../vendor/hooks.mjs';
import { html, Icon, Link, Chip, Sheet, Dot, RoleBadge, Stepper, fmtDate } from '../ui.js';
import { dispatch, hubPath, store, myPlayerId } from '../store.js';
import { chronicleTasks } from '../chronicle.js';
import { OATH_GOALS, OATH, FOUNDATIONS, VICTORY, roman, eraStandings } from '../constants.js';

export function Overview({ state, onShare }) {
  const players = state.players.filter((p) => !p.retired);
  const lastGame = state.games[state.games.length - 1];
  return html`
    ${store.pending && html`<${PendingBanner} state=${state} pending=${store.pending} />`}
    ${state.games.length === 0 && !store.pending && html`<${Onboarding} state=${state} onShare=${onShare} />`}
    <${EraCard} state=${state} />
    ${players.length > 0 && !store.pending && html`<${Link} href=${hubPath('record')} class="btn gold big block" style=${{ marginTop: '14px' }}>
      <${Icon} name="flag" />Record a finished game<//>`}
    <${EmpireCard} state=${state} />
    <${NextGameCard} state=${state} />
    ${lastGame && html`<${LastGameCard} state=${state} game=${lastGame} />`}
  `;
}

function PendingBanner({ state, pending }) {
  const tasks = chronicleTasks(state, pending);
  const done = tasks.filter((t) => t.done).length;
  const mine = myPlayerId();
  const myOpen = tasks.filter((t) => mine && t.owner === mine && !t.done);
  const winner = state.players.find((p) => p.id === pending.base.winnerId);
  return html`<${Link} href=${hubPath('record')} class="banner imperial" style=${{ display: 'block', textDecoration: 'none' }}>
    <div class="row between">
      <div>
        <div class="kicker">Chronicle Phase open · game ${pending.gameNumber}</div>
        <div class="serif" style=${{ fontWeight: 700, fontSize: '1.1rem' }}>${winner?.name || 'Someone'} won. ${done} of ${tasks.length} parts done</div>
        <div class="small">${myOpen.length ? html`<b>Your part is waiting:</b> ${myOpen.map((t) => (t.task === 'sun' ? 'your legacies & relics' : t.title.split(':')[0])).join(', ')}` : 'Tap to see who still needs to fill in their part.'}</div>
      </div>
      <${Icon} name="next" />
    </div>
  <//>`;
}

function Onboarding({ state, onShare }) {
  const steps = [
    { done: false, label: 'Share the hub code with your group', action: html`<button class="btn sm" onClick=${onShare}>Share</button>` },
    { done: state.players.length > 0, label: 'Add the players (one lineage each)', action: html`<${Link} href=${hubPath('lineages')} class="btn sm">Add<//>` },
    { done: state.world.sites.cradle.some(Boolean), label: 'Optional: record the current map', action: html`<${Link} href=${hubPath('world')} class="btn sm">World<//>` },
    { done: false, label: 'After a game, tap "Record a finished game"', action: null },
  ];
  return html`<div class="banner">
    <h2 style=${{ marginBottom: '.3rem' }}>Welcome to your chronicle</h2>
    <ul class="list">
      ${steps.map((st, i) => html`<li>
        <span class=${`badge ${st.done ? 'gold' : ''}`}>${st.done ? html`<${Icon} name="check" size=${12} />` : i + 1}</span>
        <span class="grow small">${st.label}</span>${!st.done && st.action}
      </li>`)}
    </ul>
  </div>`;
}

function EraCard({ state }) {
  const target = state.settings.eraTarget;
  const standings = eraStandings(state)
    .map((x) => ({ ...x, player: state.players.find((p) => p.id === x.playerId) }))
    .filter((x) => x.player && (!x.player.retired || x.points > 0));
  const top = standings[0]?.points || 0;
  const reached = top >= target;
  const gamesThisEra = state.games.filter((g) => g.era === state.era.number).length;
  const winners = standings.filter((x) => x.points === top).map((x) => x.player.name);

  async function startEra() {
    if (!confirm(`End Era ${roman(state.era.number)} and start Era ${roman(state.era.number + 1)}? Lineage points reset to 0. Legacies, the Empire and the world stay as they are.`)) return;
    await dispatch('era.start');
  }

  return html`<div class="card">
    <div class="card-head">
      <div><div class="kicker">Era ${roman(state.era.number)} · first to ${target}</div><h2>Lineage points</h2></div>
      <span class="small muted">${gamesThisEra} game${gamesThisEra === 1 ? '' : 's'}</span>
    </div>
    ${reached && html`<div class="banner imperial" style=${{ marginTop: 0, marginBottom: '8px' }}>
      <div class="serif" style=${{ fontWeight: 700 }}>${winners.join(' & ')} ${winners.length > 1 ? 'share' : 'wins'} Era ${roman(state.era.number)}!</div>
      <p class="small" style=${{ margin: '.2rem 0 .5rem' }}>The era's target has been reached. When you're ready, start the next era.</p>
      <button class="btn sm primary" onClick=${startEra}>Start Era ${roman(state.era.number + 1)}</button>
    </div>`}
    ${standings.length === 0
      ? html`<p class="small muted">Add players to start keeping score.</p>`
      : standings.map((x) => html`<div class="standing" key=${x.playerId}>
          <div class="row"><${Dot} color=${x.player.color} imperial=${x.player.status !== 'exile'} /><span>${x.player.name}</span>
            ${x.player.status !== 'exile' && html`<${RoleBadge} status=${x.player.status} />`}</div>
          <div class="pts">${x.points}</div>
          <div class="bar"><i style=${{ width: `${Math.min(100, (x.points / target) * 100)}%` }}></i></div>
        </div>`)}
    ${!reached && state.games.length > 0 && html`<div class="row" style=${{ justifyContent: 'flex-end', marginTop: '6px' }}>
      <button class="btn ghost sm" onClick=${startEra}>End era early</button></div>`}
  </div>`;
}

function EmpireCard({ state }) {
  const [edit, setEdit] = useState(false);
  const chancellor = state.players.find((p) => p.status === 'chancellor');
  const citizens = state.players.filter((p) => p.status === 'citizen' && !p.retired);
  const exiles = state.players.filter((p) => p.status === 'exile' && !p.retired);
  return html`<div class="card">
    <div class="card-head"><div><div class="kicker">For the next game</div><h2>The Empire</h2></div>
      <button class="btn sm" onClick=${() => setEdit(true)}><${Icon} name="edit" size=${16} />Edit</button></div>
    ${chancellor
      ? html`<div class="row" style=${{ gap: '.6rem' }}>
          <span style=${{ color: 'var(--imperial)' }}><${Icon} name="crown" size=${28} /></span>
          <div><div class="kicker">Chancellor</div><div class="serif" style=${{ fontSize: '1.2rem', fontWeight: 600 }}>${chancellor.name}</div></div>
        </div>`
      : html`<p class="small muted">No Chancellor: the next game is set up with no Empire (Setup With No Empire).</p>`}
    ${citizens.length > 0 && html`<div style=${{ marginTop: '10px' }}><div class="kicker">Citizens</div>
      <div class="chips" style=${{ marginTop: '4px' }}>${citizens.map((p) => html`<span class="chip static soft"><${Dot} color=${p.color} imperial />${p.name}</span>`)}</div></div>`}
    ${exiles.length > 0 && html`<div style=${{ marginTop: '10px' }}><div class="kicker">Exiles</div>
      <div class="chips" style=${{ marginTop: '4px' }}>${exiles.map((p) => html`<span class="chip static soft"><${Dot} color=${p.color} />${p.name}</span>`)}</div></div>`}
    ${edit && html`<${EmpireSheet} state=${state} onClose=${() => setEdit(false)} />`}
  </div>`;
}

function EmpireSheet({ state, onClose }) {
  const players = state.players.filter((p) => !p.retired);
  const [chancellorId, setChancellor] = useState(state.players.find((p) => p.status === 'chancellor')?.id || null);
  const [citizens, setCitizens] = useState(new Set(state.players.filter((p) => p.status === 'citizen').map((p) => p.id)));
  const toggle = (id) => { const n = new Set(citizens); n.has(id) ? n.delete(id) : n.add(id); setCitizens(n); };
  async function save() {
    await dispatch('empire.set', { chancellorId, citizenIds: chancellorId ? [...citizens] : [] });
    onClose();
  }
  return html`<${Sheet} title="Edit the Empire" onClose=${onClose}
    actions=${html`<button class="btn" onClick=${onClose}>Cancel</button><button class="btn primary" onClick=${save}>Save</button>`}>
    <p class="small muted">Normally this updates itself when you record a game. Use this to fix things or to set up a chronicle you already started.</p>
    <h3>Chancellor</h3>
    <div class="chips">
      <${Chip} on=${!chancellorId} onClick=${() => setChancellor(null)}>No Empire<//>
      ${players.map((p) => html`<${Chip} on=${chancellorId === p.id} onClick=${() => setChancellor(p.id)}><${Dot} color=${p.color} />${p.name}<//>`)}
    </div>
    ${chancellorId && html`<h3 style=${{ marginTop: '14px' }}>Citizens</h3>
      <div class="chips">${players.filter((p) => p.id !== chancellorId).map((p) => html`<${Chip} on=${citizens.has(p.id)} onClick=${() => toggle(p.id)}><${Dot} color=${p.color} />${p.name}<//>`)}</div>`}
  <//>`;
}

function NextGameCard({ state }) {
  const activeAlterers = new Map();
  for (const p of state.players) for (const l of p.legacies) if (l.state === 'active' && l.alters) activeAlterers.set(l.alters, `${p.name}: ${l.name || 'a legacy'}`);
  async function flip(f) {
    const altered = !state.foundations[f.key];
    if (!altered && activeAlterers.has(f.key) && !confirm(`Foundation ${f.key} is being altered by an active legacy (${activeAlterers.get(f.key)}). Restore it anyway?`)) return;
    await dispatch('foundation.set', { key: f.key, altered });
  }
  return html`<div class="card">
    <div class="card-head"><div><div class="kicker">For the next game</div><h2>Oath & foundations</h2></div></div>
    <div class="kicker" style=${{ marginBottom: '4px' }}>Oathkeeper goal</div>
    <div class="chips">
      ${OATH_GOALS.map((o) => html`<${Chip} on=${state.oathGoal === o.key} onClick=${() => dispatch('oath.set', { goal: state.oathGoal === o.key ? null : o.key })}>${o.label}<//>`)}
    </div>
    ${!state.oathGoal && html`<p class="small muted" style=${{ marginTop: '6px', marginBottom: 0 }}>Not chosen yet. The winner of the last game swears the Oath.</p>`}
    ${state.oathGoal && html`<p class="small muted" style=${{ marginTop: '6px', marginBottom: 0 }}>
      <b>${OATH[state.oathGoal].oath}:</b> ${OATH[state.oathGoal].goal}. Successor: ${OATH[state.oathGoal].successor.toLowerCase()}.</p>`}
    <div class="kicker" style=${{ margin: '14px 0 6px' }}>Foundations <span class="faint">(tap to flip)</span></div>
    <div class="foundations">
      ${FOUNDATIONS.map((f) => {
        const alt = state.foundations[f.key];
        return html`<button class=${`foundation ${alt ? 'altered' : ''}`} onClick=${() => flip(f)} title=${activeAlterers.get(f.key) || ''}>
          <span class="num">${f.key}${alt ? ' · altered' : ''}${activeAlterers.has(f.key) ? ' · legacy' : ''}</span>
          <span class="nm">${alt ? f.altered : f.normal}</span>
        </button>`;
      })}
    </div>
    <div class="row between" style=${{ marginTop: '14px' }}>
      <div><div class="kicker">Reliquary</div><div class="small muted">Facedown relics held for the next Chancellor</div></div>
      <${Stepper} value=${state.reliquary} min=${0} max=${5} onChange=${(v) => dispatch('reliquary.set', { count: v }, { quiet: true })} label="Relics in the Reliquary" />
    </div>
  </div>`;
}

function LastGameCard({ state, game }) {
  const winner = state.players.find((p) => p.id === game.winnerId);
  return html`<${Link} href=${hubPath('chronicle', game.id)} class="card" style=${{ display: 'block', textDecoration: 'none' }}>
    <div class="kicker">Last game · ${fmtDate(game.date)}</div>
    <div class="row between" style=${{ marginTop: '4px' }}>
      <div>
        <div class="serif" style=${{ fontSize: '1.15rem', fontWeight: 600 }}>Game ${game.number}: ${winner?.name || 'unknown'} won</div>
        <div class="small muted">${VICTORY[game.victory]?.label}${game.vision ? ` (${game.vision})` : ''}${game.oathGoal ? ` · ${OATH[game.oathGoal].oath}` : ''}</div>
        ${game.constellation && html`<div class="small" style=${{ marginTop: '4px' }}><${Icon} name="star" size=${14} /> ${game.constellation}</div>`}
      </div>
      <${Icon} name="next" />
    </div>
  <//>`;
}

