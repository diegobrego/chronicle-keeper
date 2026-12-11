// Recording a finished game, New Foundations style: the Chronicle Phase is shared.
//  1. Whoever is holding a phone enters who played and how it ended (two quick screens).
//  2. That opens a live board. Every player picks themselves and fills in their own legacies & relics;
//     the winner does the Throne and the Stars, the Darkest Secret holder does the Beacon.
//     Anyone can fill in a part for a player who isn't there.
//  3. Anyone taps "Save to the chronicle" when it's done.
import { useState, useEffect, useMemo } from '../vendor/hooks.mjs';
import { html, Icon, Chip, Seg, Field, Dot, SuitDot, Stepper, Link } from '../ui.js';
import {
  dispatch, hubPath, navigate, store, toast, me, setMe, myPlayerId, authorName,
  startChronicle, savePending, cancelChronicle, finishChronicle,
} from '../store.js';
import {
  ROLES, VICTORIES, VISIONS, VISION, OATH_GOALS, OATH, FOUNDATIONS, SUIT, WIN_POINTS, MAX_ACTIVE_LEGACIES, ROLE, VICTORY,
} from '../constants.js';
import {
  today, buildPending, baseFrom, defaultSun, toDraft, computeEmpire, citizenshipCandidates,
  activeCount, computeLineage, nextOathOf, defaultReliquary, lockedFoundations, resultingFoundations,
  buildRecordPayload, chronicleTasks,
} from '../chronicle.js';
import { newId } from '../ops.js';
import { WorldEditor, knownNames } from './world.js';
import { LegacyForm, legacyNames } from './lineages.js';

const clone = (x) => JSON.parse(JSON.stringify(x));

export function RecordGame({ state, sub }) {
  const pending = store.pending;
  if (!pending) return html`<${StartForm} state=${state} />`;
  if (sub === 'edit') return html`<${StartForm} state=${state} pending=${pending} />`;
  if (sub?.startsWith('sun-')) return html`<${SunTask} state=${state} pending=${pending} pid=${sub.slice(4)} />`;
  if (sub === 'throne') return html`<${ThroneTask} state=${state} pending=${pending} />`;
  if (sub === 'beacon') return html`<${BeaconTask} state=${state} pending=${pending} />`;
  if (sub === 'stars') return html`<${StarsTask} state=${state} pending=${pending} />`;
  return html`<${Board} state=${state} pending=${pending} />`;
}

// =====================================================================
// 1. Start: who played, how it ended
// =====================================================================
function initStart(state) {
  const active = state.players.filter((p) => !p.retired);
  const last = state.games[state.games.length - 1];
  // Default: whoever played last time, plus anyone added since then.
  let ids = last ? active.filter((p) => last.participants.some((x) => x.playerId === p.id) || p.createdAt > last.createdAt).map((p) => p.id) : [];
  if (!ids.length) ids = active.map((p) => p.id);
  return {
    v: 2, step: 0, date: today(),
    participants: Object.fromEntries(active.map((p) => [p.id, { in: ids.includes(p.id), role: p.status }])),
    oathGoal: state.oathGoal, winnerId: null, victory: null, vision: null,
    banners: { peoplesFavor: null, darkestSecret: null },
  };
}
function startFromPending(state, pending) {
  const b = pending.base;
  const active = state.players.filter((p) => !p.retired || b.players.includes(p.id));
  return {
    v: 2, step: 0, date: b.date,
    participants: Object.fromEntries(active.map((p) => [p.id, { in: b.players.includes(p.id), role: b.roles[p.id] || p.status }])),
    oathGoal: b.oathGoal, winnerId: b.winnerId, victory: b.victory, vision: b.vision, banners: { ...b.banners },
  };
}

function StartForm({ state, pending }) {
  const editing = !!pending;
  const key = `ck:start:${store.code}`;
  const [d, setDraft] = useState(() => {
    if (editing) return startFromPending(state, pending);
    try { const saved = JSON.parse(localStorage.getItem(key)); if (saved?.v === 2) return saved; } catch { /* ignore */ }
    return initStart(state);
  });
  const [busy, setBusy] = useState(false);
  const set = (patch) => setDraft((x) => ({ ...x, ...(typeof patch === 'function' ? patch(x) : patch) }));
  useEffect(() => { if (!editing) try { localStorage.setItem(key, JSON.stringify(d)); } catch { /* ignore */ } }, [d]);
  useEffect(() => { window.scrollTo(0, 0); }, [d.step]);
  useEffect(() => {
    const missing = state.players.filter((p) => !p.retired && !d.participants[p.id]);
    if (missing.length) set((x) => ({ participants: { ...x.participants, ...Object.fromEntries(missing.map((p) => [p.id, { in: true, role: p.status }])) } }));
  }, [state.players.length]);

  const inIds = Object.keys(d.participants).filter((id) => d.participants[id].in && state.players.some((p) => p.id === id));
  const player = (id) => state.players.find((p) => p.id === id);
  const problems = {};
  if (inIds.length < 1) problems[0] = 'Pick at least one player.';
  else if (inIds.filter((id) => d.participants[id].role === 'chancellor').length > 1) problems[0] = 'Only one player can be the Chancellor.';
  if (!d.winnerId || !inIds.includes(d.winnerId)) problems[1] = 'Pick the winner.';
  else if (!d.victory) problems[1] = 'How did they win?';
  else if (d.victory === 'vision' && !d.vision) problems[1] = 'Which Vision?';

  async function open() {
    setBusy(true);
    try {
      if (editing) {
        await savePending(['base'], baseFrom(d, inIds));
        for (const pid of inIds) if (!pending.sun?.[pid]) await savePending(['sun', pid], defaultSun(state, pid));
        toast('Result updated');
      } else {
        await startChronicle(buildPending(state, d, authorName()));
        localStorage.removeItem(key);
      }
      navigate(hubPath('record'), { replace: true });
    } catch (e) {
      toast(e.message, null, true);
      if (/already open/.test(e.message)) navigate(hubPath('record'), { replace: true });
    } finally { setBusy(false); }
  }
  function cancel() {
    if (editing) return navigate(hubPath('record'));
    if (confirm('Throw away this game record?')) { localStorage.removeItem(key); navigate(hubPath()); }
  }

  const props = { state, d, set, inIds, player };
  return html`
    <${Bar} title=${editing ? 'Edit the result' : 'Record a game'} onClose=${cancel} />
    <main class="page no-nav" style=${{ paddingBottom: '110px' }}>
      <div class="wizard-steps">${[0, 1].map((i) => html`<i class=${i < d.step ? 'done' : i === d.step ? 'cur' : ''}></i>`)}<i></i></div>
      <div class="kicker" style=${{ marginTop: '10px' }}>Step ${d.step + 1} of 2${!editing ? ', then everyone does their part' : ''}</div>
      <h1>${d.step === 0 ? 'Who played?' : 'How did it end?'}</h1>
      ${d.step === 0 ? html`<${StepPlayers} ...${props} />` : html`<${StepOutcome} ...${props} />`}
      ${problems[d.step] && html`<p class="warn" style=${{ marginTop: '12px' }}>${problems[d.step]}</p>`}
    </main>
    <div class="wizard-foot"><div class="wizard-foot-inner">
      ${d.step > 0 && html`<button class="btn back" onClick=${() => set({ step: 0 })} aria-label="Back"><${Icon} name="back" /></button>`}
      ${d.step === 0
        ? html`<button class="btn primary big" disabled=${!!problems[0]} onClick=${() => set({ step: 1 })}>Next<${Icon} name="next" /></button>`
        : html`<button class="btn gold big" disabled=${busy || !!problems[0] || !!problems[1]} onClick=${open}>
            ${editing ? html`<${Icon} name="check" />Save result` : html`<${Icon} name="sun" />Start the Chronicle Phase`}</button>`}
    </div></div>
  `;
}

function Bar({ title, sub, onClose, icon = 'x', right }) {
  return html`<header class="topbar"><div class="topbar-inner">
    <button class="iconbtn" onClick=${onClose} aria-label="Close"><${Icon} name=${icon} /></button>
    <div class="grow"><div class="title">${title}</div><div class="sub">${sub || store.hub.state.name}</div></div>
    ${right}
  </div></header>`;
}

function StepPlayers({ state, d, set }) {
  const [newName, setNewName] = useState('');
  const players = state.players.filter((p) => !p.retired || d.participants[p.id]?.in);
  const setPart = (id, patch) => set((x) => {
    const participants = { ...x.participants, [id]: { ...x.participants[id], ...patch } };
    if (patch.role === 'chancellor') for (const k of Object.keys(participants)) if (k !== id && participants[k].role === 'chancellor') participants[k] = { ...participants[k], role: 'citizen' };
    return { participants };
  });
  async function addPlayer(e) {
    e.preventDefault();
    if (!newName.trim()) return;
    const res = await dispatch('player.add', { name: newName.trim() }, { quiet: true });
    if (res?.playerId) set((x) => ({ participants: { ...x.participants, [res.playerId]: { in: true, role: 'exile' } } }));
    setNewName('');
  }
  return html`
    <p class="muted small">Tap to include or leave out. Set each player's role as it was <b>at the end</b> of the game.</p>
    <${Field} label="Date played"><input class="input" type="date" value=${d.date} onInput=${(e) => set({ date: e.target.value })} /><//>
    ${players.map((p) => {
      const part = d.participants[p.id] || { in: false, role: p.status };
      return html`<div class=${`pcard ${part.in ? '' : 'off'}`} key=${p.id}>
        <div class="row between wrap">
          <button class="row" style=${{ background: 'none', border: 'none', padding: '4px 0', cursor: 'pointer', gap: '.6rem' }} onClick=${() => setPart(p.id, { in: !part.in })}>
            <span class=${`chip ${part.in ? 'on' : ''}`} style=${{ minHeight: '30px', padding: '.2rem .5rem' }}><${Icon} name=${part.in ? 'check' : 'plus'} size=${16} /></span>
            <${Dot} lg color=${p.color} /><span class="serif" style=${{ fontWeight: 600, fontSize: '1.05rem' }}>${p.name}</span>
          </button>
          ${part.in && html`<${Seg} options=${ROLES.map((r) => ({ key: r.key, label: r.label }))} value=${part.role} onChange=${(role) => setPart(p.id, { role })} />`}
        </div>
      </div>`;
    })}
    <form class="row" style=${{ marginTop: '10px' }} onSubmit=${addPlayer}>
      <input class="input grow" placeholder="Someone new played?" value=${newName} onInput=${(e) => setNewName(e.target.value)} />
      <button class="btn" disabled=${!newName.trim()}><${Icon} name="plus" size=${18} />Add</button>
    </form>
  `;
}

function StepOutcome({ d, set, inIds, player }) {
  const winnerRole = d.winnerId ? d.participants[d.winnerId]?.role : null;
  const victories = VICTORIES.filter((v) => !winnerRole || v.roles.includes(winnerRole));
  const bannerPick = (label, field) => html`<div style=${{ marginTop: '12px' }}>
    <div class="kicker" style=${{ marginBottom: '4px' }}>${label}</div>
    <div class="chips">
      <${Chip} on=${!d.banners[field]} onClick=${() => set({ banners: { ...d.banners, [field]: null } })}>Nobody<//>
      ${inIds.map((id) => html`<${Chip} on=${d.banners[field] === id} onClick=${() => set({ banners: { ...d.banners, [field]: id } })}><${Dot} color=${player(id).color} />${player(id).name}<//>`)}
    </div></div>`;
  const hint = VICTORIES.find((v) => v.key === d.victory)?.hint;
  return html`
    <div class="card">
      <h2>Winner</h2>
      <div class="chips">${inIds.map((id) => html`<${Chip} on=${d.winnerId === id} onClick=${() => set({ winnerId: id, victory: d.winnerId === id ? d.victory : null })}>
        <${Dot} color=${player(id).color} />${player(id).name} <span class="tiny" style=${{ opacity: 0.7 }}>${ROLE[d.participants[id].role].label}</span><//>`)}</div>
      ${d.winnerId && html`<h3 style=${{ marginTop: '14px' }}>Victory</h3>
        <div class="chips">${victories.map((v) => html`<${Chip} on=${d.victory === v.key} title=${v.hint} onClick=${() => set({ victory: v.key })}>${v.label}<//>`)}</div>
        ${hint && html`<p class="tiny muted" style=${{ marginTop: '6px' }}>${hint}.</p>`}`}
      ${d.victory === 'vision' && html`<h3 style=${{ marginTop: '12px' }}>Which Vision?</h3>
        <div class="chips">${VISIONS.map((v) => html`<${Chip} on=${d.vision === v.key} onClick=${() => set({ vision: v.key })}>${v.label} <span class="tiny" style=${{ opacity: 0.7 }}>${v.goal}</span><//>`)}</div>`}
    </div>
    <div class="card">
      <h2>At the end of the game</h2>
      <div class="kicker" style=${{ marginBottom: '4px' }}>Oathkeeper goal in this game</div>
      <div class="chips">${OATH_GOALS.map((o) => html`<${Chip} on=${d.oathGoal === o.key} onClick=${() => set({ oathGoal: o.key })}>${o.label}<//>`)}</div>
      ${bannerPick("Who held the People's Favor?", 'peoplesFavor')}
      ${bannerPick('Who held the Darkest Secret? (they do the Beacon)', 'darkestSecret')}
    </div>
  `;
}

// =====================================================================
// 2. The board: everyone's parts, live
// =====================================================================
function Board({ state, pending }) {
  const d = toDraft(state, pending);
  const player = (id) => state.players.find((p) => p.id === id);
  const winner = player(d.winnerId);
  const tasks = chronicleTasks(state, pending);
  const mine = myPlayerId();
  const doneCount = tasks.filter((t) => t.done).length;
  const [saving, setSaving] = useState(false);
  const empire = computeEmpire(state, d);
  const lin = computeLineage(state, d, empire, d.inIds);
  const nextOath = nextOathOf(d);
  const sunTasks = tasks.filter((t) => t.task === 'sun');
  const otherTasks = tasks.filter((t) => t.task !== 'sun');

  async function finish() {
    const missing = tasks.filter((t) => !t.done);
    if (missing.length) {
      const list = missing.map((t) => (t.task === 'sun' ? `${player(t.owner)?.name}'s legacies` : t.title.split(':')[0])).join(', ');
      if (!confirm(`Not done yet: ${list}.\n\nSave anyway? Unfinished parts keep their defaults (active legacies kept, nothing new activated, map unchanged).`)) return;
    }
    setSaving(true);
    try {
      await finishChronicle((fresh, p) => buildRecordPayload(fresh, p), { toastText: `Game ${pending.gameNumber} saved to the chronicle` });
      navigate(hubPath());
    } catch { /* toast shown */ } finally { setSaving(false); }
  }
  async function cancel() {
    if (!confirm('Cancel this Chronicle Phase? Everything filled in so far is thrown away.')) return;
    await cancelChronicle();
    navigate(hubPath());
  }

  const TaskRow = ({ t }) => {
    const owner = player(t.owner);
    const isMine = mine && t.owner === mine;
    const href = hubPath('record', t.key);
    return html`<li key=${t.key}>
      <span class=${`badge ${t.done ? 'gold' : ''}`} style=${{ minWidth: '26px', justifyContent: 'center' }}>${t.done ? html`<${Icon} name="check" size=${12} />` : '…'}</span>
      <div class="grow">
        <div class="row" style=${{ gap: '.4rem' }}>${t.task === 'sun' ? html`<${Dot} color=${owner?.color} /><b>${owner?.name}</b>` : html`<b>${t.title}</b>`}
          ${isMine && html`<span class="badge chancellor">You</span>`}</div>
        <div class="meta">${t.task === 'sun' ? t.title : html`${owner?.name || 'anyone'}`}${t.done ? ` · done${t.by && t.by !== owner?.name ? ` by ${t.by}` : ''}` : ' · waiting'}</div>
      </div>
      <${Link} href=${href} class=${`btn sm ${isMine && !t.done ? 'primary' : ''}`}>${t.done ? 'Edit' : isMine ? 'Do it' : 'Fill in'}<//>
    </li>`;
  };

  const myOpen = tasks.filter((t) => mine && t.owner === mine && !t.done);

  return html`
    <${Bar} title="Chronicle Phase" sub=${`Game ${pending.gameNumber} · ${state.name}`} icon="back" onClose=${() => navigate(hubPath())}
      right=${html`<${Link} href=${hubPath('record', 'edit')} class="btn ghost sm">Edit result<//>`} />
    <main class="page no-nav" style=${{ paddingBottom: '110px' }}>
      <div style=${{ marginTop: '14px' }}>
        <div class="kicker">${doneCount} of ${tasks.length} parts done · updates live</div>
        <h1>${winner?.name || '?'} won</h1>
        <div class="muted">${VICTORY[d.victory]?.label}${d.vision ? ` (Vision of ${VISION[d.vision].label})` : ''}${d.oathGoal ? ` · ${OATH[d.oathGoal].oath}` : ''}</div>
      </div>

      <${WhoAreYou} state=${state} ids=${d.inIds} />
      ${myOpen.length > 0 && html`<div class="banner imperial">
        <b>Your part${myOpen.length > 1 ? 's' : ''}:</b>
        <div class="chips" style=${{ marginTop: '6px' }}>${myOpen.map((t) => html`<${Link} href=${hubPath('record', t.key)} class="btn sm primary">${t.task === 'sun' ? 'My legacies & relics' : t.title.split(':')[0]}<//>`)}</div>
      </div>`}

      <div class="card">
        <div class="card-head"><div><div class="kicker">The Sun · everyone</div><h2>Legacies & relics</h2></div></div>
        <p class="small muted" style=${{ marginTop: '-4px' }}>Each player marks which legacies they activated, kept or lost, and the relics they held.</p>
        <ul class="list">${sunTasks.map((t) => html`<${TaskRow} t=${t} />`)}</ul>
      </div>
      <div class="card">
        <div class="card-head"><div><div class="kicker">Chronicle tasks</div><h2>The rest</h2></div></div>
        <ul class="list">${otherTasks.map((t) => html`<${TaskRow} t=${t} />`)}</ul>
      </div>

      <div class="card">
        <h2>If you saved now</h2>
        <dl class="kv">
          <dt>Points</dt><dd>${d.inIds.filter((id) => lin.points[id]).map((id) => `${player(id).name} +${lin.points[id]}`).join(', ') || 'none'}</dd>
          <dt>Chancellor</dt><dd>${winner?.name}${empire.broke ? ' (the Empire breaks)' : ''}</dd>
          <dt>Citizens</dt><dd>${empire.citizenIds.map((id) => player(id)?.name).join(', ') || 'none'}</dd>
          <dt>Next Oath</dt><dd>${nextOath ? OATH[nextOath].oath : html`<span class="faint">not chosen yet</span>`}</dd>
        </dl>
      </div>
      <div class="row" style=${{ justifyContent: 'center', marginTop: '16px' }}>
        <button class="btn danger sm" onClick=${cancel}><${Icon} name="trash" size=${16} />Cancel this record</button>
      </div>
    </main>
    <div class="wizard-foot"><div class="wizard-foot-inner">
      <button class=${`btn big ${doneCount === tasks.length ? 'gold' : 'primary'}`} disabled=${saving} onClick=${finish}>
        <${Icon} name="check" />Save to the chronicle${doneCount < tasks.length ? ` (${doneCount}/${tasks.length})` : ''}</button>
    </div></div>
  `;
}

function WhoAreYou({ state, ids }) {
  const m = me();
  const mine = m?.playerId && state.players.find((p) => p.id === m.playerId);
  const [open, setOpen] = useState(false);
  if (mine && !open) {
    return html`<p class="small muted" style=${{ marginTop: '10px' }}>You are <b>${mine.name}</b> on this phone. <button class="btn ghost sm" onClick=${() => setOpen(true)}>Change</button></p>`;
  }
  const players = [...ids.map((id) => state.players.find((p) => p.id === id)).filter(Boolean)];
  return html`<div class="banner">
    <b>Which one is you?</b>
    <p class="tiny muted" style=${{ margin: '2px 0 6px' }}>Pick yourself to see your part. Each phone remembers its player.</p>
    <div class="chips">${players.map((p) => html`<${Chip} on=${m?.playerId === p.id} onClick=${() => { setMe({ playerId: p.id, name: p.name }); setOpen(false); }}><${Dot} color=${p.color} />${p.name}<//>`)}
      <${Chip} onClick=${() => { setMe({ name: null }); setOpen(false); }}>Not playing<//></div>
  </div>`;
}

// =====================================================================
// 3. The parts
// =====================================================================
function TaskShell({ title, kicker, onSave, saving, children, saveLabel = 'Save · done' }) {
  return html`
    <${Bar} title=${title} icon="back" onClose=${() => navigate(hubPath('record'))} />
    <main class="page no-nav" style=${{ paddingBottom: '110px' }}>
      <div class="kicker" style=${{ marginTop: '14px' }}>${kicker}</div>
      <h1>${title}</h1>
      ${children}
    </main>
    <div class="wizard-foot"><div class="wizard-foot-inner">
      <button class="btn back" onClick=${() => navigate(hubPath('record'))} aria-label="Back"><${Icon} name="back" /></button>
      <button class="btn gold big" disabled=${saving} onClick=${onSave}><${Icon} name="check" />${saveLabel}</button>
    </div></div>`;
}

async function saveTask(path, value, setSaving) {
  setSaving(true);
  try {
    await savePending(path, { ...value, done: true, by: authorName(), at: new Date().toISOString() });
    toast('Saved. Thanks!');
    navigate(hubPath('record'));
  } catch { /* toast shown */ } finally { setSaving(false); }
}

// ---------- The Sun (one player) ----------
function SunTask({ state, pending, pid }) {
  const p = state.players.find((x) => x.id === pid);
  const initial = pending.sun?.[pid] || defaultSun(state, pid);
  const [s, setS] = useState(() => clone(initial));
  const [saving, setSaving] = useState(false);
  const [adding, setAdding] = useState(false);
  const names = useMemo(() => knownNames(state), [state.games.length]);
  if (!p || !pending.base.players.includes(pid)) return html`<${TaskShell} title="Not found" onSave=${() => navigate(hubPath('record'))}><p>That player isn't part of this game.</p><//>`;
  const role = pending.base.roles[pid];
  const isMe = myPlayerId() === pid;
  const update = (key, patch) => setS((x) => ({ ...x, entries: x.entries.map((e) => (e.key === key ? { ...e, ...patch } : e)) }));
  const updateLegacy = (key, patch) => setS((x) => ({ ...x, entries: x.entries.map((e) => (e.key === key ? { ...e, legacy: { ...e.legacy, ...patch } } : e)) }));
  const count = activeCount(s.entries);
  const winnerExile = pending.base.winnerId === pid && role === 'exile';

  return html`<${TaskShell} title=${isMe ? 'Your legacies & relics' : `${p.name}'s legacies & relics`} kicker=${`The Sun · ${ROLE[role].label}`}
    saving=${saving} onSave=${() => saveTask(['sun', pid], s, setSaving)}>
    <datalist id="dl-legacies">${legacyNames(state).map((n) => html`<option value=${n} />`)}</datalist>
    <datalist id="dl-relics">${names.relics.map((n) => html`<option value=${n} />`)}</datalist>
    ${!isMe && html`<p class="small muted">You're filling this in for ${p.name}.</p>`}
    <div class="card">
      <div class="row between"><h2 style=${{ margin: 0 }}>Legacies</h2><span class="small muted">${count}/${MAX_ACTIVE_LEGACIES} active</span></div>
      <p class="small muted" style=${{ margin: '.3rem 0 .4rem' }}>Flip dormant legacies whose goals you met to active.${role === 'exile' ? ' As an Exile, active legacies whose goals you no longer meet flip to dormant.' : ''}</p>
      ${winnerExile && html`<p class="tiny muted">You won as an Exile: anything that goes dormant here flips back to active when you're crowned.</p>`}
      ${state.foundations.III && html`<div class="hint">Public Ambitions is in play: use "Activated another legacy" for public legacies you won.</div>`}
      ${s.entries.map((e) => html`<div class="legacy-row" key=${e.key}>
        <${SuitDot} suit=${e.legacy.suit} />
        <span class="nm">${e.fromSetup ? html`<span class="muted">Legacy drawn at setup</span>` : (e.legacy.name || html`<span class="faint">Facedown legacy</span>`)}
          ${e.was === 'new' && html` <span class="badge gold">new</span>`}</span>
        ${e.was === 'active' && html`<${Seg} options=${[{ key: 'keep', label: 'Keep' }, ...(role === 'exile' ? [{ key: 'dormant', label: 'Dormant' }] : []), { key: 'discard', label: 'Discard' }]}
          value=${e.outcome} onChange=${(outcome) => update(e.key, { outcome })} />`}
        ${e.was === 'dormant' && html`<${Seg} options=${[{ key: 'activate', label: 'Activated' }, { key: 'discard', label: 'Not met' }]}
          value=${e.outcome} onChange=${(outcome) => update(e.key, { outcome })} />`}
        ${e.was === 'new' && html`<button class="iconbtn" aria-label="Remove" onClick=${() => setS((x) => ({ ...x, entries: x.entries.filter((y) => y.key !== e.key) }))}><${Icon} name="trash" size=${18} /></button>`}
        ${e.was === 'dormant' && e.outcome === 'activate' && html`<div style=${{ width: '100%' }} class="stack">
          <input class="input" list="dl-legacies" placeholder="Legacy name (now faceup)" value=${e.legacy.name} onInput=${(ev) => updateLegacy(e.key, { name: ev.target.value })} />
          <div class="chips">${Object.values(SUIT).map((x) => html`<${Chip} on=${e.legacy.suit === x.key} onClick=${() => updateLegacy(e.key, { suit: e.legacy.suit === x.key ? null : x.key })}><${SuitDot} suit=${x.key} />${x.label}<//>`)}</div>
          <select class="input" value=${e.legacy.alters || ''} onChange=${(ev) => updateLegacy(e.key, { alters: ev.target.value || null })}>
            <option value="">Doesn't alter a foundation</option>
            ${FOUNDATIONS.map((f) => html`<option value=${f.key}>Alters ${f.key}: ${f.normal} → ${f.altered}</option>`)}
          </select>
        </div>`}
      </div>`)}
      ${count > MAX_ACTIVE_LEGACIES && html`<p class="warn">More than ${MAX_ACTIVE_LEGACIES} active: discard down to ${MAX_ACTIVE_LEGACIES}.</p>`}
      ${adding
        ? html`<${LegacyForm} hideState onCancel=${() => setAdding(false)} onSave=${(l) => { setS((x) => ({ ...x, entries: [...x.entries, { key: newId(), legacy: { ...l, id: newId(), state: 'active' }, was: 'new', outcome: 'activate' }] })); setAdding(false); }} />`
        : html`<button class="btn sm" style=${{ marginTop: '6px' }} onClick=${() => setAdding(true)}><${Icon} name="plus" size=${16} />Activated another legacy</button>`}
    </div>
    <div class="card">
      <h2>Relics you held at the end</h2>
      <p class="small muted" style=${{ marginTop: '-4px' }}>Everyone reveals them in the Sun task.</p>
      <${RelicInput} list=${s.relics} onChange=${(relics) => setS((x) => ({ ...x, relics }))} />
    </div>
    <div class="card row between">
      <div><div style=${{ fontWeight: 600 }}>Starting advisers you keep</div><div class="small muted">Facedown, for the next game (from the World or Beacon task)</div></div>
      <${Stepper} value=${s.advisers || 0} min=${0} max=${3} onChange=${(advisers) => setS((x) => ({ ...x, advisers }))} />
    </div>
  <//>`;
}

function RelicInput({ list, onChange }) {
  const [v, setV] = useState('');
  const add = () => { if (v.trim()) { onChange([...list, v.trim()]); setV(''); } };
  return html`<div>
    <div class="relics">${list.map((r, i) => html`<span class="relic"><${Icon} name="gem" size=${12} />${r}
      <button class="iconbtn" style=${{ width: '22px', height: '22px' }} aria-label="Remove" onClick=${() => onChange(list.filter((_, j) => j !== i))}><${Icon} name="x" size=${12} /></button></span>`)}</div>
    <div class="row" style=${{ marginTop: '6px' }}>
      <input class="input grow" list="dl-relics" placeholder="Relic name" value=${v} onInput=${(e) => setV(e.target.value)} onKeyDown=${(e) => e.key === 'Enter' && (e.preventDefault(), add())} />
      <button class="btn sm" onClick=${add} disabled=${!v.trim()}><${Icon} name="plus" size=${16} />Add</button>
    </div>
  </div>`;
}

// ---------- The Throne ----------
function ThroneTask({ state, pending }) {
  const base = toDraft(state, pending);
  const [t, setT] = useState(() => {
    const x = clone(pending.throne || {});
    if (x.reliquary == null) x.reliquary = defaultReliquary(state, base, computeEmpire(state, base));
    return x;
  });
  const [saving, setSaving] = useState(false);
  const d = { ...base, ...t };
  const set = (patch) => setT((x) => ({ ...x, ...(typeof patch === 'function' ? patch({ ...base, ...x }) : patch) }));
  const player = (id) => state.players.find((p) => p.id === id);
  const empire = computeEmpire(state, d);
  const winner = player(d.winnerId);
  const lin = computeLineage(state, d, empire, d.inIds);
  const exiles = citizenshipCandidates(state, d);
  const visionOath = d.victory === 'vision' && d.vision ? VISION[d.vision].oath : null;
  const remaining = lin.points[d.winnerId];
  const formerChancellor = state.players.find((p) => (d.participants[p.id] ? d.participants[p.id].role : p.status) === 'chancellor');
  const winnerSunDone = !!pending.sun?.[d.winnerId]?.done;
  const toggleCitizen = (id) => set((x) => ({ citizens: x.citizens.includes(id) ? x.citizens.filter((c) => c !== id) : [...x.citizens, id] }));

  return html`<${TaskShell} title="The Throne" kicker=${`Chronicle task 2 · ${winner?.name}`} saving=${saving}
    onSave=${() => (remaining < 0 ? toast('The winner is giving away more points than they score.', null, true) : saveTask(['throne'], t, setSaving))}>
    <div class="card">
      <h2>Crown the Chancellor</h2>
      <div class="row" style=${{ gap: '.6rem' }}><span style=${{ color: 'var(--imperial)' }}><${Icon} name="crown" size=${28} /></span>
        <div><div class="serif" style=${{ fontSize: '1.2rem', fontWeight: 600 }}>${winner?.name}</div>
          <div class="small muted">${empire.broke ? 'An Exile won: the Empire breaks. The former Chancellor and all Citizens become Exiles.'
            : empire.newDynasty ? `A Citizen won: a new dynasty begins.${formerChancellor ? ` ${formerChancellor.name} becomes a Citizen.` : ''}`
            : 'The Chancellor holds on to power.'}</div></div></div>
      <h3 style=${{ marginTop: '14px' }}>Offer Citizenship</h3>
      ${exiles.length === 0 ? html`<p class="small muted">No Exiles to offer Citizenship to.</p>`
        : html`<p class="small muted" style=${{ marginBottom: '6px' }}>Tap the Exiles who accepted.</p><div class="chips">${exiles.map((p) => html`<${Chip} on=${d.citizens.includes(p.id)} onClick=${() => toggleCitizen(p.id)}><${Dot} color=${p.color} />${p.name}<//>`)}</div>`}
      ${empire.citizenIds.length > 0 && html`<p class="small" style=${{ marginTop: '8px' }}>Citizens next game: ${empire.citizenIds.map((id) => player(id)?.name).join(', ')}</p>`}
    </div>

    <div class="card">
      <h2>Score lineage points</h2>
      <div class="row between">
        <div><div class="small muted">${winner?.name} scores</div><div class="score-total">${remaining}</div></div>
        <div class="small muted" style=${{ textAlign: 'right' }}>${WIN_POINTS} for winning<br />+ ${lin.legacyPoints} from legacies${lin.given ? html`<br />− ${lin.given * 2} given away` : ''}</div>
      </div>
      ${!winnerSunDone && html`<div class="hint">${winner?.name} hasn't done their legacies yet, so only the legacies they already had are listed. You can come back and edit this.</div>`}
      ${lin.winnerLegacies.length > 0 ? html`<p class="small muted" style=${{ margin: '10px 0 4px' }}>Each legacy scores 1 point per matching card at sites ${winner?.name} rules (not advisers).</p>
        ${lin.winnerLegacies.map((l) => html`<div class="legacy-row" key=${l.id}><${SuitDot} suit=${l.suit} /><span class="nm">${l.name || 'Legacy'} ${l.suit ? html`<span class="tiny faint">${SUIT[l.suit].label}</span>` : ''}</span>
          <${Stepper} value=${d.legacyPoints[l.id] || 0} onChange=${(v) => set((x) => ({ legacyPoints: { ...x.legacyPoints, [l.id]: v } }))} max=${20} /></div>`)}`
        : html`<p class="small muted" style=${{ marginTop: '8px' }}>${winner?.name} has no active legacies, so no bonus points.</p>`}
      ${d.inIds.length > 1 && html`<h3 style=${{ marginTop: '14px' }}>Give points away <span class="tiny faint">(2 of yours = 1 of theirs)</span></h3>
        ${d.inIds.filter((id) => id !== d.winnerId).map((id) => html`<div class="legacy-row" key=${id}><${Dot} color=${player(id).color} /><span class="nm">${player(id).name}</span>
          <${Stepper} value=${d.gifts[id] || 0} max=${(d.gifts[id] || 0) + Math.floor(Math.max(0, remaining) / 2)} onChange=${(v) => set((x) => ({ gifts: { ...x.gifts, [id]: v } }))} /></div>`)}`}
    </div>

    <div class="card">
      <h2>Swear an Oath</h2>
      ${visionOath
        ? html`<p class="small">Won by the Vision of ${VISION[d.vision].label}: the next game uses the <b>${OATH[visionOath].oath}</b>.</p>`
        : html`<p class="small muted" style=${{ marginBottom: '6px' }}>Choose a different Oathkeeper goal for the next game.</p>
          <div class="chips">${OATH_GOALS.map((o) => html`<${Chip} on=${d.nextOathGoal === o.key} disabled=${o.key === d.oathGoal}
            onClick=${() => set({ nextOathGoal: d.nextOathGoal === o.key ? null : o.key })}>${o.label}<//>`)}</div>`}
    </div>

    <div class="card stack">
      <h2>Edifice & Reliquary</h2>
      <${Field} label="Edifice built (optional)"><input class="input" value=${d.edifice} placeholder="Which edifice was built, and where" onInput=${(e) => set({ edifice: e.target.value })} /><//>
      <div class="row between">
        <div><div style=${{ fontWeight: 600 }}>Reliquary</div><div class="small muted">${empire.broke ? 'Emptied when the Empire broke, then' : 'Plus'} the winner's relics (max 5)</div></div>
        <${Stepper} value=${d.reliquary ?? 0} min=${0} max=${5} onChange=${(v) => set({ reliquary: v })} />
      </div>
    </div>
  <//>`;
}

// ---------- The Beacon ----------
function BeaconTask({ state, pending }) {
  const base = toDraft(state, pending);
  const empire = computeEmpire(state, base);
  const locked = lockedFoundations(state, base, empire);
  const [f, setF] = useState(() => resultingFoundations(state, base, empire));
  const [saving, setSaving] = useState(false);
  const holder = state.players.find((p) => p.id === (base.banners.darkestSecret || base.winnerId));
  return html`<${TaskShell} title="The Beacon" kicker=${`Chronicle task 4 · ${holder?.name || ''}`} saving=${saving}
    onSave=${() => saveTask(['beacon'], { foundations: f }, setSaving)}>
    <div class="card">
      <h2>Shape Foundation</h2>
      <p class="small muted">Legacies that alter foundations flip them automatically (marked "legacy"). You may flip <b>one</b> altered foundation back to normal, unless an active legacy is altering it.</p>
      <div class="foundations">${FOUNDATIONS.map((x) => {
        const alt = !!f[x.key];
        const lock = locked.get(x.key);
        return html`<button class=${`foundation ${alt ? 'altered' : ''}`} disabled=${!!lock && alt} onClick=${() => setF({ ...f, [x.key]: !alt })}>
          <span class="num">${x.key}${alt ? ' · altered' : ''}${lock ? ' · legacy' : ''}</span><span class="nm">${alt ? x.altered : x.normal}</span>
        </button>`;
      })}</div>
    </div>
    <p class="small muted">Newcomers, the stranger you welcome and the World task's starting advisers are handled with the cards. Each player notes their kept starting advisers in their own legacies part.</p>
  <//>`;
}

// ---------- The Stars ----------
function StarsTask({ state, pending }) {
  const [s, setS] = useState(() => ({ world: clone(pending.stars?.world || state.world), constellation: pending.stars?.constellation || '', story: pending.stars?.story || '' }));
  const [saving, setSaving] = useState(false);
  const names = useMemo(() => knownNames(state), [state.games.length]);
  const winner = state.players.find((p) => p.id === pending.base.winnerId);

  function archiveRivals() {
    // Rival sites go to the Atlas (Cradlemost on top) with relics & intact edifices; Imperial sites shift Cradleward.
    const w = clone(s.world);
    const order = ['cradle', 'provinces', 'hinterland'];
    const rivals = [];
    const keep = [];
    for (const r of order) for (const site of w.sites[r]) { if (!site) continue; (site.imperial ? keep : rivals).push(site); }
    w.atlas = [...rivals.map((x) => ({ ...x, imperial: false, cards: x.cards.filter((c) => c.kind === 'edifice' && !c.ruined) })), ...w.atlas];
    for (const r of order) for (let i = 0; i < w.sites[r].length; i++) w.sites[r][i] = keep.shift() || null;
    setS((x) => ({ ...x, world: w }));
    toast(`${rivals.length} rival site${rivals.length === 1 ? '' : 's'} moved to the Atlas`);
  }

  return html`<${TaskShell} title="The Stars" kicker=${`Chronicle task 5 · ${winner?.name || ''}`} saving=${saving}
    onSave=${() => saveTask(['stars'], s, setSaving)}>
    <div class="card stack">
      <${Field} label="Constellation the winner drew"><input class="input" value=${s.constellation} placeholder="e.g. The Broken Crown" onInput=${(e) => setS((x) => ({ ...x, constellation: e.target.value }))} /><//>
      <${Field} label="The story of this game (optional)"><textarea class="input" rows="5" value=${s.story} placeholder="Who betrayed whom, the last-round dash for the Scepter..."
        onInput=${(e) => setS((x) => ({ ...x, story: e.target.value }))}></textarea><//>
    </div>
    <div class="card">
      <h2>The world for the next game</h2>
      <p class="small muted">Mark the sites the new Empire rules as Imperial, then archive the rest. Tap any site to fix its denizens and relics. If nothing changed, just save.</p>
      <button class="btn sm" onClick=${archiveRivals}><${Icon} name="map" size=${16} />Archive all non-Imperial sites</button>
      <${WorldEditor} world=${s.world} names=${names} onChange=${(world) => setS((x) => ({ ...x, world }))} />
    </div>
  <//>`;
}

