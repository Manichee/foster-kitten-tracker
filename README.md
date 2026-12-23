# Foster Kitten Tracker (Docker)

A phone-friendly web app for tracking foster kitten weights, with alerts.
Data is stored on your server in `./data/kittens.json` (plus 14 rolling daily backups).

## Install
1. Copy this folder to your server.
2. Run `cp .env.example .env` and edit `.env`: set the port (default 8085) and your timezone (TZ). Passwords and other private
   settings go there too; git ignores that file.
3. Run:  `docker compose up -d --build`
4. Open `http://YOUR-SERVER-IP:8085` on your phone (same Wi-Fi).
5. Add it to your home screen for an app icon: Android Chrome menu (⋮) -> "Add to Home screen" (or "Install app");
   iPhone Safari Share button -> "Add to Home Screen".

## Works offline
Opened from an **https://** address, the app keeps a copy of itself on the phone (`public/sw.js`), so it opens
with no signal. Saves made offline stay on the phone (a red bar says so) and upload by themselves once the server
is reachable again, merging with anything another phone saved meanwhile. Browsers only allow this over HTTPS
(or `localhost`), so on a plain `http://SERVER-IP` address the app still works but needs the server to open.
On iPhone the home screen app has its own storage, separate from Safari: open it once with a signal after adding it.

## Update / stop
- Update after changing files: `docker compose up -d --build`
- Stop: `docker compose down`  (your data in ./data is kept)

## Security
There is no login by default. Turn on a sign-in for each person in the app: Settings -> People -> Turn on sign-in. You make your
own sign-in (the owner) and then add the others. The setup code it asks for is in the container's log.
- **Owner**: everything, including Settings, adding and archiving kittens, photos, schedules, backups and people.
- **Helper**: logs weights, health records, feeds and doses (and can correct those logs). Can't change kittens, schedules or Settings.
- **View only**: sees everything, changes nothing.

The server checks each save, not just the screens. A sign-in lasts 180 days from the last use. A new password signs that person's other
devices out, and removing someone stops their access at once (a phone that is offline keeps its copy until it reconnects). Saves made
offline wait on the phone if the sign-in has run out, and upload after signing in again.
People, password hashes and the Home Assistant key are in `/data/auth.json`, which is not in backups or downloads. If every owner is
locked out, delete that file and restart the container: sign-in is off again, and the log shows a new setup code. The kittens' data is not touched.
Home Assistant needs a key once sign-in is on: see [docs/home-assistant.md](docs/home-assistant.md).

**Authelia (or another login proxy) can sign people in**, so nobody signs in twice away from home. The proxy must pass the
`Remote-User` header and remove any copy the visitor sent. Make a random secret (`openssl rand -hex 32`), set it as `PROXY_SECRET`
in the tracker's `.env`, and have the proxy add it to each request as `X-Proxy-Secret`. In Traefik's file config, next to the tracker's router:

    http:
      middlewares:
        foster-secret:
          headers:
            customRequestHeaders:
              X-Proxy-Secret: "THE-SAME-SECRET"
      routers:
        # the tracker's existing router: add foster-secret to its middlewares, after Authelia's
        #   middlewares: [chain-authelia, foster-secret]

Each person's name in Settings -> People must match their Authelia username (capitals don't matter). Without the secret, `Remote-User`
is ignored, so nobody can pretend to be someone else by going to the app's port directly. There, people use the tracker's own sign-in.

The older way still works: set AUTH_USER / AUTH_PASS in `.env` for one shared password. Once people are
set up it only opens `/api/summary`. If you expose it to the internet, put it behind HTTPS
(reverse proxy such as Caddy, Nginx Proxy Manager or Cloudflare Tunnel) since basic auth is not encrypted on plain HTTP.

## Public page
`/public` shows the kittens you tick with "Show publicly" (on a kitten's page, under Kitten info): name, photo, age in weeks or months, sex,
color and litter, and nothing else. It needs no sign-in and can't change anything. Unticking or archiving a kitten takes it off at once
(a browser may keep a photo it already loaded for 5 minutes). It asks search engines not to list it.
Behind Authelia, visitors need an exception for this path only. Put it above the site's other rules in `access_control`:

    access_control:
      rules:
        - domain: foster.example.com
          resources: ['^/public([/?].*)?$']
          policy: bypass

## Notes
- Two phones can use it at once. If both save around the same time, the server refuses the out-of-date save
  and that phone merges in the other phone's changes and saves again, so weigh-ins from both are kept.
  If both phones change the same field (say, a kitten's name), the phone that saved last wins that field.
  The app also reloads from the server when you return to it, and while the home, feeding or a kitten's page is open it
  checks for other phones' changes every 15 seconds. Tapping a feed or dose that another phone has just logged shows
  a warning instead of logging it twice.
- Weigh everyone: Home → "⚖️ Weigh everyone" has one box per kitten and one Save. It shows the change since the last
  weighing as you type, and asks again before saving a weight that looks like a typing mistake.
- Printable record: open a kitten and tap "🖨 Printable record" for a one-page sheet (details, weight chart and
  daily weights, vaccines, dewormers, flea/tick doses, medication and feeding totals, notes). Print it or choose "Save as PDF" to email a shelter or adopter.
- Run it without Docker, for example to try a change: `DATA_DIR=./data node server.js` (Node 24, no install needed), then open
  `http://localhost:3000`. `./data` is a separate copy that git ignores. Restart it after changing a file outside `public/`.
- Tests: `node --test` (Node 24, no install needed) checks the logic and the server. `node --test e2e/screens.js` taps through
  the real screens in a browser (first `npm install --no-save playwright` and `npx playwright install chromium`). GitHub runs both on every push and pull request;
  if any fail, no new image is built and the server is not redeployed, so the running app stays as it was.
  It also starts the finished image and checks that it opens, saves and reads data before publishing it (`test/image.sh`).
  The pages are in `public/app/` (one file per page, `main.js` last) and `public/app.css`; shared helpers are in `public/util.js`.
  The alert math lives in `public/alerts.js`, health records (vaccines, dewormers, flea/tick) in `public/health.js`,
  the printable record in `public/record.js`, feeding and medication schedules in `public/care.js` and the two-phone merge in `public/merge.js`, so tests can check them.
- Feeding & meds: on a kitten's page, add a bottle-feeding or medication schedule (every N hours, optional last day,
  optionally for the whole litter). Each feed or dose is then one tap ("🍼 Fed" / "💊 Given"), and the app shows when the
  next one is due. Home → "🍼 Feeding & meds" lists every kitten's schedules with one button each, plus "Fed all" per litter
  and an Undo for a mistaken tap. Due and overdue ones show on the home screen, and overdue ones go to `/api/summary`
  for Home Assistant. The logic lives in `public/care.js`.
- Spay/neuter: a reminder shows at 16 weeks of age (Settings; 0 = off) until a health record named spay or neuter is logged.
- Alert limits are adjustable in the app under Settings (starting points, not veterinary standards).
- Expected weight: kitten charts and the "By age" graph show a dashed expected-weight line (rule of thumb: about
  100 g at birth plus 100 g per week, both adjustable in Settings), and each kitten shows its % of expected.
- Phone notifications through Home Assistant: `/api/summary` gives the overall status (critical / warning /
  due / ok) and a one-line message. Setup in [docs/home-assistant.md](docs/home-assistant.md).
- Automatic second copy: set `BACKUP_DIR` in `.env` (and mount a folder on another disk or a NAS share there, see the
  commented line in the compose files). After each save, and hourly, the server refreshes that day's
  `kittens-YYYY-MM-DD.json` in that folder and keeps `BACKUP_KEEP` days (default 30). If the folder is missing or
  read-only the app keeps working, the container log says why, and Settings shows the error in red.
- Photos: each kitten's page has a Photo card (camera or photo library). The phone shrinks the picture to a JPEG
  and the server keeps it in `./data/photos/`, named by a hash of the file; it shows on the kitten's card and on the
  printed record. Unused photos are removed once no kept backup refers to them. `BACKUP_DIR` copies get a
  `photos/` folder too, and the downloaded backup file includes the photos.
- Backup: Settings -> Backup & export downloads a backup file (restore it from the same card) and spreadsheets
  (CSV) of all weigh-ins, health records, and feeds and medication doses. The server's 14 daily backups sit on the same disk as the data,
  so keep a downloaded copy somewhere else too. Settings shows when this phone last downloaded one.

## Dockge
1. Copy this whole folder to `/opt/stacks/kitten-tracker/` on the server (folder name must be lowercase).
2. In Dockge it appears as a stack: open it, set the port/timezone in its `.env` box (see `.env.example`), click Deploy (it builds the image).

## Portainer
Easiest: on the server run `cd kitten-tracker && docker build -t kitten-tracker .`
Then Stacks -> Add stack -> Web editor, paste:

    services:
      kitten-tracker:
        image: kitten-tracker
        restart: unless-stopped
        ports: ["8085:3000"]
        volumes: ["kitten-data:/data"]
        environment: ["TZ=America/New_York"]
    volumes:
      kitten-data:

Deploy. (Or use "Repository" and point at a Git repo containing this folder; build: . then works. Set the values from
`.env.example` under the stack's "Environment variables".)

## Prebuilt image from GitHub (optional)
Pushing to `main` runs `.github/workflows/docker.yml`, which runs the tests and then publishes
`ghcr.io/<your-github-username>/<repository-name>:latest` (amd64 + arm64).
Use `docker-compose.ghcr.yml` to run that image instead of building on the server.
If the repo is private, the image is private too: log in once with
`docker login ghcr.io -u <username>` using a classic token with the `read:packages` scope
(in Portainer: Registries -> Add -> Custom, URL ghcr.io).

Updates are automatic: after the image is pushed, the workflow calls the Portainer stack webhook
(repo secret `PORTAINER_WEBHOOK_URL`), which re-pulls `:latest` and restarts the stack. If that secret is
missing the step is skipped with a warning, and Watchtower picks up the new image at its next daily run.
If the webhook is refused, the failed run's log says who refused it (Portainer or a proxy such as Cloudflare).
Phones load the new version the next time the app is opened: app files are served with `Cache-Control: no-cache`,
so a phone always checks for a newer copy instead of mixing old and new files. The offline copy follows the same
rule: the service worker asks the server first and only uses its copy when the server can't be reached (or takes
more than 4 seconds), and a page that opened from the copy takes all its scripts from the copy too.

## If the data file is damaged
If `kittens.json` can't be read, the tracker refuses to save over it, Home Assistant's status turns `critical`, phones show a
red bar and keep their changes, and the container's log says what is wrong. A full or failing disk shows the same red bar.
To recover, rename the damaged file (keep it) and do one of these. No restart is needed.
- Open the app as an owner on the phone that used it last: the phone uploads its own copy, which is usually the newest.
- Or copy the newest `backup-YYYY-MM-DD.json` in the same folder to `kittens.json`. Each is from the first save of its day (UTC).

## Health check
The image has a Docker `HEALTHCHECK` that calls `/healthz` once a minute (that one path needs no password and
returns only `ok`). Portainer and `docker ps` show the container as healthy or unhealthy.
