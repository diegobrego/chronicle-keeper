import { useState, useMemo } from '../vendor/hooks.mjs';
import { html, Icon, Seg, Sheet, Field, SuitDot, SuitPicker } from '../ui.js';
import { dispatch } from '../store.js';
import { REGIONS, SUIT } from '../constants.js';

const uid = () => Math.random().toString(36).slice(2, 10);
const clone = (x) => JSON.parse(JSON.stringify(x));

export function WorldTab({ state }) {
  return html`
    <div class="row between" style=${{ marginTop: '14px' }}>
      <div><div class="kicker">The state of the world</div><h1>The map</h1></div>
    </div>
    <p class="small muted" style=${{ marginBottom: 0 }}>What the land looks like going into the next game. Tap a site to change it.</p>
    <${WorldEditor} world=${state.world} names=${knownNames(state)} onChange=${(world) => dispatch('world.set', { world })} />
  `;
}

/** Names seen anywhere in this hub, for autocomplete. */
export function knownNames(state) {
  const sites = new Set();
  const cards = new Set();
  const relics = new Set();
  const visit = (w) => {
    if (!w) return;
    for (const r of REGIONS) for (const s of w.sites?.[r.key] || []) addSite(s);
    for (const s of w.atlas || []) addSite(s);
  };
  const addSite = (s) => {
    if (!s) return;
    if (s.name) sites.add(s.name);
    for (const c of s.cards || []) if (c.name) cards.add(c.name);
    for (const r of s.relics || []) if (r.name) relics.add(r.name);
  };
  visit(state.world);
  for (const g of state.games) {
    visit(g.worldAfter);
    for (const list of Object.values(g.relicsRevealed || {})) for (const r of list) relics.add(r);
  }
  const sort = (set) => [...set].sort((a, b) => a.localeCompare(b));
  return { sites: sort(sites), cards: sort(cards), relics: sort(relics) };
}

function DataList({ id, items }) {
  return html`<datalist id=${id}>${items.map((x) => html`<option value=${x} />`)}</datalist>`;
}

/** The whole map. Used by the World tab and by the end-of-game wizard (on a draft). */
export function WorldEditor({ world, onChange, names, readOnly = false }) {
  const [editing, setEditing] = useState(null); // { where: 'map'|'atlas', region, index } | { where: 'atlas', index }
  const slotsFlat = useMemo(() => REGIONS.flatMap((r) => world.sites[r.key].map((_, i) => ({ region: r.key, index: i, label: `${r.label} ${i + 1}` }))), [world]);

  function saveSite(target, site) {
    const w = clone(world);
    if (target.where === 'map') w.sites[target.region][target.index] = site;
    else if (target.index == null) w.atlas.unshift(site);
    else w.atlas[target.index] = site;
    onChange(w);
    setEditing(null);
  }
  function removeSite(target) {
    const w = clone(world);
    if (target.where === 'map') w.sites[target.region][target.index] = null;
    else w.atlas.splice(target.index, 1);
    onChange(w);
    setEditing(null);
  }
  function archive(target, site) {
    // Map -> top of the Recent Sites stack in the Atlas box. Pieces go; relics and intact edifices stay with it.
    const w = clone(world);
    w.sites[target.region][target.index] = null;
    const kept = { ...site, imperial: false, cards: site.cards.filter((c) => c.kind === 'edifice' && !c.ruined) };
    w.atlas.unshift(kept);
    onChange(w);
    setEditing(null);
  }
  function moveTo(target, site, dest) {
    const w = clone(world);
    const [region, idx] = dest.split(':');
    const i = Number(idx);
    if (target.where === 'map') {
      const other = w.sites[region][i];
      w.sites[region][i] = site;
      w.sites[target.region][target.index] = other;
    } else {
      const other = w.sites[region][i];
      w.sites[region][i] = site;
      w.atlas.splice(target.index, 1);
      if (other) w.atlas.unshift(other);
    }
    onChange(w);
    setEditing(null);
  }
  function placeFromAtlas(target, atlasIndex) {
    const w = clone(world);
    const [s] = w.atlas.splice(atlasIndex, 1);
    w.sites[target.region][target.index] = { ...s, imperial: false };
    onChange(w);
    setEditing(null);
  }
  function consolidate() {
    // Shift sites Cradleward so the only empty slots are Hinterward.
    const w = clone(world);
    const sites = REGIONS.flatMap((r) => w.sites[r.key]).filter(Boolean);
    for (const r of REGIONS) for (let i = 0; i < r.slots; i++) w.sites[r.key][i] = sites.shift() || null;
    onChange(w);
  }

  const editingSite = editing && (editing.where === 'map'
    ? world.sites[editing.region][editing.index]
    : editing.index == null ? null : world.atlas[editing.index]);

  const hasGaps = (() => {
    const flat = REGIONS.flatMap((r) => world.sites[r.key]);
    const lastFilled = flat.map(Boolean).lastIndexOf(true);
    return flat.slice(0, lastFilled).some((x) => !x);
  })();

  return html`<div>
    ${names && html`<${DataList} id="dl-sites" items=${names.sites} /><${DataList} id="dl-cards" items=${names.cards} /><${DataList} id="dl-relics" items=${names.relics} />`}
    ${REGIONS.map((r) => html`<section class="region" key=${r.key}>
      <div class="region-head"><h3>${r.label}</h3><span class="tiny faint">${r.slots} sites</span></div>
      <div class=${`slots n${r.slots}`}>
        ${world.sites[r.key].map((site, i) => html`<${SiteCard} key=${i} site=${site} slot=${`${r.label} ${i + 1}`} readOnly=${readOnly}
          onClick=${() => setEditing({ where: 'map', region: r.key, index: i })} />`)}
      </div>
    </section>`)}
    ${!readOnly && hasGaps && html`<div class="hint row between"><span>There are empty slots before filled ones. In the Chronicle Phase, sites shift Cradleward.</span>
      <button class="btn sm" onClick=${consolidate}>Shift sites</button></div>`}

    <section class="region">
      <div class="region-head"><h3>Atlas box: recent sites</h3><span class="tiny faint">top of the stack first</span></div>
      ${world.atlas.length === 0 && html`<p class="small muted">Sites that weren't ruled by the winner are stored here with their relics and intact edifices.</p>`}
      <div class="slots">
        ${world.atlas.map((site, i) => html`<${SiteCard} key=${site.id} site=${site} slot=${`Atlas ${i + 1}`} readOnly=${readOnly}
          onClick=${() => setEditing({ where: 'atlas', index: i })} />`)}
      </div>
      ${!readOnly && html`<button class="btn sm" style=${{ marginTop: '8px' }} onClick=${() => setEditing({ where: 'atlas', index: null })}><${Icon} name="plus" size=${16} />Add a stored site</button>`}
    </section>

    ${!readOnly
      ? html`<section class="region"><${Field} label="World notes (anything else worth remembering)">
          <textarea class="input" value=${world.notes} placeholder="e.g. The Hinterland was overrun by bandits..."
            onChange=${(e) => onChange({ ...clone(world), notes: e.target.value })}></textarea><//></section>`
      : world.notes && html`<p class="small" style=${{ marginTop: '12px', whiteSpace: 'pre-wrap' }}>${world.notes}</p>`}

    ${editing && html`<${SiteSheet} site=${editingSite} target=${editing} slots=${slotsFlat} world=${world}
      onClose=${() => setEditing(null)}
      onSave=${(s) => saveSite(editing, s)}
      onRemove=${() => removeSite(editing)}
      onArchive=${(s) => archive(editing, s)}
      onMove=${(s, dest) => moveTo(editing, s, dest)}
      onPlaceFromAtlas=${(i) => placeFromAtlas(editing, i)} />`}
  </div>`;
}

function SiteCard({ site, slot, onClick, readOnly }) {
  if (!site) {
    return readOnly
      ? html`<div class="site empty"><div class="slotno">${slot}</div><div class="small">Empty</div></div>`
      : html`<button class="site empty" onClick=${onClick}><div class="slotno">${slot}</div><div class="small"><${Icon} name="plus" size=${16} /> Place a site</div></button>`;
  }
  const Tag = readOnly ? 'div' : 'button';
  return html`<${Tag} class=${`site ${site.imperial ? 'imperial' : ''}`} onClick=${readOnly ? undefined : onClick}>
    <div class="row between"><span class="slotno">${slot}</span>
      ${site.imperial && html`<span class="badge chancellor"><${Icon} name="crown" size=${11} />Imperial</span>`}</div>
    <div class="site-name">${site.name || html`<span class="faint">Unnamed site</span>`}</div>
    ${site.cards.length > 0 && html`<div class="cards">${site.cards.map((c) => html`<div class=${`dcard ${c.ruined ? 'ruined' : ''}`} style=${{ '--suit': SUIT[c.suit]?.color }}>
      <span>${c.name || html`<span class="faint">${SUIT[c.suit]?.label || 'Unknown'} denizen</span>`}</span>
      ${c.kind === 'edifice' && html`<span class="k"><${Icon} name="tower" size=${13} />${c.ruined ? 'ruined' : 'edifice'}</span>`}
    </div>`)}</div>`}
    ${site.relics.length > 0 && html`<div class="relics">${site.relics.map((r) => html`<span class="relic"><${Icon} name="gem" size=${12} />${r.name || 'Facedown relic'}</span>`)}</div>`}
    ${site.cards.length === 0 && site.relics.length === 0 && html`<div class="tiny faint" style=${{ marginTop: '4px' }}>No denizens</div>`}
  <//>`;
}

function SiteSheet({ site, target, slots, world, onClose, onSave, onRemove, onArchive, onMove, onPlaceFromAtlas }) {
  const isNew = !site;
  const [d, setD] = useState(() => clone(site || { id: uid(), name: '', imperial: false, cards: [], relics: [], notes: '' }));
  const [card, setCard] = useState({ name: '', suit: null, kind: 'denizen', ruined: false });
  const [relic, setRelic] = useState('');
  const [pickFromAtlas, setPickFromAtlas] = useState(isNew && target.where === 'map' && world.atlas.length > 0);
  const set = (patch) => setD({ ...d, ...patch });

  function addCard() {
    if (!card.name.trim() && !card.suit) return;
    set({ cards: [...d.cards, { ...card, id: uid(), name: card.name.trim() }] });
    setCard({ name: '', suit: card.suit, kind: 'denizen', ruined: false });
  }
  function addRelic() {
    set({ relics: [...d.relics, { id: uid(), name: relic.trim() }] });
    setRelic('');
  }
  const updateCard = (i, patch) => set({ cards: d.cards.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  // Save with whatever is still typed in the "add" boxes, so nothing gets lost.
  function save() {
    const out = clone(d);
    if (card.name.trim()) out.cards.push({ ...card, id: uid(), name: card.name.trim() });
    if (relic.trim()) out.relics.push({ id: uid(), name: relic.trim() });
    onSave(out);
  }

  const where = target.where === 'map' ? slots.find((s) => s.region === target.region && s.index === target.index)?.label : 'Atlas box';
  const title = isNew ? (target.where === 'map' ? `Place a site · ${where}` : 'Add a stored site') : (d.name || where);

  if (pickFromAtlas) {
    return html`<${Sheet} title=${title} onClose=${onClose}>
      <p class="small muted">Take a site from the Atlas box (with its stored cards), or place a new one.</p>
      <ul class="list">${world.atlas.map((s, i) => html`<li class="tap" onClick=${() => onPlaceFromAtlas(i)}>
        <div class="grow"><div class="serif" style=${{ fontWeight: 600 }}>${s.name || 'Unnamed site'}</div>
          <div class="meta">${s.cards.length} card${s.cards.length === 1 ? '' : 's'} · ${s.relics.length} relic${s.relics.length === 1 ? '' : 's'}</div></div>
        <${Icon} name="next" /></li>`)}</ul>
      <button class="btn block" style=${{ marginTop: '10px' }} onClick=${() => setPickFromAtlas(false)}><${Icon} name="plus" size=${18} />A different site</button>
    <//>`;
  }

  return html`<${Sheet} title=${title} onClose=${onClose}
    actions=${html`<button class="btn" onClick=${onClose}>Cancel</button><button class="btn primary" onClick=${save}>Save site</button>`}>
    <div class="stack">
      <${Field} label="Site name"><input class="input" list="dl-sites" value=${d.name} placeholder="e.g. a site card's name" onInput=${(e) => set({ name: e.target.value })} /><//>
      ${target.where === 'map' && html`<div class="row between">
        <div><div style=${{ fontWeight: 600 }}>Ruled by the Empire</div><div class="small muted">Imperial warband on it (comes back with the Empire next game)</div></div>
        <${Seg} options=${[{ key: true, label: 'Imperial' }, { key: false, label: 'No' }]} value=${d.imperial} onChange=${(v) => set({ imperial: v })} />
      </div>`}

      <div>
        <h3>Denizens & edifices</h3>
        ${d.cards.length === 0 && html`<p class="small muted">No cards at this site yet.</p>`}
        ${d.cards.map((c, i) => html`<div class="legacy-row" key=${c.id}>
          <${SuitDot} suit=${c.suit} />
          <input class="input grow" style=${{ minHeight: '38px' }} list="dl-cards" value=${c.name} onInput=${(e) => updateCard(i, { name: e.target.value })} aria-label="Card name" />
          ${c.kind === 'edifice'
            ? html`<${Seg} options=${[{ key: false, label: 'Intact' }, { key: true, label: 'Ruined' }]} value=${c.ruined} onChange=${(v) => updateCard(i, { ruined: v })} />`
            : null}
          <button class="iconbtn" aria-label="Remove card" onClick=${() => set({ cards: d.cards.filter((_, j) => j !== i) })}><${Icon} name="trash" size=${18} /></button>
        </div>`)}
        <div class="pcard" style=${{ background: 'var(--bg)' }}>
          <div class="stack">
            <input class="input" list="dl-cards" placeholder="Denizen name" value=${card.name}
              onInput=${(e) => setCard({ ...card, name: e.target.value })} onKeyDown=${(e) => e.key === 'Enter' && (e.preventDefault(), addCard())} />
            <${SuitPicker} value=${card.suit} onChange=${(suit) => setCard({ ...card, suit })} allowNone=${false} />
            <div class="row wrap">
              <${Seg} options=${[{ key: 'denizen', label: 'Denizen' }, { key: 'edifice', label: 'Edifice' }]} value=${card.kind} onChange=${(kind) => setCard({ ...card, kind })} />
              ${card.kind === 'edifice' && html`<${Seg} options=${[{ key: false, label: 'Intact' }, { key: true, label: 'Ruined' }]} value=${card.ruined} onChange=${(ruined) => setCard({ ...card, ruined })} />`}
              <button class="btn sm primary" style=${{ marginLeft: 'auto' }} onClick=${addCard} disabled=${!card.name.trim() && !card.suit}><${Icon} name="plus" size=${16} />Add card</button>
            </div>
          </div>
        </div>
      </div>

      <div>
        <h3>Relics</h3>
        <div class="relics">${d.relics.map((r, i) => html`<span class="relic" key=${r.id}><${Icon} name="gem" size=${12} />${r.name || 'Facedown relic'}
          <button class="iconbtn" style=${{ width: '22px', height: '22px' }} aria-label="Remove relic" onClick=${() => set({ relics: d.relics.filter((_, j) => j !== i) })}><${Icon} name="x" size=${12} /></button></span>`)}</div>
        <div class="row" style=${{ marginTop: '6px' }}>
          <input class="input grow" list="dl-relics" placeholder="Relic name (leave blank if facedown)" value=${relic} onInput=${(e) => setRelic(e.target.value)}
            onKeyDown=${(e) => e.key === 'Enter' && (e.preventDefault(), addRelic())} />
          <button class="btn sm" onClick=${addRelic}><${Icon} name="plus" size=${16} />Relic</button>
        </div>
      </div>

      ${!isNew && html`<div class="divider"></div>
        <div class="stack">
          <${Field} label="Move to another slot (swaps with what's there)">
            <select class="input" onChange=${(e) => e.target.value && onMove(d, e.target.value)}>
              <option value="">Choose a slot…</option>
              ${slots.filter((s) => !(target.where === 'map' && s.region === target.region && s.index === target.index))
                .map((s) => html`<option value=${`${s.region}:${s.index}`}>${s.label}${world.sites[s.region][s.index] ? ` (${world.sites[s.region][s.index].name || 'occupied'})` : ' (empty)'}</option>`)}
            </select>
          <//>
          <div class="row wrap">
            ${target.where === 'map' && html`<button class="btn sm" onClick=${() => onArchive(d)} title="Store it in the Atlas box">Archive to Atlas</button>`}
            <button class="btn sm danger" onClick=${() => confirm('Remove this site?') && onRemove()}><${Icon} name="trash" size=${16} />Remove</button>
          </div>
        </div>`}
    </div>
  <//>`;
}

