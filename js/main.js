import { render } from './vendor/preact.mjs';
import { html } from './ui.js';
import { useStore, parseRoute, dismissToast, isDemo } from './store.js';
import { firebaseConfig } from './config.js';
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
    ${isDemo && html`<${DemoNote} />`}
    ${route.name === 'hub' ? html`<${Hub} route=${route} />` : html`<${Landing} />`}
    <${Toast} />
  `;
}

function DemoNote() {
  return html`<div class="demo-note">${firebaseConfig
    ? html`<b>Private demo copy.</b> Saved only in this browser. <a href=${location.pathname}>Back to the real chronicle</a>`
    : html`<b>Demo mode.</b> Saved only in this browser. To share with your group, connect Firebase (see the README).`}</div>`;
}

// Makes the site installable as an app and lets it open without a connection (see sw.js).
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch((err) => console.warn('Service worker not registered:', err));
}

render(html`<${App} />`, document.getElementById('app'));
