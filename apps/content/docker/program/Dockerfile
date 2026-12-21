# syntax=docker/dockerfile:1
#
# Content Browser: the browser program on the live server, as its own Coolify
# app beside Content Web and Content Worker (task Features/12; Tyler, 14 and
# 20 Dec 2026). It opens, drives and closes the profile browsers, serves their
# windows at content.barelycompany.com/browser-window/, builds the browser
# image from docker/browser/, and keeps the server's browsers tidy.
# `workspace/docs/browser/isolated-sessions.md` says how.
#
# Built from the REPO ROOT, like the shell's Dockerfile:
#
#   docker build -f apps/content/docker/program/Dockerfile -t content-browser-program .
#
# **Why Content has a Dockerfile of its own.** The shell's root Dockerfile
# builds a website and a worker for every app, and its worker stage neither
# builds this program nor runs it. Changing it would change every app's
# deploy. The stages below copy its first three on purpose, cache mount
# included; if the shell's change, read this beside them.
#
# **Root, on purpose.** The program talks to the server's Docker through its
# socket, which Coolify mounts in (a Host File Mount of /var/run/docker.sock).
# Anything that can use that socket can already do anything on the server, so
# a separate user inside this container would protect nothing.
#
# Every value is supplied at run time, never baked in.

ARG NODE_IMAGE=node:24-alpine

FROM ${NODE_IMAGE} AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable pnpm
RUN apk add --no-cache libc6-compat
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/content/package.json ./apps/content/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --config.node-linker=hoisted --store-dir=/pnpm/store --filter content...

FROM base AS prod-deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/content/package.json ./apps/content/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --prod --config.node-linker=hoisted --store-dir=/pnpm/store --filter content...

FROM deps AS build
COPY package.json pnpm-workspace.yaml local-apps.json ./
COPY apps/content/ ./apps/content/
RUN pnpm --filter content build:social-browser

# --- The program, as it runs ---
FROM base AS program
ENV NODE_ENV=production

# Docker's own command and BuildKit, to build the browser image on the server.
RUN apk add --no-cache docker-cli docker-cli-buildx

COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/apps/content/package.json ./apps/content/package.json
COPY --from=build /app/apps/content/worker/dist ./apps/content/worker/dist
# What the browser image is built from. Its files name the image, so a deploy
# that changed none of them builds nothing.
COPY apps/content/docker/browser ./apps/content/docker/browser

WORKDIR /app/apps/content
ENV PROMO_BROWSER_BUILD_CONTEXT=/app/apps/content/docker/browser
ENV PROMO_BROWSER_WINDOW_PORT=3000
EXPOSE 3000

# Healthy means the window's server answers and the database behind it does.
# A short start: the program serves at once and builds the image in the
# background, which the window says.
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=8 \
  CMD node -e "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "worker/dist/social-browser.mjs"]
