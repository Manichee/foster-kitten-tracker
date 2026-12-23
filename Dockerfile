FROM node:24-alpine
# The app uses only Node built-ins (fs, http, path), so drop npm/corepack: every HIGH/CRITICAL
# CVE Trivy found (2026-12-11) was in npm's bundled deps. Also apply Alpine security updates.
RUN apk upgrade --no-cache \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /opt/yarn* /usr/local/bin/yarn /usr/local/bin/yarnpkg
WORKDIR /app
COPY server.js auth.js public-page.js calendar.js ./
COPY public ./public
ENV PORT=3000 DATA_DIR=/data
# Runs as root inside the container so a bind-mounted ./data folder is always writable.
# (No network dependencies; the app only listens on one port.)
VOLUME /data
EXPOSE 3000
# Lets Docker/Portainer show the container as healthy or unhealthy (busybox wget; /healthz needs no login).
HEALTHCHECK --interval=60s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/healthz || exit 1
CMD ["node", "server.js"]
