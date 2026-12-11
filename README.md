# Chronicle Keeper

A web app for keeping your group's **Oath: New Foundations** chronicle in one shared place. It works on phones and PCs, and runs for free on Firebase.

- **Hubs.** One person creates a hub and shares the code, link or QR code. Everyone with it sees the same chronicle, live.
- **A shared Chronicle Phase.** After a game, one person enters who played and how it ended (two quick screens). Then **every player picks themselves on their own phone** and fills in their own legacies and relics. The winner does the Throne (Citizenship, points, the next Oath) and the Stars (map and story). The Darkest Secret holder does the Beacon (foundations). Anyone can fill in a part for someone who isn't there. When it's done, anyone taps *Save to the chronicle*.
- **Era & lineage points.** Standings, the era target (20 by default), era winners, and past eras.
- **Lineages.** Each player's active and dormant legacies, stored starting advisers, wins and notes.
- **The Empire, the next Oath, the six foundations and the Reliquary.**
- **The world.** Cradle 2 / Provinces 3 / Hinterland 3 sites, with denizens by suit, edifices (intact or ruined), relics, Imperial control, and the Atlas box's recent sites.
- **The chronicle.** Every game with its roles, winner, victory, banners, relics, points, legacy changes, constellation, story, and a snapshot of the world.
- **Undo and a change log** (who changed what), plus **JSON backups**.

Only public information is tracked: dormant legacies can stay unnamed, and facedown relics stay "facedown".

> Unofficial fan-made tool. Not affiliated with Buried Giant Studios or Leder Games.

---

## Host it on Firebase (about 15 minutes, once)

You need a Google account, [Node.js](https://nodejs.org) 20 or newer on your PC, and this repo on your PC.

### 1. Create the Firebase project (in the browser)

1. Go to https://console.firebase.google.com and click **Create a project**. Name it, for example `chronicle-keeper`. Google Analytics isn't needed.
2. Note the **project ID** shown under the name, for example `chronicle-keeper-1a2b3`.
3. In the left menu, open **Build → Firestore Database → Create database**.
   - Location: pick one near you, such as `europe-west3 (Frankfurt)`. It can't be changed later.
   - Start in **production mode**. The app's own security rules replace the defaults in step 2.
4. On the project overview page, click the **Web** icon (`</>`) to register a web app. Any nickname works. You don't need to copy the config it shows: the app reads it automatically once it's hosted on Firebase.

The project stays on the free **Spark** plan. You don't need a credit card.

### 2. Deploy from your PC

First, open **`.firebaserc`** and replace `your-firebase-project-id` with your project ID. Then:

```bash
cd chronicle-keeper
npm install
npx firebase login      # opens the browser once
npm run deploy          # builds the app and uploads it together with the database rules
```

The last command prints your site's address, for example **`https://your-project-id.web.app`**. Open it, create a hub, and share it with your group. That's it.

To publish changes later, run `npm run deploy` again.

### 3. Optional: deploy automatically from GitHub

1. Create an empty repository on GitHub and push this folder to it:
   ```bash
   git remote add origin https://github.com/<you>/chronicle-keeper.git
   git push -u origin main
   ```
2. Run this once on your PC:
   ```bash
   npx firebase init hosting:github
   ```
   Answer the prompts like this:
   - Repository: `<you>/chronicle-keeper`
   - "Set up the workflow to run a build script before every deploy?" **Yes**, with the script **`npm ci && npm run build`**
   - "Set up automatic deployment to your site's live channel when a PR is merged?" **Yes**, branch **`main`**
   - If it asks to overwrite existing files such as `firebase.json`, answer **No**.

   This adds a GitHub Action and stores a deploy key in your repo's secrets. From then on, every push to `main` updates the site.

The GitHub Action only deploys the website. If you change `firestore.rules`, run `npx firebase deploy --only firestore:rules` once from your PC.

### Costs and limits

The free Spark plan includes a daily allowance of Firestore reads and writes, plus storage and hosting bandwidth. A group recording a game a week uses a tiny fraction of it. If a limit were ever reached, Firebase pauses that service until it resets; it doesn't charge you. Check the current numbers on https://firebase.google.com/pricing.

---

## How to use it at the table

1. **Before the first game:** create a hub, show the QR code (share button at the top), and add every player under **Lineages**. Optionally, record the current map under **World**.
2. **After a game, one person** taps **Record a finished game**:
   - *Who played?* Pick the players and their role at the end (Chancellor / Citizen / Exile).
   - *How did it end?* Pick the winner, the victory, the Oath in force, and who held the People's Favor and the Darkest Secret.
   - Tap **Start the Chronicle Phase**.
3. **Everyone, on their own phone:** open the hub. A banner says the Chronicle Phase is open. Tap it, pick yourself under "Which one is you?", and do **your part**:
   - **Everyone, "Legacies & relics" (The Sun):** activate the legacy you drew at setup if you met its goal (give it its name and suit). Keep, make dormant, or discard your active ones (only Exiles can make them dormant). List the relics you held. Set any starting advisers you keep.
   - **The winner, "The Throne":** offer Citizenship, enter legacy points (1 per matching card at sites you rule), give points away (2 for 1), and swear the next Oath. You can also note the edifice and the Reliquary.
   - **The Darkest Secret holder, "The Beacon":** flip one altered foundation back, if you want. Foundations altered by active legacies are locked.
   - **The winner, "The Stars":** name the constellation, write the story, and update the map. The **Archive all non-Imperial sites** button does the Atlas step in one tap.

   Everyone's board updates live, so the host can see who is still missing.
4. **Anyone taps Save to the chronicle.** Parts nobody filled in keep safe defaults: active legacies are kept, nothing new is activated, and the map stays as it was.

The app applies the rules for you:
- If an Exile wins, the Empire breaks.
- If a Citizen wins, a new dynasty begins.
- Newly dormant legacies flip back for a winning Exile and for new Citizens.
- A Vision win sets the next Oath to match.
- Legacy-altered foundations flip automatically.
- When someone reaches the era target, the Overview offers to start the next era.

Everything can be fixed later: edit players, legacies, the Empire, foundations or the map directly, fix points on a recorded game, or use **Undo** (in the toast after a change, or in Settings).

## Sharing and safety

The hub code is the key: anyone with it can view **and edit** that hub. That's what makes "everyone fills in their own part" work without accounts.
- Codes are 8 characters from a 31-letter alphabet (about 850 billion combinations).
- The database rules refuse to list hubs, so codes can't be browsed or guessed in bulk.
- Every change is logged with who made it and can be undone.
- Keep the code within your group, and download a backup now and then (Settings → Download backup).

---

## Development

```bash
npm install
npm run dev            # local Firestore emulator (needs Java 11+) + app on http://localhost:5173
npm run dev:offline    # no Java needed: an in-browser stand-in database instead of Firestore
npm test               # unit tests for the game rules and the Chronicle Phase
npm run build          # production build into dist/
```

On `localhost`, the app automatically talks to the local emulator, so you never touch your real data while developing. To point it at the real project anyway, add `?prod` to the URL.

```
build.mjs                  esbuild: bundles public/js into dist/app.js and copies static files
firebase.json              Hosting (serves dist/, SPA rewrites) + Firestore rules + emulator config
firestore.rules            Security rules (see "Sharing and safety")
public/
  index.html, css/app.css  App shell and styles (light + dark)
  js/firebase.js           Connects to Firebase (config from /__/firebase/init.json, emulator on localhost)
  js/store.js              Firestore data layer: hubs, transactions, live listeners, undo, Chronicle Phase
  js/ops.js                Every change is an "op"; this reducer validates and applies them
  js/chronicle.js          Chronicle Phase rules (Empire, legacies, points, Oath, foundations)
  js/constants.js          Game vocabulary: suits, regions, foundations, Oaths, Visions…
  js/ui.js                 Shared components and icons
  js/views/                landing, hub shell, overview, world, lineages, chronicle, record (Chronicle Phase), settings
test/
  rules.test.js            Unit tests
  fake-firestore.js        The in-browser stand-in database used by dev:offline
```

### Firestore layout

| Path | What |
|---|---|
| `hubs/{CODE}` | The hub: players & legacies, Empire, Oath, foundations, Reliquary, world, era, version, undo stack |
| `hubs/{CODE}/games/{id}` | One document per recorded game |
| `hubs/{CODE}/log/{seq}` | Change log; the newest entries hold snapshots for undo (the last 100 are kept) |
| `hubs/{CODE}/pending/current` | The Chronicle Phase being filled in right now |

Every change runs in a Firestore transaction, and the rules require the hub's version to go up by exactly one. If two phones change something at the same moment, one of them retries on top of the other's change instead of overwriting it. During the Chronicle Phase, each player writes only their own part of the pending document, so they never collide.

## Ideas for next versions

- Card lists for autocomplete (the 36 legacies, the 24 sites, the relics)
- An optional edit PIN per hub, with view-only links
- Photos of the map at the end of a game
- Fields for the Clockwork Servant and the Queen of Shadows
- Charts: wins per player, how often each Oath and Vision comes up
