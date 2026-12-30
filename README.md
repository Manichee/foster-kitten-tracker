# Foster Kitten Tracker

A phone-friendly web app for people who foster kittens. It tracks weights, vaccines, feedings and medication, and warns you when a kitten
loses weight or something is due. You run it on your own server or computer, and your data stays there in one JSON file.

It is a small Node.js server with no dependencies and no build step. It is free software under the [GNU AGPLv3](#license).

## Features
- **Weights:** log one kitten or the whole litter on one page, with alerts for weight loss, charts and an expected-weight line.
- **Health records:** vaccines, dewormers and flea/tick doses, with a schedule by age and a spay/neuter reminder.
- **Symptoms:** one tap logs diarrhea, vomiting, sneezing or not eating, with a warning when one comes with a weight drop.
- **Feeding and medication:** repeating schedules, one tap per feed or dose, and a warning if another phone has just logged it.
- **Several phones:** changes from two phones are merged, and saves made offline upload later.
- **Sign-in (optional):** owner, helper and view-only people, or your own login proxy.
- **Sharing:** a printable one-page record for a shelter or adopter, an adoption packet for the new family, and an optional public page showing only the kittens you choose, with adoption status and a short profile.
- **Calendar feed (optional):** care due dates in your phone's calendar or Google Calendar.
- **Home Assistant:** a status address for phone notifications.
- **Backups:** 14 daily backups, an optional second copy on another disk, and downloads as a backup file or spreadsheets.

The alert limits and schedules are starting points that you can change in Settings. They are not veterinary advice.

## Screenshots
The kittens in these pictures are made up.

| Home | One kitten | Feeding and medication | Weights |
| --- | --- | --- | --- |
| <img src="docs/screenshots/home.png" width="200" alt="Home screen: kittens grouped by litter, each with its photo, latest weight and an OK or WARNING badge"> | <img src="docs/screenshots/kitten.png" width="200" alt="A kitten's page: a box to log a weight, a chart against the expected weight, and the weight history"> | <img src="docs/screenshots/feeding.png" width="200" alt="Feeding and medication page: one Fed or Given button per kitten, with an overdue feed marked in red"> | <img src="docs/screenshots/graph.png" width="200" alt="Graph of every kitten's weight by date, one colored line each"> |

The optional public page shows only the kittens you choose:

<img src="docs/screenshots/public.png" width="620" alt="Public page: three kittens, each with a photo, age, sex, color and litter">

## Prerequisites
One of these:
- **Docker** with Docker Compose (recommended)
- **Node.js 24** or later

## Try it in a minute
With Docker installed, this one command runs the prebuilt image (amd64 and arm64). It needs no download of the code and no sign-in to GitHub:

    docker run -d --name kitten-tracker --restart unless-stopped -p 8085:3000 -v kitten-data:/data -e TZ=America/New_York ghcr.io/manichee/foster-kitten-tracker:latest

Open `http://localhost:8085` (or `http://YOUR-SERVER-IP:8085` from your phone) and add a kitten. Your data is kept in the `kitten-data` volume.
To remove it again, run `docker rm -f kitten-tracker`, and `docker volume rm kitten-data` to delete the data too.

## Installation
Get the code first:

    git clone https://github.com/Manichee/foster-kitten-tracker.git
    cd foster-kitten-tracker
    cp .env.example .env

### With Docker
1. Edit `.env`: set the port (default 8085) and your time zone.
2. Run `docker compose up -d --build`.
3. Open `http://YOUR-SERVER-IP:8085` on your phone (same Wi-Fi).

To update, run `git pull` and then `docker compose up -d --build`. To stop, run `docker compose down`. Your data in `./data` is kept.
See also [Dockge](#dockge), [Portainer](#portainer) and the [prebuilt image](#prebuilt-image-from-github-optional).

### With Node.js

    npm install
    npm start

Then open `http://localhost:3000`. `npm install` has nothing to download, because the app has no dependencies, so you can skip it.
Keep the `.env` file: without `DATA_DIR` the server stores its data in `/data`.

### On your phone
Add the app to your home screen for an icon: Android Chrome menu (⋮) -> "Add to Home screen" (or "Install app");
iPhone Safari Share button -> "Add to Home Screen".

## Configuration
Settings are read from `.env`, which git ignores. All of them are optional, and [`.env.example`](.env.example) explains each one.

| Setting | Default | What it does |
| --- | --- | --- |
| `HOST_PORT` | `8085` | Port you open in the browser (Docker) |
| `TZ` | `America/New_York` (Docker) | Your time zone |
| `AUTH_USER`, `AUTH_PASS` | off | One shared password for everything; see [Security](#security) |
| `PROXY_SECRET` | off | Lets a login proxy such as Authelia sign people in |
| `BACKUP_DIR` | off | Folder for a second daily copy of the data |
| `BACKUP_KEEP` | `30` | Days to keep in that folder |
| `PORT` | `3000` | Port when you run it without Docker |
| `DATA_DIR` | `/data` | Data folder when you run it without Docker (`.env.example` sets `./data`) |

Restart the app after changing `.env`. Alert limits, schedules, people and exports are in the app itself, under Settings.

## Usage
1. **Add a kitten:** tap "➕ Add", then enter a name and birth date. Intake dates, a first weight and earlier vaccines are optional.
2. **Weigh:** Home → "⚖️ Weigh everyone" has one box per kitten and one Save.
3. **Log a feed or dose:** add a schedule on the kitten's page, then tap "🍼 Fed" or "💊 Given" when it's done.
4. **Share a record:** open a kitten and tap "🖨 Printable record".

Check the overall status from another program, for example Home Assistant (see [docs/home-assistant.md](docs/home-assistant.md)):

    curl http://YOUR-SERVER-IP:8085/api/summary

    {"status":"due","critical":0,"warning":0,"needWeighing":1,"kittens":3,"message":"1 needs weighing (Cupid)", ...}

Once sign-in is on, add the key from Settings -> People: `-H "Authorization: Bearer YOUR-KEY"`.

## Works offline
Opened from an **https://** address, the app keeps a copy of itself on the phone (`public/sw.js`), so it opens
with no signal. Saves made offline stay on the phone (a red bar says so) and upload by themselves once the server
is reachable again, merging with anything another phone saved meanwhile. Browsers only allow this over HTTPS
(or `localhost`), so on a plain `http://SERVER-IP` address the app still works but needs the server to open.
On iPhone the home screen app has its own storage, separate from Safari: open it once with a signal after adding it.

## Security
There is no login by default. Turn on a sign-in for each person in the app: Settings -> People -> Turn on sign-in. You make your
own sign-in (the owner) and then add the others. The setup code it asks for is in the container's log.
- **Owner**: everything, including Settings, adding and archiving kittens, photos, schedules, backups and people.
- **Helper**: logs weights, health records, feeds, doses and symptoms (and can correct those logs). Can't change kittens, schedules or Settings.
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
`/public` shows the kittens you tick with "Show publicly" (on a kitten's page, under Kitten info): name, photos, age in weeks or months, sex,
color and litter, plus what you fill in under "Adoption & public profile" on the same page: adoption status (available, pending, adopted or transferred;
the date stays private), a short bio, traits picked from a fixed list and up to four more photos. Nothing else is shown.
Settings → Public page takes a link to your shelter's adoption page, shown as a "How to adopt" button.
The Archived page adds up each year: kittens that came to you, adoptions, transfers to another shelter and the average stay (`public/adopt.js`). It needs no sign-in and can't change anything. Unticking a kitten takes it off at once, and so does
archiving it, unless it is at the shelter, adopted or transferred to another shelter: marking a kitten adopted or transferred moves it to Archived, stops its alerts and moves it to a second page,
`/public/adopted`, which the main page links to once there is a kitten on it. A browser may keep a photo it already loaded for 5 minutes.
Both pages ask search engines not to list it.
Behind Authelia, visitors need an exception for these paths only. Put it above the site's other rules in `access_control`:

    access_control:
      rules:
        - domain: foster.example.com
          resources: ['^/public([/?].*)?$']
          policy: bypass

## Calendar feed
Settings has a "Calendar feed" card (owners only). Turning it on makes a private link that a phone's calendar or Google Calendar can
subscribe to. It shows vaccine, dewormer, flea/tick and spay/neuter due dates as all-day events: the dates you typed in as "Next due",
plus every dose the schedule still expects, with litter mates due the same day in one event. Overdue items sit on today.
- Calendar apps can't sign in, so the long random link is the key. Anyone who has it can read kitten names and what is due when, and
  nothing else. "Make a new link" or "Turn off" stops the old link at once. The link is kept in `calendar.json` in the data folder and
  is not part of backups or downloads.
- The address is `/public/calendar/<secret>.ics`, so behind Authelia the exception for the public page above already covers it.
- Google Calendar fetches the link from the internet, so it needs the tracker's outside https address; a home address only works for
  calendars on your home network. Calendars refresh on their own timetable (a few times a day, Google up to a day).
- Later doses of a series are marked "Estimated": they move when the dose before them is given on a different day.
- Dates follow the server's time zone (TZ).

## Good to know
- Two phones can use it at once. If both save around the same time, the server refuses the out-of-date save
  and that phone merges in the other phone's changes and saves again, so weigh-ins from both are kept.
  If both phones change the same field (say, a kitten's name), the phone that saved last wins that field.
  The app also reloads from the server when you return to it, and while the home, feeding or a kitten's page is open it
  checks for other phones' changes every 15 seconds. Tapping a feed or dose that another phone has just logged shows
  a warning instead of logging it twice.
- At the shelter: when a kitten goes back to the shelter but isn't adopted yet, open it and set "Where the kitten is" to
  "At the shelter" under "Adoption & public profile". It moves to Archived, where it is listed first, and its alerts and
  reminders stop everywhere (home screen, Home Assistant, the calendar feed). It stays on the public page with its adoption
  status while "Show publicly" is ticked; the public page doesn't say where it is. "With me" or "Restore to active" brings
  it back. For a whole litter, use "📋 Update several kittens" → Status (on Home and on the Archived page), which also sets
  the adoption status.
- Weigh everyone: Home → "⚖️ Weigh everyone" has one box per kitten and one Save. It shows the change since the last
  weighing as you type, and asks again before saving a weight that looks like a typing mistake.
- Printable record: open a kitten and tap "🖨 Printable record" for a one-page sheet (details, weight chart and
  daily weights, vaccines, dewormers, flea/tick doses, medication and feeding totals, symptoms by day, notes). Print it or choose "Save as PDF" to email a shelter or adopter.
- Adoption packet: open a kitten and tap "🏡 Adoption packet" for a sheet to give the new family (photo, the basics,
  bio and traits, vaccines, dewormers, flea/tick doses, what's due next, a weight chart and the feeding and care notes you
  type on that page). Your private notes, symptoms, vet visits, collar, litter and foster dates are left out. Medications are left out
  unless you tick "Include medications"; the page reminds you when a kitten has a medication that hasn't ended. Print it or choose "Save as PDF". It is built by `public/packet.js`.
- Symptoms: on a kitten's page, one tap logs diarrhea, vomiting, sneezing or not eating (an earlier time and a note are
  optional). Each one is marked under the weight chart, listed by day on the printable record, and included in a symptoms
  spreadsheet (Settings). When a symptom is logged within 48 hours of a weighing that shows a loss of 1% or more (both
  numbers are in Settings; 0 hours turns it off), the kitten's page, the home screen and `/api/summary` show a warning until the next weighing
  without such a loss. Symptoms never appear on the public page. The logic lives in `public/symptoms.js`.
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
  (CSV) of all weigh-ins, health records, feeds and medication doses, and symptoms. The server's 14 daily backups sit on the same disk as the data,
  so keep a downloaded copy somewhere else too. Settings shows when this phone last downloaded one.

## Dockge
1. Copy this whole folder to `/opt/stacks/kitten-tracker/` on the server (folder name must be lowercase).
2. In Dockge it appears as a stack: open it, set the port/timezone in its `.env` box (see `.env.example`), click Deploy (it builds the image).

## Portainer
Easiest: on the server run `cd foster-kitten-tracker && docker build -t kitten-tracker .`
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
Use `docker-compose.ghcr.yml` to run that image instead of building on the server. As it comes, that file runs this project's public image,
`ghcr.io/manichee/foster-kitten-tracker:latest`; change the `image:` line to run one you publish from your own copy.
GitHub keeps the image of a new copy private until you make the package public. While it is private, log in once with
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

## If the data file gets large
Everything is in one file, and the server refuses a save larger than 5 MB. That is far away for one foster home (a few dozen
kittens with daily weights are well under 1 MB). Settings → Backup & export shows the file's size, turns the line red from 4 MB, and
`/api/summary` reports `dataBytes` and `dataLarge` so Home Assistant can tell you once (see
[docs/home-assistant.md](docs/home-assistant.md)). The warning never marks a kitten as critical or due.

## If the data file is damaged
If `kittens.json` can't be read, the tracker refuses to save over it, Home Assistant's status turns `critical`, phones show a
red bar and keep their changes, and the container's log says what is wrong. A full or failing disk shows the same red bar.
To recover, rename the damaged file (keep it) and do one of these. No restart is needed.
- Open the app as an owner on the phone that used it last: the phone uploads its own copy, which is usually the newest.
- Or copy the newest `backup-YYYY-MM-DD.json` in the same folder to `kittens.json`. Each is from the first save of its day (UTC).

## Health check
The image has a Docker `HEALTHCHECK` that calls `/healthz` once a minute (that one path needs no password and
returns only `ok`). Portainer and `docker ps` show the container as healthy or unhealthy.

## Development
- `npm start` runs the app. Restart it after changing a file outside `public/`.
- `npm test` checks the logic and the server (Node 24, no install needed).
- `npm run test:e2e` taps through the real screens in a browser. First run `npm install --no-save playwright` and `npx playwright install chromium`.
- GitHub runs both on every push and pull request. It also starts the finished image and checks that it opens, saves and reads data
  (`test/image.sh`). If anything fails, no new image is published.
- `node docs/screenshots/make.js` retakes the screenshots above with made-up kittens (it needs Playwright too).

| Files | What they hold |
| --- | --- |
| `server.js`, `auth.js`, `public-page.js`, `calendar.js` | Server, sign-in, public page and calendar feed |
| `public/app/` (one file per page, `main.js` last), `public/app.css`, `public/util.js` | Screens, styles and shared helpers |
| `public/alerts.js`, `age.js`, `health.js`, `schedule.js`, `care.js`, `symptoms.js`, `adopt.js` | Alerts, ages, health records, vaccine schedule, feeding and medication, symptoms, adoption |
| `public/merge.js`, `record.js`, `packet.js`, `export.js`, `sw.js` | Two-phone merge, printable record, adoption packet, downloads, offline copy |

## License
Copyright (C) 2026 Manichee

This project is licensed under the **GNU Affero General Public License v3.0 (GNU AGPLv3)**. The full text is in [LICENSE](LICENSE).
You may use, change and share it, including commercially. In short:

- **If you share it**, changed or not, pass it on under the AGPLv3 with its complete source code, and keep the copyright and license notices.
- **If you change it and let others use it over a network**, for example as a website or hosted service, you must offer those users the
  complete source code of your version, free of charge, under the AGPLv3 (section 13).
- **If you only run it for yourself**, or run it unchanged, you don't have to publish anything.

It comes with no warranty. This summary is not legal advice; the license text is what counts.
