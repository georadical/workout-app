FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production NODE_NO_WARNINGS=1
# No runtime dependencies: the server uses only Node built-ins (http, sqlite).
COPY server/server.js server/store.js ./server/
COPY index.html upload.html workout.html sw.js manifest.webmanifest icon-192.png icon-512.png apple-touch-icon.png ./
# Railway: attach a volume mounted at /data (the server picks it up automatically).
CMD ["node", "server/server.js"]
