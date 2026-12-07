# DTR Event Organizer

A Discord bot and web UI for DTR bounty hunting and delivery events in Freelancer Discovery.

- **Bot**: slash commands only. It does not read chat (no message-content intent) and replies only to the person who ran the command.
- **Web UI** (`https://dtr-bot.slimynet.icu`): a React app served by the same container. It covers:
  - statistics for the month and the last 12 months
  - the approval queue, where each bounty's payout is shown as the calculator equation
  - monthly payouts with copyable `/gc` lines
  - events with delivery progress
  - ship verification
  - payout rules with a live calculator
  - role permissions
  
  Press **Ctrl K** anywhere to jump to a kill code, pilot, ship, event or page.
- **Payout formula**: identical to the [Deterrence bounty calculator](https://deterrence.undertonebg.chatgpt.site/freelancer/bounties):
  `payout = (Enemy ID + Ship type + Your ID) × damage bracket`.
  Damage brackets: 10–25 % ×0.25 · 26–50 % ×0.5 · 51–90 % ×0.75 · 91–100 % ×1 · below 10 % pays nothing.
  Exceptional bounty events use either a multiplier, or a flat amount that is still scaled by damage.

## Commands

| Command | What it does |
|---|---|
| `/bounty ship damage proof victim faction class [id] [kill] [payee] [proof_text] [id_proof]` | Log a kill. `ship` is your own ship/character name. `id` (the ID on your ship) is only needed the first time you use that ship. To add your share to a teammate's kill, use `kill:K-0042`; then victim/faction/class are not needed. |
| `/delivery event ship commodity amount [proof]` | Log a delivery into an open delivery event. Deliveries are statistics only and never pay out. |
| `/claim [day] [ship]` | Your claim text in the calculator's Discord-template format. |
| `/mine [month]` | Your totals for a month. |
| `/undo` | Remove your last entry (within 10 minutes, only while pending). |

Rules the bot enforces:
- Proof (a screenshot, or a link/log in `proof_text`) is required.
- The shares on one kill add up to at most 100 %.
- Screenshots are downloaded and stored, because Discord links expire.

Flags shown to officers (they never block an entry):
- ship not verified yet
- ID differs from the ship's verified ID
- damage right at a bracket edge
- the kill's shares together pay more than ×1, which the calculator allows

## Setup

### 1. Discord application
1. Go to https://discord.com/developers/applications and create a **New Application**.
2. **Bot** tab: reset and copy the token (`DISCORD_TOKEN`). No privileged intents are needed.
3. **OAuth2** tab: copy the client ID and secret, and add the redirect `https://dtr-bot.slimynet.icu/auth/callback`.
4. Invite the bot with the URL generator, using the scopes `bot` and `applications.commands` and the permission *Send Messages*. *Send Messages* is only needed for the optional event announcements.
5. In Discord, turn on developer mode and copy your server ID (`GUILD_ID`) and your own user ID (`OWNER_DISCORD_ID`).

### 2. Server
- DNS: an A (and/or AAAA) record `dtr-bot.slimynet.icu` pointing to the server's public IP.
- Ports 80 and 443 reachable from the internet. Caddy gets and renews the HTTPS certificate on its own.

### 3. Start it
```bash
cp .env.example .env        # fill in the values; secrets: openssl rand -hex 32
docker compose up -d --build
# or
podman compose up -d --build
```
Open `https://dtr-bot.slimynet.icu`, log in with Discord (as the owner), and go to **Settings** to choose which Discord roles may approve bounties, mark payouts paid, verify ships, manage events, edit the payout tables, or change settings.

**Rootless Podman** cannot open ports below 1024 by default. Either set `HTTP_PORT=8080` and `HTTPS_PORT=8443` in `.env` and forward 80/443 to them, or allow it on the host:
`sudo sysctl net.ipv4.ip_unprivileged_port_start=80`

## Month end
1. Go to **Bounties** → *Waiting*, open each kill, and approve or reject. A different amount needs a reason.
2. Go to **Payouts**, pick the month, and send the credits in game with the `/gc` lines. Amounts above the credit limit (2,000,000,000 by default, changeable in Settings) are split into several lines.
3. Click **Mark … as paid**. Bounties approved later show up as an open remainder.

## Backups
```bash
docker compose exec db pg_dump -U dtr dtr > backup-$(date +%F).sql
docker run --rm -v dtr-eventorganizer_media:/m -v "$PWD":/b alpine tar czf /b/media-$(date +%F).tgz -C /m .
```
(The volume name prefix is your folder name, so check it with `docker volume ls`.)

## Development
```bash
pip install -r requirements.txt pytest
pytest                                   # payout formula, bot logic, the web API
TEST_DATABASE_URL=postgresql+psycopg://… pytest   # same tests against Postgres

# API on :8000 (SQLite in ./data), React dev server with hot reload on :5173
SESSION_SECRET=$(openssl rand -hex 32) uvicorn app.web.main:app --reload
cd frontend && npm install && npm run dev
```
`DATABASE_URL` accepts SQLite (`sqlite:///./data/dtr.db`) or Postgres (`postgresql+psycopg://…`).
The Docker build compiles the frontend itself; you never need Node on the server.

**Frontend stack:** Vite, React and TypeScript, styled with Tailwind, cva and clsx.

| Part | Library |
|---|---|
| Dialogs, selects, checkboxes, switches | base-ui |
| Toasts | Sonner |
| Ctrl K menu | cmdk |
| Charts | recharts |
| Rolling numbers | NumberFlow |
| Long lists | react-virtuoso |
| Payout list transitions | motion |
| Session state | zustand |

## Layout
```
app/
  config.py      environment settings
  models.py      database tables
  db.py          engine, schema, defaults from the calculator page
  payout.py      the bounty formula (pure functions)
  services.py    what /bounty, /delivery and /undo do
  claims.py      claim text in calculator format
  storage.py     screenshot storage (sha256-named files)
  bot.py         Discord slash commands
  discord_api.py login and role lookups for the web UI
  permissions.py role → permission mapping
  web/
    main.py      creates the app, mounts the API routers, serves the React app
    deps.py      shared plumbing: login/permission checks, CSRF header, parsing, JSON helpers
    routes/      JSON API, one file per area: auth, dashboard, bounties, payouts, events,
                 ships, tables, settings, search, media
    static/      built React app (generated by `npm run build`, not edited by hand)
frontend/
  src/main.tsx         routes and the login gate
  src/lib/             API client and session store, formatting, types
  src/components/      shell with the side menu, Ctrl K menu, event form, shared UI pieces
  src/pages/           one file per page
compose.yaml, Dockerfile, Caddyfile, .env.example
```
