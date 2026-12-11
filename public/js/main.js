import { render } from 'preact';
import { html } from './ui.js';
import { useStore, parseRoute, dismissToast } from './store.js';
import { Landing } from './views/landing.js';
import { Hub } from './views/hub.js';

function Toast() {
  const s = useStore();
  if (!s.toast) return null;
  const t = s.toast;
  return html`<div class=${`toast ${t.error ? 'error' : ''}`} role="status" key=${t.id}>
    <span class="grow">${t.text}</span>
    ${t.action && html`<button onClick=${() => { dismissToast(); t.action.fn(); }}>${t.action.label}</button>`}
  </div>`;
}

function App() {
  useStore();
  const route = parseRoute();
  return html`
    ${route.name === 'hub' ? html`<${Hub} route=${route} />` : html`<${Landing} />`}
    <${Toast} />
  `;
}

render(html`<${App} />`, document.getElementById('app'));
