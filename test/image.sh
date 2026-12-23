#!/bin/sh
# Start a built image and check that it really works: sh test/image.sh IMAGE
# The other tests run the code from the repo, so they can't see a file that the Dockerfile forgot to copy.
set -eu
name="kitten-tracker-try-$$"
trap 'docker rm -fv "$name" >/dev/null 2>&1 || true' EXIT
fail() { echo "FAILED: $1"; docker logs "$name" 2>&1 | sed 's/Setup code.*/Setup code (hidden)/' || true; exit 1; }
docker run -d --name "$name" "$1" >/dev/null
# Requests are made inside the container (busybox wget), so no port has to be free on this machine.
get() { docker exec "$name" wget -q -O - "http://127.0.0.1:3000$1"; }
i=0
until [ "$(get /healthz 2>/dev/null)" = ok ]; do i=$((i + 1)); [ $i -lt 30 ] || fail "the server did not start"; sleep 1; done
page=$(get /) || fail "the page did not open"
for f in $(echo "$page" | grep -oE '(src|href)="[^"#:]+\.[a-z]+"' | cut -d'"' -f2 | sed 's|^/||'); do get "/$f" >/dev/null || fail "$f is missing"; done
get /public | grep -q 'Foster kittens' || fail "the public page did not open"
docker exec "$name" node -e '
  const u = "http://127.0.0.1:3000/api/", ok = (x, m) => { if (!x) { console.error(m); process.exit(1); } };
  (async () => {
    const r = await fetch(u + "data", { method: "PUT", body: JSON.stringify({ set: {}, kittens: [{ id: "a", name: "Ash", w: [] }] }) });
    ok(r.status === 200, "save answered " + r.status);
    const s = await (await fetch(u + "summary")).json();
    ok(s.kittens === 1 && s.status === "due", "summary was " + JSON.stringify(s));
  })();' || fail "saving and reading data"
docker exec "$name" test -s /data/kittens.json || fail "the data was not written to /data"
echo "The image works."
