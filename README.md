# Chronicle Keeper

A tiny website for keeping a group's **Oath: New Foundations** chronicle in one shared place: eras and lineage points, everyone's legacies, the Empire, the next Oath and foundations, the state of the world, and every game played. After a game, the **Chronicle Phase is shared**: one person enters who played and who won, then everyone fills in their own part on their own phone.

Plain HTML/CSS/JS, no build step, hosted for free on GitHub Pages, with the shared data in Firebase Firestore (free plan, no server to run, no credit card). It works on phones and computers, in light and dark mode, and can be installed as an app.

> Unofficial fan-made tool. Not affiliated with Buried Giant Studios or Leder Games.

## Try it on your computer

```bash
node tools/serve.mjs
```

Open <http://localhost:8080>. You need [Node.js](https://nodejs.org) 20 or newer, and nothing else to install. Until you connect a database (below), the site runs in **demo mode**: everything is saved only in your own browser, and a purple banner says so. Even after you've connected one, adding **`?demo`** to the address (for example `http://localhost:8080/?demo`) gives you a private demo copy to try things out without touching the real chronicle.

## Put it online for the group

GitHub Pages can only serve files, so the shared chronicle needs somewhere to keep its data. Do step 1 once, then step 2.

### 1. Connect the shared database

**Option A: a new Firebase project** (cleanest)

1. Go to <https://console.firebase.google.com> and **Add project** (turn Google Analytics off).
2. **Build → Firestore Database → Create database.** Pick a nearby location (for example `europe-west3`, Frankfurt), start in **production mode**.
3. Open the **Rules** tab, paste in the contents of [`firestore.rules`](firestore.rules), and **Publish**.
4. Click the gear → **Project settings → General → Your apps → `</>` (Web)**. Register the app (skip Firebase Hosting). The console shows a code snippet: copy **only the `{ … }` object** after `const firebaseConfig =`. Leave out the `import` lines, `initializeApp` and `getAnalytics`, because the site does that itself and the imports would stop it from loading.
5. In [`js/config.js`](js/config.js), replace `export const firebaseConfig = null;` with your config (keep the word `export`):

   ```js
   export const firebaseConfig = {
     apiKey: "…",
     authDomain: "…",
     projectId: "…",
     storageBucket: "…",
     messagingSenderId: "…",
     appId: "…",
   };
   ```

   These values are not secrets: they identify your project and are meant to be public. The rules from step 3 are what protect the data.

**Option B: reuse the Firebase project you already have** (for example Board Game Night's)

Chronicle Keeper keeps everything under its own `hubs` collection, so it can live next to another site's data without touching it.

1. In [`js/config.js`](js/config.js), paste the same `firebaseConfig` that the other site uses.
2. Firebase console → **Firestore Database → Rules**. **Don't replace the existing rules.** Open [`firestore.rules`](firestore.rules), copy only the block between `// ===== Chronicle Keeper: begin =====` and `// ===== Chronicle Keeper: end =====`, and paste it inside the existing `match /databases/{database}/documents { … }`, next to the other `match` blocks. Then **Publish**.

   If the other site's README tells you to paste its whole rules file again later, add this block back in afterwards.

Reload the site and the demo banner is gone: you're talking to the real database.

### 2. Publish on GitHub Pages

1. Create a new repository on GitHub (for example `chronicle-keeper`) and push this folder to it.
2. In the repo: **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)` → Save.**
3. After a minute the site is live at `https://<your-username>.github.io/<repo-name>/`. Create a hub and drop its link in the group chat.

From then on, every push to `main` updates the site.

## How people use it

- **Hubs.** One person taps **Start a new hub** and shares it with the share button at the top, which shows the code, the link and a QR code for the table. Anyone with the code or link sees the same chronicle, and changes show up live on every phone. Your phone remembers the hubs you opened.
- **Who are you?** The first time, pick your name. The phone remembers it, and the change log and the Chronicle Phase use it.
- **Lineages.** Add every player once. Each player has a color, their **active legacies** (faceup, public; max 3), how many **dormant** ones they hold (facedown, so naming them is optional), stored starting advisers, wins and notes.
- **Overview.** The era's **lineage points** (first to 20 by default; change it in Settings), the **Empire** going into the next game (Chancellor, Citizens, Exiles), the **Oathkeeper goal**, the six **foundations** (tap to flip), and the **Reliquary**. When someone reaches the target, it offers to **start the next era**: points reset, and everything else carries on, as the rules say.
- **World.** The map's slots (Cradle 2, Provinces 3, Hinterland 3), each with its site, denizens by suit, intact or ruined edifices, relics (named or facedown), and whether the Empire rules it. Below the map is the Atlas box's stack of recent sites. Tap a site to change it.
- **Chronicle.** Every game by era, with roles, the winner and how they won, banners, revealed relics, points, legacy changes, the edifice built, the constellation, the story, and a snapshot of the world afterwards. Points can be fixed later.

### After a game: the shared Chronicle Phase

1. **One person** taps **Record a finished game** and fills in two screens:
   - *Who played*, with each player's role at the end.
   - *How it ended*: the winner, the victory, the Oath in force, and who held the People's Favor and the Darkest Secret.

   Then they tap **Start the Chronicle Phase**.
2. **Everyone** sees a "Chronicle Phase open" banner on their own phone, picks themselves, and does **their part**:
   - **Every player, legacies & relics (the Sun):** activate the legacy drawn at setup if its goal was met (give it its name and suit), and keep, make dormant or discard active ones. Only Exiles can make them dormant. Also list the relics held at the end and any starting advisers kept.
   - **The winner, the Throne:** offer Citizenship, enter legacy points (1 per matching card at sites they rule), give points away (2 for 1), and swear the next Oath. They can also note the edifice and the Reliquary.
   - **The Darkest Secret holder (or the winner), the Beacon:** flip one altered foundation back, if they want. Foundations altered by active legacies are locked.
   - **The winner, the Stars:** name the constellation, write the story, and update the map. **Archive all non-Imperial sites** does the Atlas step in one tap.

   The board shows who's done, live. Anyone can **fill in** a part for someone who isn't there.
3. **Anyone** taps **Save to the chronicle**. Parts nobody filled in keep safe defaults: active legacies are kept, nothing new is activated, and the map stays as it was.

The app applies the rules for you:
- If an Exile wins, the Empire breaks.
- If a Citizen wins, a new dynasty begins.
- Newly dormant legacies flip back for a winning Exile and for new Citizens.
- A Vision win sets the matching Oath.
- Foundations altered by legacies flip automatically.

**Undo** sits in the little message after every change, and in **Settings**, which also shows who changed what.

## Things to know

- **No passwords.** The hub code is the key: anyone with it can view **and edit** that hub. That's what makes "everyone fills in their own part" work without accounts.
  - Codes are 8 characters (about 850 billion combinations), and the database rules refuse to list hubs, so codes can't be browsed.
  - Picking a name in "Who are you?" is a convenience, not a lock.
  - Every change is logged with who made it and can be undone. Keep the code within your group.
- **Backups:** Settings → **Download backup** saves the whole hub (players, legacies, world, every game) as one JSON file. **Restore from a backup file** on the start page turns it into a new hub.
- **When the rules change, re-publish them.** If an update changes [`firestore.rules`](firestore.rules), paste it into Firebase console → Firestore Database → **Rules** again and **Publish**. With Option B, paste only the Chronicle Keeper block.
- **If the site looks out of date:** reload with **Ctrl+Shift+R** (**Cmd+Shift+R** on a Mac). The installed app: close and reopen it.
- **Free plan limits:** Firestore's free daily reads and writes are far more than a group needs. If a limit were ever hit, Firebase pauses the database until the next day; it doesn't charge you.
- **Tests:** `node tools/test.mjs` checks the game rules: the Chronicle Phase, the Empire breaking, legacies, points and gifts, Oaths, eras, the map, and that every path works from a GitHub Pages folder. No browser or install is needed.

## Files

```
index.html            page shell
css/app.css           all styles (light + dark)
js/config.js          settings: paste your firebaseConfig here
js/main.js            starts the app, demo banner, service worker
js/firebase.js        picks the database: Firestore, or the demo store
js/store.js           shared data: hubs, live updates, transactions, undo, the Chronicle Phase
js/store-local.js     demo database (this browser only), also used by the tests
js/ops.js             every change ("op") is checked and applied here
js/chronicle.js       the Chronicle Phase rules (Empire, legacies, points, Oath, foundations)
js/constants.js       game vocabulary: suits, regions, foundations, Oaths, Visions…
js/ui.js              shared building blocks and icons
js/views/             the screens: start, overview, world, lineages, chronicle, record (Chronicle Phase), settings
js/vendor/            Preact, htm and a QR-code maker (copied in, so no install; see LICENSES.md)
manifest.webmanifest  makes the site installable
sw.js                 service worker: installable, and the page opens offline
icons/                app icons
tools/serve.mjs       local server
tools/test.mjs        tests
firestore.rules       database rules to paste into Firebase
```

### Firestore layout

| Path | What |
|---|---|
| `hubs/{CODE}` | The hub: players and their legacies, the Empire, Oath, foundations, Reliquary, world, era, plus a version number and the undo stack |
| `hubs/{CODE}/games/{id}` | One document per recorded game |
| `hubs/{CODE}/log/{seq}` | The change log; the newest entries hold snapshots for undo (the last 100 are kept) |
| `hubs/{CODE}/pending/current` | The Chronicle Phase being filled in right now |

Every change runs in a Firestore transaction, and the rules require the hub's version to go up by exactly one. If two phones change something at the same moment, one of them simply retries on top of the other's change. During the Chronicle Phase, each player writes only their own part, so nobody overwrites anybody.

## Ideas for next versions

- Card lists for autocomplete (the 36 legacies, the 24 sites, the relics)
- An optional edit PIN per hub, with view-only links
- Photos of the map at the end of a game
- Fields for the Clockwork Servant and the Queen of Shadows
- Charts: wins per player, how often each Oath and Vision comes up
