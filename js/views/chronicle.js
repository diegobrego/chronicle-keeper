import { useState } from '../vendor/hooks.mjs';
import { html, Icon, Link, Dot, Empty, Field, Stepper, fmtDate, SuitDot } from '../ui.js';
import { dispatch, hubPath, navigate } from '../store.js';
import { VICTORY, OATH, VISION, ROLE, roman, eraStandings } from '../constants.js';
import { WorldEditor } from './world.js';

export function Chronicle({ state }) {
  const games = [...state.games].reverse();
  const eras = [...new Set(games.map((g) => g.era))];
  const pname = (id) => state.players.find((p) => p.id === id);

  return html`
    <div class="row between" style=${{ marginTop: '14px' }}>
      <div><div class="kicker">Every game, in order</div><h1>The chronicle</h1></div>
      <${Link} href=${hubPath('record')} class="btn gold sm"><${Icon} name="plus" size=${16} />Record game<//>
    </div>
    ${games.length === 0 && html`<div class="card"><${Empty} icon="book" title="No games recorded yet">After your next game, tap "Record game" and follow the Chronicle Phase.<//></div>`}
    ${eras.map((era) => {
      const past = state.pastEras.find((e) => e.number === era);
      return html`<div class="card flush" key=${era}>
        <div style=${{ padding: '12px 14px 4px' }}>
          <div class="row between"><h2 style=${{ margin: 0 }}>Era ${roman(era)}</h2>
            ${past ? html`<span class="badge gold">Won by ${past.winnerIds.map((w) => pname(w)?.name).join(' & ') || 'nobody'}</span>` : html`<span class="badge">In progress</span>`}</div>
        </div>
        <ul class="list" style=${{ padding: '0 14px' }}>
          ${games.filter((g) => g.era === era).map((g) => {
            const w = pname(g.winnerId);
            return html`<li class="tap game-row" key=${g.id} onClick=${() => navigate(hubPath('chronicle', g.id))}>
              <span class="num">${g.number}</span>
              <div class="grow">
                <div class="row" style=${{ gap: '.4rem' }}><${Dot} color=${w?.color} /><b>${w?.name || 'Unknown'}</b><span class="muted small">· ${VICTORY[g.victory]?.label}</span></div>
                <div class="meta">${fmtDate(g.date)}${g.constellation ? ` · ★ ${g.constellation}` : ''} · +${g.lineage?.[g.winnerId] ?? 0} pts</div>
              </div>
              <${Icon} name="next" size=${18} />
            </li>`;
          })}
        </ul>
      </div>`;
    })}
    ${state.pastEras.length > 0 && html`<div class="card"><h2>Past eras</h2>
      ${[...state.pastEras].reverse().map((e) => html`<div style=${{ marginBottom: '10px' }}>
        <div class="kicker">Era ${roman(e.number)} · ${fmtDate(e.startedAt)} – ${fmtDate(e.endedAt)}</div>
        <div class="chips" style=${{ marginTop: '4px' }}>${e.standings.filter((s) => pname(s.playerId)).map((s) => html`<span class="chip static soft"><${Dot} color=${pname(s.playerId)?.color} />${pname(s.playerId)?.name}: ${s.points}</span>`)}</div>
      </div>`)}
    </div>`}
  `;
}

export function GameDetail({ state, gameId }) {
  const g = state.games.find((x) => x.id === gameId);
  const [story, setStory] = useState(g?.story || '');
  const [constellation, setConstellation] = useState(g?.constellation || '');
  const [editPoints, setEditPoints] = useState(null);
  const [showWorld, setShowWorld] = useState(false);
  if (!g) return html`<div class="card"><${Empty} title="Game not found">It may have been deleted.<//><${Link} href=${hubPath('chronicle')} class="btn block">Back<//></div>`;

  const p = (id) => state.players.find((x) => x.id === id);
  const winner = p(g.winnerId);
  const save = (patch) => dispatch('game.update', { id: g.id, patch });
  const eraTotal = new Map(eraStandings(state, g.era).map((x) => [x.playerId, x.points]));

  async function remove() {
    if (!confirm(`Delete game ${g.number} from the chronicle? This only removes the record (and its points). It doesn't change the current Empire, legacies or map.`)) return;
    await dispatch('game.remove', { id: g.id });
    navigate(hubPath('chronicle'));
  }

  return html`
    <div style=${{ marginTop: '14px' }}>
      <${Link} href=${hubPath('chronicle')} class="btn ghost sm" style=${{ paddingLeft: 0 }}><${Icon} name="back" size=${16} />Chronicle<//>
      <div class="kicker">Era ${roman(g.era)} · Game ${g.number} · ${fmtDate(g.date)}</div>
      <h1>${winner?.name || 'Unknown'} won</h1>
      <div class="muted">${VICTORY[g.victory]?.label} victory${g.vision ? ` with the Vision of ${VISION[g.vision]?.label}` : ''}${g.oathGoal ? ` · ${OATH[g.oathGoal].oath}` : ''}</div>
    </div>

    <div class="card">
      <div class="card-head"><h2>Players</h2>
        ${!editPoints && html`<button class="btn sm" onClick=${() => setEditPoints({ ...g.lineage })}><${Icon} name="edit" size=${16} />Fix points</button>`}</div>
      <ul class="list">
        ${g.participants.map((x) => {
          const pl = p(x.playerId);
          return html`<li key=${x.playerId}>
            <${Dot} color=${x.color || pl?.color} imperial=${x.role !== 'exile'} />
            <div class="grow"><div>${pl?.name || 'Unknown'} ${x.playerId === g.winnerId && html`<span class="badge gold">Winner</span>`}</div>
              <div class="meta">${ROLE[x.role]?.label} at the end${g.rolesAfter?.[x.playerId] && g.rolesAfter[x.playerId] !== x.role ? ` → ${ROLE[g.rolesAfter[x.playerId]].label}` : ''}
                ${g.banners?.peoplesFavor === x.playerId ? " · People's Favor" : ''}${g.banners?.darkestSecret === x.playerId ? ' · Darkest Secret' : ''}</div>
              ${g.relicsRevealed?.[x.playerId]?.length > 0 && html`<div class="relics">${g.relicsRevealed[x.playerId].map((r) => html`<span class="relic"><${Icon} name="gem" size=${12} />${r}</span>`)}</div>`}
            </div>
            ${editPoints
              ? html`<${Stepper} value=${editPoints[x.playerId] || 0} onChange=${(v) => setEditPoints({ ...editPoints, [x.playerId]: v })} />`
              : html`<div class="center"><div class="serif" style=${{ fontWeight: 700, fontSize: '1.15rem' }}>+${g.lineage?.[x.playerId] || 0}</div><div class="tiny faint">${eraTotal.get(x.playerId) || 0} in era</div></div>`}
          </li>`;
        })}
      </ul>
      ${editPoints && html`<div class="row" style=${{ justifyContent: 'flex-end', marginTop: '8px' }}>
        <button class="btn sm" onClick=${() => setEditPoints(null)}>Cancel</button>
        <button class="btn sm primary" onClick=${async () => { await save({ lineage: editPoints }); setEditPoints(null); }}>Save points</button></div>`}
    </div>

    ${(g.legacyLog?.length > 0 || g.edifice || g.nextOathGoal) && html`<div class="card">
      <h2>Chronicle Phase</h2>
      <dl class="kv">
        ${g.nextOathGoal && html`<dt>Oath sworn</dt><dd>${OATH[g.nextOathGoal].oath}</dd>`}
        ${g.edifice && html`<dt>Edifice built</dt><dd>${g.edifice}</dd>`}
      </dl>
      ${g.legacyLog?.length > 0 && html`<ul class="list" style=${{ marginTop: '8px' }}>${g.legacyLog.map((t) => html`<li class="small"><${Icon} name="star" size=${14} />${t}</li>`)}</ul>`}
    </div>`}

    <div class="card stack">
      <h2>The story</h2>
      <${Field} label="Constellation"><input class="input" value=${constellation} placeholder="Name the stars the winner drew" onInput=${(e) => setConstellation(e.target.value)}
        onBlur=${() => constellation !== (g.constellation || '') && save({ constellation })} /><//>
      <${Field} label="What happened"><textarea class="input" rows="6" value=${story} placeholder="Betrayals, last-round heroics, who burned what..."
        onInput=${(e) => setStory(e.target.value)} onBlur=${() => story !== (g.story || '') && save({ story })}></textarea><//>
    </div>

    ${g.worldAfter && html`<div class="card">
      <div class="card-head"><h2>The world after this game</h2>
        <button class="btn sm" onClick=${() => setShowWorld(!showWorld)}>${showWorld ? 'Hide' : 'Show'}</button></div>
      ${showWorld && html`<${WorldEditor} world=${g.worldAfter} readOnly />`}
    </div>`}

    ${g.legaciesAfter && html`<div class="card"><h2>Legacies after this game</h2>
      <ul class="list">${Object.entries(g.legaciesAfter).map(([pid, list]) => html`<li>
        <${Dot} color=${p(pid)?.color} /><div class="grow"><div>${p(pid)?.name}</div>
          <div class="chips" style=${{ marginTop: '4px' }}>${list.length === 0 ? html`<span class="tiny faint">none</span>` : list.map((l) => html`<span class="chip static soft" style=${l.state === 'dormant' ? { borderStyle: 'dashed', opacity: 0.7 } : {}}><${SuitDot} suit=${l.suit} />${l.name || (l.state === 'dormant' ? 'facedown' : 'unnamed')}</span>`)}</div></div>
      </li>`)}</ul></div>`}

    <div class="row" style=${{ marginTop: '18px', justifyContent: 'center' }}>
      <button class="btn danger sm" onClick=${remove}><${Icon} name="trash" size=${16} />Delete this game</button>
    </div>
  `;
}

