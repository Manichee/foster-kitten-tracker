# Kitten alerts in Home Assistant

The tracker serves a small read-only status at `/api/summary`. Home Assistant polls it and sends a
phone notification when a kitten turns critical, a warning appears, or a weigh-in or health record is due,
so you hear about it without opening the app.

## What `/api/summary` returns

```json
{
  "status": "critical",            // worst of: critical, warning, due, ok
  "critical": 1, "warning": 0,     // kittens with that weight status (warning includes "check entry")
  "needWeighing": 1,               // not weighed for more than "Weigh-in is DUE after" days, or never
  "healthDue": 1, "healthOverdue": 1,   // vaccine / dewormer / flea doses and spay/neuter due today or overdue, incl. the age-based schedule
  "careOverdue": 1,                // bottle feeds and medication doses past their next-due time
  "symptomAlerts": 0,              // kittens with a symptom logged close to a weight drop (makes the status at least "warning")
  "kittens": 3,                    // active kittens that are with you
  "atShelter": 0,                  // kittens marked "At the shelter": not checked, not in "kittens", "message" or "details"
  "message": "Dasher: Lost 12.0% since last weighing; 1 needs weighing (Cupid); Comet: FVRCP #2 overdue 2d; Cupid: Clavamox 0.5 mL overdue 25m",
  "updated": "2026-10-20T13:00:00.000Z",
  "dataBytes": 61234, "dataLarge": false,   // size of the data file; dataLarge turns true at dataWarnBytes (4 MB). Never changes status or message
  "dataWarnBytes": 4000000, "dataMaxBytes": 5000000,   // a save larger than dataMaxBytes is refused
  "details": [ { "name": "Dasher", "status": "CRITICAL", "grams": 880, "daysSinceWeighed": 1, "needsWeighing": false, "healthDue": [],
                "careDue": [ { "name": "Clavamox 0.5 mL", "kind": "med", "due": "2026-10-20T12:35:00.000Z", "minutesOverdue": 25 } ],
                "symptoms": [ "Sneezing" ] } ]   // seen in the last 24 hours; "symptomAlert" holds the warning text when there is one
}
```

Feeds and doses only count once they are overdue (the app's home screen also shows the ones due within the next
few minutes), so a bottle-feeding schedule doesn't keep the status at `due` all day. A kitten with no feeding or
medication schedule never adds anything here.

Each kitten's `healthDue` lists doses overdue or due within the "Show health reminders" window, like
`{ "name": "FVRCP #3", "due": "2026-12-24", "days": 4, "scheduled": true }`. `scheduled: true` marks a dose
from the app's age-based vaccine/deworming schedule (Settings → Vaccine & deworming schedule) rather than a
"Next due" date typed into a health record.

If the tracker can't read its data file, `status` is `critical` with `critical: 0`, `kittens: 0` and a `message` that says so,
so the alert below goes off for that too.

It uses the same limits as the app (Settings), so it always agrees with the home screen. If you set
`AUTH_USER` / `AUTH_PASS`, it needs the same password as the app.

## 1. Add the sensor

In `configuration.yaml`, or in its own file if you use packages (`packages/kitten_tracker.yaml`, which works the same).
Change the address to your server and use the host port you mapped in `docker-compose.yml`: it is the same address you
open on your phone. The default is 8085, but if another app already uses 8085 on that machine, pick a free port and use
that one here instead (check with `http://YOUR-SERVER-IP:PORT/api/summary` in a browser first):

```yaml
rest:
  - resource: http://YOUR-SERVER-IP:8085/api/summary
    scan_interval: 300            # every 5 minutes
    # Only if you turned on sign-in for each person (the key is in the app: Settings -> People -> Home Assistant key):
    # headers:
    #   Authorization: "Bearer PASTE-THE-KEY"
    # Only if you use the shared password (AUTH_USER / AUTH_PASS):
    # authentication: basic
    # username: !secret kitten_user
    # password: !secret kitten_pass
    sensor:
      - name: Kitten status
        unique_id: kitten_tracker_status
        icon: mdi:cat
        value_template: "{{ value_json.status }}"
        json_attributes: [critical, warning, needWeighing, healthDue, healthOverdue, careOverdue, kittens, message, updated, dataBytes, dataLarge]
```

Restart Home Assistant (Developer tools → YAML → Check configuration, then Restart). The first time you add a `rest:`
sensor a full restart is needed: the REST reload action does not exist until the integration has loaded once. After that,
edits to it can be applied with **Reload REST entities**. You should see
`sensor.kitten_status` with the state `ok`, `due`, `warning` or `critical`.

## 2. Add the notifications

Settings → Automations → Create → ⋮ → Edit in YAML, paste, and change `notify.mobile_app_your_phone` to your
phone's notify action (Developer tools → Actions, type `notify.mobile_app`).

```yaml
alias: Kitten weight alert
description: Tell me as soon as a kitten turns critical or a warning appears
triggers:
  - trigger: state
    entity_id: sensor.kitten_status
    to: [critical, warning]
    not_from: [unavailable, unknown]     # don't alert for the jump after a Home Assistant restart
actions:
  - action: notify.mobile_app_your_phone
    data:
      title: "🐱 Kitten {{ states('sensor.kitten_status') }}"
      message: "{{ state_attr('sensor.kitten_status', 'message') }}"
      data:
        url: http://YOUR-SERVER-IP:8085/          # tapping the notification opens the tracker
        clickAction: http://YOUR-SERVER-IP:8085/
mode: single
```

And a daily reminder (8 PM) only when something is still due. As written it also fires on nights when the status
is just `due` (for example, kittens waiting to be weighed). To get it only for warnings and critical alerts, replace the
condition with `condition: state`, `entity_id: sensor.kitten_status`, `state: [warning, critical]`:

```yaml
alias: Kitten evening reminder
triggers:
  - trigger: time
    at: "20:00:00"
conditions:
  - condition: not
    conditions:
      - condition: state
        entity_id: sensor.kitten_status
        state: [ok, unavailable, unknown]
actions:
  - action: notify.mobile_app_your_phone
    data:
      title: "🐱 Kittens: still to do today"
      message: "{{ state_attr('sensor.kitten_status', 'message') }}"
mode: single
```

Optional: a nudge when a bottle feed or medication dose is overdue. It fires when the count of overdue feeds and doses
goes up, so a second missed dose notifies again. With `scan_interval: 300` it can arrive up to 5 minutes after the due time;
lower it (for example 60) if that matters to you.

```yaml
alias: Kitten feed or medication overdue
triggers:
  - trigger: state
    entity_id: sensor.kitten_status
    attribute: careOverdue
conditions:
  - condition: template
    value_template: "{{ (trigger.to_state.attributes.careOverdue | int(0)) > (trigger.from_state.attributes.careOverdue | int(0)) }}"
actions:
  - action: notify.mobile_app_your_phone
    data:
      title: "🍼 Kitten feed / meds overdue"
      message: "{{ state_attr('sensor.kitten_status', 'message') }}"
      data:
        url: http://YOUR-SERVER-IP:8085/#care      # opens the Feeding & meds page
        clickAction: http://YOUR-SERVER-IP:8085/#care
mode: single
```

Optional: one notification when the data file gets large. The tracker keeps everything in one file and refuses a save
larger than 5 MB, so it flags the file at 4 MB (`dataLarge`), which leaves plenty of time: a few dozen kittens with daily
weights are well under 1 MB. The size shows in the app too (Settings → Backup & export). This has nothing to do with a kitten's
health, so it never changes `status` or `message` and the alerts above stay quiet. It needs `dataBytes` and `dataLarge` in the
sensor's `json_attributes` list (step 1); if you set the sensor up before they existed, add them there and run
Developer tools → YAML → **Reload REST entities**.

```yaml
alias: Kitten tracker data file is getting large
description: The tracker's data file passed 4 MB; saving stops at 5 MB
triggers:
  - trigger: state
    entity_id: sensor.kitten_status
    attribute: dataLarge
    to: true
conditions:
  - condition: template
    value_template: "{{ trigger.from_state is not none and trigger.from_state.attributes.dataLarge == false }}"   # not after a restart
actions:
  - action: notify.mobile_app_your_phone
    data:
      title: "🐱 Kitten tracker data file is getting large"
      message: "It is {{ (state_attr('sensor.kitten_status', 'dataBytes') | int(0) / 1000000) | round(1) }} MB. Saving stops at 5 MB, so plan the move to a database or archive old records."
mode: single
```

To notify more than one device (for example a phone and a watch), repeat the notify action for each one in the
`actions:` list.

## Check it

Open `http://YOUR-SERVER-IP:8085/api/summary` in a browser: you should see the JSON above. In Home
Assistant, Developer tools → States → `sensor.kitten_status` shows the same status and message.
