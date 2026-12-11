import { useState } from '../vendor/hooks.mjs';
import { html, Icon, Link } from '../ui.js';
import { createHub, lookupHub, navigate, recentHubs, normalizeCode, forgetHub, toast } from '../store.js';

export function Landing() {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const hubs = recentHubs();

  async function join(e) {
    e.preventDefault();
    const c = normalizeCode(code);
    if (c.length < 4) return setErr('Enter the code your friend shared.');
    setBusy(true); setErr('');
    try {
      const hub = await lookupHub(c);
      navigate(`/h/${hub.displayCode}`);
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  }

  async function create(e) {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      const hub = await createHub(name.trim() || 'Our Oath Chronicle');
      navigate(`/h/${hub.displayCode}`);
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  }

  async function importFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const hub = await createHub(null, data);
      toast('Backup imported into a new hub');
      navigate(`/h/${hub.displayCode}`);
    } catch (e2) { setErr(e2.message || 'Could not read that file'); }
  }

  return html`<div class="page no-nav">
    <div class="hero">
      <img class="mark" src="icons/icon.svg" alt="" />
      <h1>Chronicle Keeper</h1>
      <p class="muted">Keep your group's Oath: New Foundations chronicle in one shared place: eras and lineage points, legacies, the Empire, and the state of the world.</p>
    </div>

    ${hubs.length > 0 && html`<div class="card">
      <div class="card-head"><h2>Your hubs</h2></div>
      <ul class="list">
        ${hubs.map((h) => html`<li key=${h.code}>
          <${Link} href=${`/h/${h.displayCode}`} class="grow" style=${{ textDecoration: 'none' }}>
            <div class="serif" style=${{ fontWeight: 600 }}>${h.name}</div>
            <div class="meta">${h.displayCode}</div>
          <//>
          <button class="iconbtn" title="Forget on this device" aria-label="Forget on this device" onClick=${() => forgetHub(h.code)}><${Icon} name="x" size=${18} /></button>
        </li>`)}
      </ul>
    </div>`}

    <form class="card stack" onSubmit=${join}>
      <h2>Join a hub</h2>
      <input class="input code" placeholder="ABCD-2345" value=${code} autocomplete="off" autocapitalize="characters" spellcheck="false"
        onInput=${(e) => setCode(e.target.value)} aria-label="Hub code" />
      <button class="btn primary block" disabled=${busy}>Join</button>
    </form>

    <form class="card stack" onSubmit=${create}>
      <h2>Start a new hub</h2>
      <p class="small muted">One hub per group of friends. You'll get a code and a link to share with them.</p>
      <input class="input" placeholder="Hub name, e.g. Thursday Oath" value=${name} maxlength="80" onInput=${(e) => setName(e.target.value)} aria-label="Hub name" />
      <button class="btn gold block" disabled=${busy}><${Icon} name="plus" size=${18} />Create hub</button>
      <label class="btn ghost block sm" style=${{ cursor: 'pointer' }}>
        <${Icon} name="download" size=${16} />Restore from a backup file
        <input type="file" accept="application/json,.json" class="hidden" onChange=${importFile} />
      </label>
    </form>

    ${err && html`<p class="warn center" style=${{ marginTop: '12px' }}>${err}</p>`}

    <p class="footer-note">Unofficial fan-made tool. Not affiliated with Buried Giant Studios or Leder Games.</p>
  </div>`;
}
