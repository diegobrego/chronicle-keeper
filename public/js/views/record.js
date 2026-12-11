// "Record a finished game": a step-by-step walk through the New Foundations Chronicle Phase.
// Everything is prefilled from the hub, so the minimum is: who played -> who won -> save.
import { useState, useEffect, useMemo } from 'preact/hooks';
import { html, Icon, Chip, Seg, Field, Dot, SuitDot, Stepper } from '../ui.js';
import { dispatch, hubPath, navigate, store, toast } from '../store.js';
import {
  ROLES, VICTORIES, VISIONS, VISION, OATH_GOALS, OATH, FOUNDATIONS, SUIT, WIN_POINTS, MAX_ACTIVE_LEGACIES, ROLE,
} from '../constants.js';
import { WorldEditor, knownNames } from './world.js';
import { LegacyForm, legacyNames } from './lineages.js';

const clone = (x) => JSON.parse(JSON.stringify(x));
const today = () => new Date().toISOString().slice(0, 10);
const uid = () => Math.random().toString(36).slice(2, 10);

const STEPS = [
  { key: 'players', title: 'Who played?', kicker: 'Step 1' },
  { key: 'outcome', title: 'How did it end?', kicker: 'Step 2' },
  { key: 'sun', title: 'The Sun: legacies', kicker: 'Chronicle task 1' },
  { key: 'throne', title: 'The Throne: Empire & points', kicker: 'Chronicle task 2' },
  { key: 'world', title: 'The Beacon & the world', kicker: 'Chronicle tasks 3–4' },
  { key: 'stars', title: 'The Stars: the story', kicker: 'Chronicle task 5' },
];

function initDraft(state) {
  const active = state.players.filter((p) => !p.retired);
  const last = state.games[state.games.length - 1];
  // Default: whoever played last time, plus anyone added since then.
  let ids = last ? active.filter((p) => last.participants.some((x) => x.playerId === p.id) || p.createdAt > last.createdAt).map((p) => p.id) : [];
  if (!ids.length) ids = active.map((p) => p.id);
  return {
    v: 1,
    baseVersion: store.hub.version,
    step: 0,
    date: today(),
    participants: Object.fromEntries(active.map((p) => [p.id, { in: ids.includes(p.id), role: p.status }])),
    oathGoal: state.oathGoal,
    winnerId: null,
    victory: null,
    vision: null,
    banners: { peoplesFavor: null, darkestSecret: null },
    legacies: null,
    relics: {},
    citizens: [],
    legacyPoints: {},
    gifts: {},
    nextOathGoal: null,
    edifice: '',
    reliquary: null,
    foundations: null,
    world: clone(state.world),
    constellation: '',
    story: '',
  };
}

function buildLegacyEntries(state, d) {
  const out = {};
  for (const p of state.players) {
    if (!d.participants[p.id]?.in) continue;
    const entries = p.legacies.map((l) => ({ key: l.id, legacy: { ...l }, was: l.state, outcome: l.state === 'active' ? 'keep' : 'discard' }));
    if (!state.foundations.III) {
      entries.push({ key: `setup-${p.id}`, legacy: { id: uid(), name: '', suit: null, state: 'dormant', alters: null }, was: 'dormant', outcome: 'discard', fromSetup: true });
    }
    out[p.id] = entries;
  }
  return out;
}

// ---------- derived results ----------
function computeEmpire(state, d) {
  const winnerRole = d.participants[d.winnerId]?.role || 'exile';
  const citizens = new Set();
  if (winnerRole !== 'exile') {
    for (const p of state.players) {
      const part = d.participants[p.id];
      const role = part?.in ? part.role : p.status;
      if (role === 'citizen' || role === 'chancellor') citizens.add(p.id);
    }
  }
  for (const id of d.citizens) citizens.add(id);
  citizens.delete(d.winnerId);
  return { chancellorId: d.winnerId, citizenIds: [...citizens], broke: winnerRole === 'exile', newDynasty: winnerRole === 'citizen', winnerRole };
}

function finalLegacies(state, d, pid, empire) {
  const restore = (pid === d.winnerId && empire.broke) || d.citizens.includes(pid);
  const out = [];
  for (const e of d.legacies?.[pid] || []) {
    if (e.outcome === 'discard') continue;
    const l = { ...e.legacy };
    if (e.outcome === 'dormant') l.state = restore ? 'active' : 'dormant';
    else l.state = 'active';
    out.push(l);
  }
  return out;
}

function legacyLog(state, d, empire) {
  const lines = [];
  const name = (id) => state.players.find((p) => p.id === id)?.name || 'Someone';
  for (const [pid, entries] of Object.entries(d.legacies || {})) {
    const restore = (pid === d.winnerId && empire.broke) || d.citizens.includes(pid);
    for (const e of entries) {
      const ln = e.legacy.name || 'a legacy';
      if (e.outcome === 'activate') lines.push(`${name(pid)} activated ${ln}`);
      else if (e.outcome === 'dormant') lines.push(restore ? `${name(pid)} kept ${ln} active (joined the Empire)` : `${name(pid)}'s ${ln} went dormant`);
      else if (e.outcome === 'discard' && e.was === 'active') lines.push(`${name(pid)} discarded ${ln}`);
    }
  }
  return lines;
}

// ---------- component ----------
export function RecordGame({ state }) {
  const key = `ck:draft:${store.code}`;
  const [d, setDraft] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (saved?.v === 1) return saved;
    } catch { /* ignore */ }
    return initDraft(state);
  });
  const [saving, setSaving] = useState(false);
  const set = (patch) => setDraft((x) => ({ ...x, ...(typeof patch === 'function' ? patch(x) : patch) }));
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(d)); } catch { /* ignore */ } }, [d]);
  useEffect(() => { window.scrollTo(0, 0); }, [d.step]);

  // Players added after the draft started show up too.
  useEffect(() => {
    const missing = state.players.filter((p) => !p.retired && !d.participants[p.id]);
    if (missing.length) set((x) => ({ participants: { ...x.participants, ...Object.fromEntries(missing.map((p) => [p.id, { in: true, role: p.status }])) } }));
  }, [state.players.length]);

  const inIds = Object.keys(d.participants).filter((id) => d.participants[id].in && state.players.some((p) => p.id === id));
  const player = (id) => state.players.find((p) => p.id === id);
  const empire = d.winnerId ? computeEmpire(state, d) : null;

  function go(step) {
    if (step === 2 && !d.legacies) set({ legacies: buildLegacyEntries(state, d) });
    if (step === 2 && d.legacies) {
      // Keep legacy entries in sync with the chosen players.
      const fresh = buildLegacyEntries(state, d);
      const merged = {};
      for (const pid of Object.keys(fresh)) merged[pid] = d.legacies[pid] || fresh[pid];
      set({ legacies: merged });
    }
    if (step === 4 && !d.foundations) {
      const f = { ...state.foundations };
      for (const pid of inIds) for (const l of finalLegacies(state, d, pid, empire)) if (l.state === 'active' && l.alters) f[l.alters] = true;
      set({ foundations: f });
    }
    if (step === 3 && d.reliquary == null) {
      const winnerRelics = (d.relics[d.winnerId] || []).filter((r) => !/grand scepter/i.test(r)).length;
      set({ reliquary: Math.min(5, (empire?.broke ? 0 : state.reliquary) + winnerRelics) });
    }
    set({ step });
  }

  function skipToEnd() {
    set({ legacies: d.legacies || buildLegacyEntries(state, d), step: STEPS.length - 1 });
  }

  const problems = validate(state, d, inIds, empire);
  const canNext = !problems[d.step];

  function cancel() {
    if (confirm('Throw away this game record?')) {
      localStorage.removeItem(key);
      navigate(hubPath());
    }
  }

  async function save() {
    setSaving(true);
    try {
      const lineage = computeLineage(state, d, empire, inIds);
      const nextOath = d.victory === 'vision' && d.vision ? VISION[d.vision].oath : d.nextOathGoal;
      const afterPlayers = {};
      for (const pid of inIds) afterPlayers[pid] = { legacies: finalLegacies(state, d, pid, empire) };
      const foundations = { ...(d.foundations || state.foundations) };
      for (const pid of inIds) for (const l of afterPlayers[pid].legacies) if (l.state === 'active' && l.alters) foundations[l.alters] = true;
      const relicsRevealed = Object.fromEntries(inIds.map((pid) => [pid, d.relics[pid] || []]));
      await dispatch('game.record', {
        game: {
          date: d.date,
          oathGoal: d.oathGoal,
          participants: inIds.map((pid) => ({ playerId: pid, color: player(pid).color, role: d.participants[pid].role })),
          winnerId: d.winnerId,
          victory: d.victory,
          vision: d.vision,
          banners: d.banners,
          relicsRevealed,
          lineage: lineage.points,
          scoring: { legacyPoints: lineage.legacyPoints, gifts: d.gifts },
          legacyLog: legacyLog(state, d, empire),
          edifice: d.edifice,
          nextOathGoal: nextOath,
          constellation: d.constellation,
          story: d.story,
        },
        after: {
          players: afterPlayers,
          empire: { chancellorId: empire.chancellorId, citizenIds: empire.citizenIds },
          oathGoal: nextOath || null,
          foundations,
          reliquary: d.reliquary ?? Math.min(5, (empire.broke ? 0 : state.reliquary) + (d.relics[d.winnerId] || []).filter((r) => !/grand scepter/i.test(r)).length),
          world: d.world,
        },
      }, { toastText: `Game recorded: ${player(d.winnerId).name} +${lineage.points[d.winnerId]} lineage points` });
      localStorage.removeItem(key);
      navigate(hubPath());
    } catch {
      /* toast already shown */
    } finally {
      setSaving(false);
    }
  }

  const step = STEPS[d.step];
  const props = { state, d, set, inIds, player, empire };
  return html`
    <header class="topbar"><div class="topbar-inner">
      <button class="iconbtn" onClick=${cancel} aria-label="Cancel"><${Icon} name="x" /></button>
      <div class="grow"><div class="title">Record a game</div><div class="sub">${state.name}</div></div>
      <button class="btn ghost sm" onClick=${() => { if (confirm('Start this record over?')) setDraft(initDraft(state)); }}>Start over</button>
    </div></header>
    <main class="page no-nav" style=${{ paddingBottom: '110px' }}>
      <div class="wizard-steps">${STEPS.map((s, i) => html`<i class=${i < d.step ? 'done' : i === d.step ? 'cur' : ''}></i>`)}</div>
      <div class="kicker" style=${{ marginTop: '10px' }}>${step.kicker}</div>
      <h1>${step.title}</h1>
      ${d.baseVersion !== store.hub.version && d.step > 0 && html`<p class="tiny faint">Someone else changed the hub while you were filling this in. That's fine: saving adds this game on top.</p>`}
      ${d.step === 0 && html`<${StepPlayers} ...${props} />`}
      ${d.step === 1 && html`<${StepOutcome} ...${props} />`}
      ${d.step === 2 && d.legacies && html`<${StepSun} ...${props} />`}
      ${d.step === 3 && html`<${StepThrone} ...${props} />`}
      ${d.step === 4 && html`<${StepWorld} ...${props} />`}
      ${d.step === 5 && html`<${StepStars} ...${props} />`}
      ${problems[d.step] && html`<p class="warn" style=${{ marginTop: '12px' }}>${problems[d.step]}</p>`}
    </main>
    <div class="wizard-foot"><div class="wizard-foot-inner">
      ${d.step > 0 && html`<button class="btn back" onClick=${() => go(d.step - 1)} aria-label="Back"><${Icon} name="back" /></button>`}
      ${d.step < STEPS.length - 1
        ? html`<button class="btn primary big" disabled=${!canNext} onClick=${() => go(d.step + 1)}>Next<${Icon} name="next" /></button>`
        : html`<button class="btn gold big" disabled=${saving || Object.values(problems).some(Boolean)} onClick=${save}><${Icon} name="check" />Save to the chronicle</button>`}
      ${d.step >= 1 && d.step < STEPS.length - 1 && !problems[0] && !problems[1] && html`<button class="btn back" title="Keep everything else as it is and go to the summary" onClick=${skipToEnd}>Skip</button>`}
    </div></div>
  `;
}

function validate(state, d, inIds, empire) {
  const p = {};
  if (inIds.length < 1) p[0] = 'Pick at least one player.';
  else if (inIds.filter((id) => d.participants[id].role === 'chancellor').length > 1) p[0] = 'Only one player can be the Chancellor.';
  if (!d.winnerId || !inIds.includes(d.winnerId)) p[1] = 'Pick the winner.';
  else if (!d.victory) p[1] = 'How did they win?';
  else if (d.victory === 'vision' && !d.vision) p[1] = 'Which Vision?';
  if (empire) {
    const pts = computeLineage(state, d, empire, inIds);
    if (pts.points[d.winnerId] < 0) p[3] = 'The winner is giving away more points than they score.';
  }
  return p;
}

function computeLineage(state, d, empire, inIds) {
  const winnerLegacies = finalLegacies(state, d, d.winnerId, empire).filter((l) => l.state === 'active');
  const legacyPoints = winnerLegacies.reduce((sum, l) => sum + (d.legacyPoints[l.id] || 0), 0);
  const gifts = Object.entries(d.gifts).filter(([pid]) => inIds.includes(pid) && pid !== d.winnerId);
  const given = gifts.reduce((s, [, n]) => s + n, 0);
  const points = Object.fromEntries(inIds.map((pid) => [pid, 0]));
  for (const [pid, n] of gifts) points[pid] = n;
  points[d.winnerId] = WIN_POINTS + legacyPoints - 2 * given;
  return { points, legacyPoints, winnerLegacies, given };
}

// ---------- step 1 ----------
function StepPlayers({ state, d, set }) {
  const [newName, setNewName] = useState('');
  const players = state.players.filter((p) => !p.retired);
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

// ---------- step 2 ----------
function StepOutcome({ state, d, set, inIds, player }) {
  const winnerRole = d.winnerId ? d.participants[d.winnerId]?.role : null;
  const victories = VICTORIES.filter((v) => !winnerRole || v.roles.includes(winnerRole));
  const BannerPick = ({ label, field }) => html`<div style=${{ marginTop: '12px' }}>
    <div class="kicker" style=${{ marginBottom: '4px' }}>${label}</div>
    <div class="chips">
      <${Chip} on=${!d.banners[field]} onClick=${() => set({ banners: { ...d.banners, [field]: null } })}>Nobody<//>
      ${inIds.map((id) => html`<${Chip} on=${d.banners[field] === id} onClick=${() => set({ banners: { ...d.banners, [field]: id } })}><${Dot} color=${player(id).color} />${player(id).name}<//>`)}
    </div></div>`;
  return html`
    <div class="card">
      <h2>Winner</h2>
      <div class="chips">${inIds.map((id) => html`<${Chip} on=${d.winnerId === id} onClick=${() => set({ winnerId: id, victory: d.winnerId === id ? d.victory : null })}>
        <${Dot} color=${player(id).color} />${player(id).name} <span class="tiny" style=${{ opacity: 0.7 }}>${ROLE[d.participants[id].role].label}</span><//>`)}</div>
      ${d.winnerId && html`<h3 style=${{ marginTop: '14px' }}>Victory</h3>
        <div class="chips">${victories.map((v) => html`<${Chip} on=${d.victory === v.key} title=${v.hint} onClick=${() => set({ victory: v.key })}>${v.label}<//>`)}</div>
        ${d.victory && VICTORIES.find((v) => v.key === d.victory)?.hint && html`<p class="tiny muted" style=${{ marginTop: '6px' }}>${VICTORIES.find((v) => v.key === d.victory).hint}.</p>`}`}
      ${d.victory === 'vision' && html`<h3 style=${{ marginTop: '12px' }}>Which Vision?</h3>
        <div class="chips">${VISIONS.map((v) => html`<${Chip} on=${d.vision === v.key} onClick=${() => set({ vision: v.key })}>${v.label} <span class="tiny" style=${{ opacity: 0.7 }}>${v.goal}</span><//>`)}</div>`}
    </div>
    <div class="card">
      <h2>At the end of the game</h2>
      <div class="kicker" style=${{ marginBottom: '4px' }}>Oathkeeper goal in this game</div>
      <div class="chips">${OATH_GOALS.map((o) => html`<${Chip} on=${d.oathGoal === o.key} onClick=${() => set({ oathGoal: o.key })}>${o.label}<//>`)}</div>
      <${BannerPick} label="Who held the People's Favor? (takes the World task)" field="peoplesFavor" />
      <${BannerPick} label="Who held the Darkest Secret? (takes the Beacon task)" field="darkestSecret" />
    </div>
  `;
}

// ---------- step 3: The Sun ----------
function StepSun({ state, d, set, inIds, player }) {
  const [adding, setAdding] = useState(null);
  const names = useMemo(() => knownNames(state), [state]);
  const update = (pid, key, patch) => set((x) => ({ legacies: { ...x.legacies, [pid]: x.legacies[pid].map((e) => (e.key === key ? { ...e, ...patch } : e)) } }));
  const updateLegacy = (pid, key, patch) => set((x) => ({ legacies: { ...x.legacies, [pid]: x.legacies[pid].map((e) => (e.key === key ? { ...e, legacy: { ...e.legacy, ...patch } } : e)) } }));
  const addNew = (pid, legacy) => set((x) => ({ legacies: { ...x.legacies, [pid]: [...x.legacies[pid], { key: uid(), legacy: { ...legacy, id: uid(), state: 'active' }, was: 'new', outcome: 'activate' }] } }));
  const removeNew = (pid, key) => set((x) => ({ legacies: { ...x.legacies, [pid]: x.legacies[pid].filter((e) => e.key !== key) } }));
  const setRelics = (pid, list) => set((x) => ({ relics: { ...x.relics, [pid]: list } }));

  return html`
    <datalist id="dl-legacies">${legacyNames(state).map((n) => html`<option value=${n} />`)}</datalist>
    <datalist id="dl-relics">${names.relics.map((n) => html`<option value=${n} />`)}</datalist>
    <p class="small muted">Reveal relics, then flip dormant legacies whose goals you met to active. Exiles flip active legacies whose goals they no longer meet to dormant.</p>
    ${state.foundations.III && html`<div class="hint">Public Ambitions is in play: add any public legacies a player activated with "Activated a legacy".</div>`}
    ${inIds.map((pid) => {
      const p = player(pid);
      const role = d.participants[pid].role;
      const entries = d.legacies[pid] || [];
      const activeCount = entries.filter((e) => e.outcome === 'keep' || e.outcome === 'activate').length;
      return html`<div class="card" key=${pid}>
        <div class="row between"><div class="row"><${Dot} lg color=${p.color} /><span class="serif" style=${{ fontWeight: 600, fontSize: '1.1rem' }}>${p.name}</span></div>
          <span class="small muted">${ROLE[role].label} · ${activeCount}/${MAX_ACTIVE_LEGACIES} active</span></div>
        ${entries.map((e) => html`<div class="legacy-row" key=${e.key}>
          <${SuitDot} suit=${e.legacy.suit} />
          <span class="nm">${e.fromSetup ? html`<span class="muted">Legacy drawn at setup</span>` : (e.legacy.name || html`<span class="faint">Facedown legacy</span>`)}
            ${e.was === 'new' && html` <span class="badge gold">new</span>`}</span>
          ${e.was === 'active' && html`<${Seg} options=${[{ key: 'keep', label: 'Keep' }, ...(role === 'exile' ? [{ key: 'dormant', label: 'Dormant' }] : []), { key: 'discard', label: 'Discard' }]}
            value=${e.outcome} onChange=${(outcome) => update(pid, e.key, { outcome })} />`}
          ${e.was === 'dormant' && html`<${Seg} options=${[{ key: 'activate', label: 'Activated' }, { key: 'discard', label: 'Not met' }]}
            value=${e.outcome} onChange=${(outcome) => update(pid, e.key, { outcome })} />`}
          ${e.was === 'new' && html`<button class="iconbtn" aria-label="Remove" onClick=${() => removeNew(pid, e.key)}><${Icon} name="trash" size=${18} /></button>`}
          ${e.was === 'dormant' && e.outcome === 'activate' && html`<div style=${{ width: '100%' }} class="stack">
            <input class="input" list="dl-legacies" placeholder="Legacy name (now faceup)" value=${e.legacy.name} onInput=${(ev) => updateLegacy(pid, e.key, { name: ev.target.value })} />
            <div class="chips">${Object.values(SUIT).map((s) => html`<${Chip} on=${e.legacy.suit === s.key} onClick=${() => updateLegacy(pid, e.key, { suit: e.legacy.suit === s.key ? null : s.key })}><${SuitDot} suit=${s.key} />${s.label}<//>`)}</div>
            <select class="input" value=${e.legacy.alters || ''} onChange=${(ev) => updateLegacy(pid, e.key, { alters: ev.target.value || null })}>
              <option value="">Doesn't alter a foundation</option>
              ${FOUNDATIONS.map((f) => html`<option value=${f.key}>Alters ${f.key}: ${f.normal} → ${f.altered}</option>`)}
            </select>
          </div>`}
        </div>`)}
        ${activeCount > MAX_ACTIVE_LEGACIES && html`<p class="warn">More than ${MAX_ACTIVE_LEGACIES} active: discard down to ${MAX_ACTIVE_LEGACIES}.</p>`}
        ${adding === pid
          ? html`<${LegacyForm} hideState onCancel=${() => setAdding(null)} onSave=${(l) => { addNew(pid, l); setAdding(null); }} />`
          : html`<button class="btn sm" style=${{ marginTop: '6px' }} onClick=${() => setAdding(pid)}><${Icon} name="plus" size=${16} />Activated a legacy</button>`}
        <${RelicInput} list=${d.relics[pid] || []} onChange=${(list) => setRelics(pid, list)} />
      </div>`;
    })}
  `;
}

function RelicInput({ list, onChange }) {
  const [v, setV] = useState('');
  const add = () => { if (v.trim()) { onChange([...list, v.trim()]); setV(''); } };
  return html`<div style=${{ marginTop: '10px' }}>
    <div class="kicker" style=${{ marginBottom: '4px' }}>Relics held at the end (revealed)</div>
    <div class="relics">${list.map((r, i) => html`<span class="relic"><${Icon} name="gem" size=${12} />${r}
      <button class="iconbtn" style=${{ width: '22px', height: '22px' }} aria-label="Remove" onClick=${() => onChange(list.filter((_, j) => j !== i))}><${Icon} name="x" size=${12} /></button></span>`)}</div>
    <div class="row" style=${{ marginTop: '4px' }}>
      <input class="input grow" list="dl-relics" placeholder="Relic name" value=${v} onInput=${(e) => setV(e.target.value)} onKeyDown=${(e) => e.key === 'Enter' && (e.preventDefault(), add())} />
      <button class="btn sm" onClick=${add} disabled=${!v.trim()}><${Icon} name="plus" size=${16} /></button>
    </div>
  </div>`;
}

// ---------- step 4: The Throne ----------
function StepThrone({ state, d, set, inIds, player, empire }) {
  const winner = player(d.winnerId);
  const lin = computeLineage(state, d, empire, inIds);
  const alreadyImperial = new Set([d.winnerId, ...computeEmpire(state, { ...d, citizens: [] }).citizenIds]);
  const exiles = state.players.filter((p) => !p.retired && !alreadyImperial.has(p.id));
  const toggleCitizen = (id) => set((x) => ({ citizens: x.citizens.includes(id) ? x.citizens.filter((c) => c !== id) : [...x.citizens, id] }));
  const visionOath = d.victory === 'vision' && d.vision ? VISION[d.vision].oath : null;
  const remaining = lin.points[d.winnerId];
  const formerChancellor = state.players.find((p) => (d.participants[p.id]?.in ? d.participants[p.id].role : p.status) === 'chancellor');

  return html`
    <div class="card">
      <h2>Crown the Chancellor</h2>
      <div class="row" style=${{ gap: '.6rem' }}><span style=${{ color: 'var(--imperial)' }}><${Icon} name="crown" size=${28} /></span>
        <div><div class="serif" style=${{ fontSize: '1.2rem', fontWeight: 600 }}>${winner.name}</div>
          <div class="small muted">${empire.broke ? 'An Exile won: the Empire breaks. The former Chancellor and all Citizens become Exiles.'
            : empire.newDynasty ? `A Citizen won: a new dynasty begins.${formerChancellor ? ` ${formerChancellor.name} becomes a Citizen.` : ''}`
            : 'The Chancellor holds on to power.'}</div></div></div>
      ${empire.broke && (d.legacies?.[d.winnerId] || []).some((e) => e.outcome === 'dormant')
        && html`<p class="tiny muted">${winner.name}'s newly dormant legacies flip back to active.</p>`}
      <h3 style=${{ marginTop: '14px' }}>Offer Citizenship</h3>
      ${exiles.length === 0 ? html`<p class="small muted">No Exiles to offer Citizenship to.</p>`
        : html`<p class="small muted" style=${{ marginBottom: '6px' }}>Tap the Exiles who accepted.</p><div class="chips">${exiles.map((p) => html`<${Chip} on=${d.citizens.includes(p.id)} onClick=${() => toggleCitizen(p.id)}><${Dot} color=${p.color} />${p.name}<//>`)}</div>`}
      ${empire.citizenIds.length > 0 && html`<p class="small" style=${{ marginTop: '8px' }}>Citizens next game: ${empire.citizenIds.map((id) => player(id)?.name).join(', ')}</p>`}
    </div>

    <div class="card">
      <h2>Score lineage points</h2>
      <div class="row between">
        <div><div class="small muted">${winner.name} scores</div><div class="score-total">${remaining}</div></div>
        <div class="small muted" style=${{ textAlign: 'right' }}>${WIN_POINTS} for winning<br />+ ${lin.legacyPoints} from legacies${lin.given ? html`<br />− ${lin.given * 2} given away` : ''}</div>
      </div>
      ${lin.winnerLegacies.length > 0 ? html`<p class="small muted" style=${{ margin: '10px 0 4px' }}>Each legacy scores 1 point per matching card at sites ${winner.name} rules (not advisers).</p>
        ${lin.winnerLegacies.map((l) => html`<div class="legacy-row" key=${l.id}><${SuitDot} suit=${l.suit} /><span class="nm">${l.name || 'Legacy'} ${l.suit ? html`<span class="tiny faint">${SUIT[l.suit].label}</span>` : ''}</span>
          <${Stepper} value=${d.legacyPoints[l.id] || 0} onChange=${(v) => set((x) => ({ legacyPoints: { ...x.legacyPoints, [l.id]: v } }))} max=${20} /></div>`)}`
        : html`<p class="small muted" style=${{ marginTop: '8px' }}>${winner.name} has no active legacies, so no bonus points.</p>`}
      ${inIds.length > 1 && html`<h3 style=${{ marginTop: '14px' }}>Give points away <span class="tiny faint">(2 of yours = 1 of theirs)</span></h3>
        ${inIds.filter((id) => id !== d.winnerId).map((id) => html`<div class="legacy-row" key=${id}><${Dot} color=${player(id).color} /><span class="nm">${player(id).name}</span>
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
      <h2>Edifice & relics</h2>
      <${Field} label="Edifice built (optional)"><input class="input" value=${d.edifice} placeholder="Which edifice was built, and where" onInput=${(e) => set({ edifice: e.target.value })} /><//>
      <div class="row between">
        <div><div style=${{ fontWeight: 600 }}>Reliquary</div><div class="small muted">${empire.broke ? 'Emptied when the Empire broke, then' : 'Plus'} the winner's relics (max 5)</div></div>
        <${Stepper} value=${d.reliquary ?? state.reliquary} min=${0} max=${5} onChange=${(v) => set({ reliquary: v })} />
      </div>
    </div>
  `;
}

// ---------- step 5: Beacon & world ----------
function StepWorld({ state, d, set, inIds, empire }) {
  const locked = new Map();
  for (const pid of inIds) for (const l of finalLegacies(state, d, pid, empire)) if (l.state === 'active' && l.alters) locked.set(l.alters, l.name || 'a legacy');
  for (const p of state.players) if (!inIds.includes(p.id)) for (const l of p.legacies) if (l.state === 'active' && l.alters) locked.set(l.alters, l.name || 'a legacy');
  const f = d.foundations || state.foundations;
  const names = useMemo(() => knownNames(state), [state]);

  function archiveRivals() {
    // The Stars: rival sites go to the Atlas (Cradlemost on top) keeping relics & intact edifices; Imperial sites shift Cradleward.
    const w = clone(d.world);
    const order = ['cradle', 'provinces', 'hinterland'];
    const rivals = [];
    const keep = [];
    for (const r of order) for (const s of w.sites[r]) { if (!s) continue; (s.imperial ? keep : rivals).push(s); }
    w.atlas = [...rivals.map((s) => ({ ...s, imperial: false, cards: s.cards.filter((c) => c.kind === 'edifice' && !c.ruined) })), ...w.atlas];
    for (const r of order) for (let i = 0; i < w.sites[r].length; i++) w.sites[r][i] = keep.shift() || null;
    set({ world: w });
    toast(`${rivals.length} rival site${rivals.length === 1 ? '' : 's'} moved to the Atlas`);
  }

  return html`
    <div class="card">
      <h2>Shape Foundation</h2>
      <p class="small muted">Legacies that alter foundations flip them automatically. The Beacon may flip one altered foundation back to normal, unless an active legacy is altering it.</p>
      <div class="foundations">${FOUNDATIONS.map((x) => {
        const alt = !!f[x.key];
        const lock = locked.get(x.key);
        return html`<button class=${`foundation ${alt ? 'altered' : ''}`} disabled=${!!lock && alt}
          onClick=${() => set({ foundations: { ...f, [x.key]: !alt } })}>
          <span class="num">${x.key}${alt ? ' · altered' : ''}${lock ? ' · legacy' : ''}</span><span class="nm">${alt ? x.altered : x.normal}</span>
        </button>`;
      })}</div>
    </div>

    <div class="card">
      <h2>The world for the next game</h2>
      <p class="small muted">Mark the sites ${empire ? 'the new Empire' : 'the winner'} rules as Imperial, then archive the rest. Tap any site to fix its denizens and relics. If nothing changed, just tap Next.</p>
      <button class="btn sm" onClick=${archiveRivals}><${Icon} name="map" size=${16} />Archive all non-Imperial sites</button>
      <${WorldEditor} world=${d.world} names=${names} onChange=${(world) => set({ world })} />
    </div>
  `;
}

// ---------- step 6: The Stars ----------
function StepStars({ state, d, set, inIds, player, empire }) {
  const lin = computeLineage(state, d, empire, inIds);
  const nextOath = d.victory === 'vision' && d.vision ? VISION[d.vision].oath : d.nextOathGoal;
  const log = legacyLog(state, d, empire);
  const changedF = FOUNDATIONS.filter((x) => !!(d.foundations || state.foundations)[x.key] !== !!state.foundations[x.key]);
  return html`
    <div class="card stack">
      <${Field} label="Constellation the winner drew"><input class="input" value=${d.constellation} placeholder="e.g. The Broken Crown" onInput=${(e) => set({ constellation: e.target.value })} /><//>
      <${Field} label="The story of this game (optional)"><textarea class="input" rows="5" value=${d.story} placeholder="Who betrayed whom, the last-round dash for the Scepter..."
        onInput=${(e) => set({ story: e.target.value })}></textarea><//>
    </div>
    <div class="card">
      <h2>Summary</h2>
      <dl class="kv">
        <dt>Winner</dt><dd><b>${player(d.winnerId).name}</b>, ${VICTORIES.find((v) => v.key === d.victory)?.label}${d.vision ? ` (${VISION[d.vision].label})` : ''}</dd>
        <dt>Points</dt><dd>${inIds.filter((id) => lin.points[id]).map((id) => `${player(id).name} +${lin.points[id]}`).join(', ') || 'none'}</dd>
        <dt>Chancellor</dt><dd>${player(empire.chancellorId).name}</dd>
        <dt>Citizens</dt><dd>${empire.citizenIds.map((id) => player(id)?.name).join(', ') || 'none'}</dd>
        <dt>Next Oath</dt><dd>${nextOath ? OATH[nextOath].oath : html`<span class="faint">not chosen yet</span>`}</dd>
        ${changedF.length > 0 && html`<dt>Foundations</dt><dd>${changedF.map((x) => (d.foundations[x.key] ? `${x.key} → ${x.altered}` : `${x.key} → ${x.normal}`)).join(', ')}</dd>`}
      </dl>
      ${log.length > 0 && html`<ul class="list" style=${{ marginTop: '8px' }}>${log.map((t) => html`<li class="small"><${Icon} name="star" size=${14} />${t}</li>`)}</ul>`}
    </div>
  `;
}

