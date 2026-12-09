FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY index.html workout.html sw.js manifest.webmanifest icon-192.png icon-512.png apple-touch-icon.png /srv/
