FROM node:26-alpine AS builder

ARG NODE_HOST=https://www.mywebsite.com
ARG NODE_PORT=3002

ENV NODE_ENV=production
ENV NODE_PORT=$NODE_PORT
ENV NODE_HOST=$NODE_HOST
ENV PATH=/home/node/.npm-global/bin:$PATH
ENV NPM_CONFIG_PREFIX=/home/node/.npm-global

RUN mkdir -p /app
ADD . /app

WORKDIR /app

RUN mkdir /home/node/.npm-global
RUN npm install -g npm@12.0.2
# `npm ci` and not `npm install`: the image must install EXACTLY the tree described by
# package-lock.json. With `npm install`, resolution was redone inside the semver ranges and froze
# according to the Docker layer cache, so the lockfile audited by Dependabot and CI was not what
# shipped to production. `npm ci` also fails when the lockfile and package.json diverge instead of
# diverging silently. `--include=dev` is required: NODE_ENV=production above would otherwise skip
# the devDependencies that `npm run build` needs. See e-xode/ops#9.
RUN npm ci --include=dev
RUN npm run build

# ----------------------------------------

FROM node:26-slim AS runner

ARG NODE_HOST=https://www.mywebsite.com
ARG NODE_PORT=3002

ENV NODE_ENV=production
ENV NODE_PORT=$NODE_PORT
ENV NODE_HOST=$NODE_HOST
ENV PATH=/home/node/.npm-global/bin:$PATH
ENV NPM_CONFIG_PREFIX=/home/node/.npm-global

RUN apt-get update && apt-get install -y --no-install-recommends \
    supervisor \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
RUN chown node:node /app

# Only copy what is needed for production
COPY --from=builder --chown=node:node /app/dist ./dist
COPY --from=builder --chown=node:node /app/server.js ./server.js
COPY --from=builder --chown=node:node /app/src/shared ./src/shared
COPY --from=builder --chown=node:node /app/src/api ./src/api
COPY --from=builder --chown=node:node /app/src/translate ./src/translate
COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/package-lock.json ./package-lock.json
COPY --from=builder --chown=node:node /app/public ./public
COPY ./docker/build/config/supervisord.conf /etc/supervisor/conf.d/supervisord.conf

# Run as the built-in non-root `node` user (UID/GID 1000), which owns /app from the start: a later
# `chown -R` would store every file a second time. Runtime writes go to the bind-mounted /app/logs +
# /app/public, which must be 1000:1000 on the host.
USER node

# The npm cache is removed in the same layer.
RUN npm ci --omit=dev && rm -rf /home/node/.npm

EXPOSE $NODE_PORT

# Container health follows the readiness route: 200 once the server listens, 503 while it starts
# or shuts down. Node's built-in fetch keeps the image free of curl/wget.
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:' + process.env.NODE_PORT + '/healthz').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]

CMD ["/usr/bin/supervisord", "-c", "/etc/supervisor/conf.d/supervisord.conf"]
