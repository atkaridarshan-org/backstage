# ────────────── Stage 1: build the app ──────────────
# Runs on the builder's own CPU architecture: the output is plain JavaScript, and emulating this step is very slow.
FROM --platform=$BUILDPLATFORM node:24-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6 AS build
USER node
WORKDIR /app

COPY --chown=node:node .yarn ./.yarn
COPY --chown=node:node .yarnrc.yml backstage.json package.json yarn.lock ./
COPY --chown=node:node packages/app/package.json packages/app/
COPY --chown=node:node packages/backend/package.json packages/backend/
# Native modules and the embedded database are only needed to run the app, not to bundle it
RUN --mount=type=cache,target=/home/node/.yarn,uid=1000,gid=1000 \
    YARN_ENABLE_SCRIPTS=false yarn install --immutable

COPY --chown=node:node . .
RUN yarn build:backend \
    && mkdir skeleton bundle \
    && tar xzf packages/backend/dist/skeleton.tar.gz -C skeleton \
    && tar xzf packages/backend/dist/bundle.tar.gz -C bundle

# ────────────── Stage 2: runtime ──────────────
FROM node:24-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6
WORKDIR /app

# MkDocs, which TechDocs runs to turn each repo's docs/ into pages
ENV PATH=/opt/mkdocs/bin:$PATH
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 python3-venv \
    && rm -rf /var/lib/apt/lists/* \
    && python3 -m venv /opt/mkdocs \
    && pip install --no-cache-dir mkdocs-techdocs-core==2.0.0 \
    && chown node:node /app

# The image's built-in unprivileged user, by number so Kubernetes can verify runAsNonRoot
USER 1000

COPY --chown=node:node .yarn ./.yarn
COPY --chown=node:node .yarnrc.yml backstage.json yarn.lock ./
COPY --from=build --chown=node:node /app/skeleton/ ./
COPY --chown=node:node package.json ./
RUN --mount=type=cache,target=/home/node/.yarn,uid=1000,gid=1000 \
    yarn workspaces focus --all --production

COPY --from=build --chown=node:node /app/bundle/ ./
COPY --chown=node:node app-config.yaml app-config.production.yaml app-config.separate-prod.yaml ./

# Release version, passed by the platform CI (see ci-workflows: APP_VERSION contract)
ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION \
    NODE_ENV=production \
    BACKSTAGE_ENV=production

EXPOSE 7007
# Loads app-config.yaml, then app-config.<name>.yaml for every name in BACKSTAGE_ENV
CMD ["node", "packages/backend"]
