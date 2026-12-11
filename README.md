# Chronicle Keeper

A small web app for keeping your group's **Oath: New Foundations** chronicle in one shared place. It works on phones and PCs.

- **Hubs.** One person creates a hub and shares the code, link or QR code. Everyone who has it sees the same chronicle, and changes show up live on every phone.
- **Era & lineage points.** The standings for the current era, the era target (20 by default), the winner(s) when the era ends, and the past eras.
- **Lineages.** Each player's active (faceup) legacies, how many dormant ones they hold, their stored starting advisers, wins, and notes.
- **The Empire.** The Chancellor, Citizens and Exiles going into the next game.
- **The next game.** The Oathkeeper goal, all six foundations (normal or altered), and the Reliquary.
- **The world.** The map's slots (Cradle 2, Provinces 3, Hinterland 3) with sites, denizens (by suit), intact and ruined edifices, relics and Imperial control. It also keeps the Atlas box's stack of recent sites.
- **The chronicle.** Every game: who played and their roles, the winner and how they won, the banners, revealed relics, points, legacy changes, the edifice built, the constellation and the story. It also saves a snapshot of the world after each game.
- **Easy end-of-game entry.** "Record a finished game" walks through the Chronicle Phase tasks (The Sun, The Throne, The World/Beacon, The Stars). Everything is prefilled, so the shortest path is three taps: who played, who won, and Save.
- **Undo & history.** Every change can be undone. The settings page shows who changed what.
- **Backups.** Download a hub as JSON and restore it anywhere.

Only public information is tracked. Dormant legacies can stay unnamed, and facedown relics stay "facedown relic".

> Unofficial fan-made tool. Not affiliated with Buried Giant Studios or Leder Games.

---

## Run it on your PC (2 minutes)

You need **Node.js 22.13 or newer** (Node 24 LTS recommended), available from https://nodejs.org.

```bash
git clone <your-repo-url> chronicle-keeper
cd chronicle-keeper
npm install
npm start
```

Open http://localhost:3000, create a hub, and share it.

**Friends on the same Wi-Fi** open `http://<your-PC's-IP>:3000`. On Windows, run `ipconfig` to find the IP; on macOS/Linux, run `ipconfig getifaddr en0` or `hostname -I`. Windows may ask to allow Node through the firewall, and it needs that permission.

**Friends anywhere, for one evening:** a Cloudflare quick tunnel gives your PC a temporary public https URL. Install `cloudflared`, then run:

```bash
cloudflared tunnel --url http://localhost:3000
```

Share the `https://….trycloudflare.com` link it prints. The link changes every time you start the tunnel, but hub codes don't, so friends can type the code on the start page. Tailscale is another good option if you'd like a private network for your group.

All data lives in `data/chronicle.db` (a single SQLite file). Copy that file to back it up.

## Host it permanently (so it's always online)

The app is a single Node process with a SQLite file, so any host that runs a Docker container **with a persistent disk** works. Check each provider's current pricing and free tiers, since they change often.

### Docker / a home server / a Raspberry Pi / a VPS

```bash
docker compose up -d
```

This serves on port 3000 and stores data in `./data`. Put it behind your usual reverse proxy (Caddy, nginx, Traefik) for https.

### Fly.io

A `fly.toml` is included. It uses one small machine with a 1 GB volume in Frankfurt.

```bash
fly launch --copy-config --no-deploy      # pick a unique app name when asked
fly volumes create chronicle_data --size 1 --region fra
fly deploy
```

Keep it to **one machine**, because SQLite lives on that machine's volume.

### Configuration

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | HTTP port |
| `HOST` | `0.0.0.0` | Interface to listen on |
| `DATABASE_FILE` | `./data/chronicle.db` | Where the SQLite database lives |

## How to use it at the table

1. **Before the first game:** create a hub, share the QR code, and add every player (one lineage each). Optionally record the current map in **World**.
2. **During the game:** nothing to do. You can still look things up, such as who holds which legacy or what the Oath is.
3. **After the game:** one person taps **Record a finished game**:
   1. *Who played?* Pick the players and their role at the end (Chancellor / Citizen / Exile).
   2. *How did it end?* Pick the winner, the victory (Oathkeeper, Usurper, Vision, Stable Regime, Successor, War Exhaustion), the Oath in force, and who held the People's Favor and the Darkest Secret.
   3. *The Sun.* Mark activated legacies (the one drawn at setup is listed automatically under Quiet Ambitions), active legacies kept, made dormant or discarded, and relics revealed.
   4. *The Throne.* The app crowns the Chancellor, breaks the Empire if an Exile won, and handles the new dynasty if a Citizen won. Then offer Citizenship, enter legacy points (1 per matching card at sites the winner rules), optional gifts (2 for 1), swear the next Oath, and record the edifice and the Reliquary.
   5. *Beacon & world.* Flip foundations back if the Beacon chooses to. Foundations altered by active legacies are locked and flip automatically. Update the map: mark the winner's sites as Imperial and tap **Archive all non-Imperial sites**.
   6. *The Stars.* Name the constellation, write the story, review, and Save.

   Steps 3 to 6 can be skipped; anything skipped stays as it was. A half-finished record survives a page reload.
4. When someone reaches the era target, the Overview offers to **start the next era**. Points reset, and everything else carries on, as the rules say.

Anything can be fixed later: edit a player, a legacy, the Empire, the foundations or the map directly, fix points on a recorded game, or use **Undo**.

## Sharing and safety

The hub code is the key: anyone with it can view **and edit** that hub. Codes are 8 characters from a 31-letter alphabet (about 850 billion combinations), so they can't realistically be guessed. Still, only share them with your group. Every change is logged with the name of whoever made it, and every change can be undone.

## Development

```bash
npm run dev     # restarts the server when files change
npm test        # server tests (node:test)
```

There is no build step. The browser loads ES modules directly, using [Preact](https://preactjs.com) + [htm](https://github.com/developit/htm), served from `node_modules`.

```
server/
  index.js     HTTP server: JSON API, static files, live updates (Server-Sent Events)
  db.js        SQLite storage (node:sqlite), hub codes, undo snapshots, import
  ops.js       Every change is an "op"; this reducer validates and applies them
public/
  index.html   App shell + import map
  css/app.css  All styles (light + dark)
  js/constants.js   Game vocabulary (suits, regions, foundations, oaths, visions…), shared with the server
  js/store.js       State, routing, API calls, live sync, toasts
  js/ui.js          Shared components and icons
  js/views/         landing, hub shell, overview, world, lineages, chronicle, record (the wizard), settings
test/hub.test.js
```

### API

| Method & path | What it does |
|---|---|
| `POST /api/hubs` `{name}` or `{import}` | Create a hub (or restore a backup) |
| `GET /api/hubs/:code` | Full hub state + version |
| `POST /api/hubs/:code/ops` `{type, payload, author}` | Apply one change (see `server/ops.js` for the types) |
| `POST /api/hubs/:code/undo` | Undo the most recent change |
| `GET /api/hubs/:code/log` | Recent changes |
| `GET /api/hubs/:code/export` | Download a JSON backup |
| `GET /api/hubs/:code/events` | Live update stream (SSE) |
| `GET /api/health` | Health check |

## Ideas for next versions

- Card lists for autocomplete (the 36 legacies, the 24 sites, the relics), so fewer names need typing
- An optional edit PIN per hub, with view-only links
- Postgres support, for hosts without persistent disks
- Photos of the map at the end of a game
- Fields for the Clockwork Servant and the Queen of Shadows
- Charts: wins per player, how often each Oath and Vision comes up
