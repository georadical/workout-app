# 1) Build the Svelte app
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY vite.config.ts svelte.config.mjs tsconfig.json ./
COPY web ./web
RUN npm run build

# 2) Runtime: Node server, no runtime dependencies (node:http + node:sqlite)
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production NODE_NO_WARNINGS=1
COPY server/server.js server/store.js server/mcp.js ./server/
COPY --from=build /app/dist ./dist
# Railway: attach a volume mounted at /data (the server picks it up automatically).
CMD ["node", "server/server.js"]
