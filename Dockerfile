FROM node:24.22.3-bookworm-slim AS base

COPY --from=node:24.22.3-bookworm \
    /etc/ssl/certs/ca-certificates.crt \
    /etc/ssl/certs/ca-certificates.crt

RUN sed -i \
    -e 's|http://deb.debian.org|https://mirror.sg.gs|g' \
    -e 's|http://security.debian.org|https://mirror.sg.gs|g' \
    /etc/apt/sources.list.d/debian.sources \
    && apt-get -o Acquire::Retries=3 -o Acquire::https::Timeout=30 \
        -o APT::Update::Error-Mode=any update \
    && apt-get -o Acquire::Retries=3 -o Acquire::https::Timeout=30 \
        install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

FROM base AS build
RUN npm install --global pnpm@11.25.0 && npm cache clean --force
COPY . .
RUN pnpm install --frozen-lockfile --store-dir /tmp/pnpm-store \
    && pnpm build \
    && mkdir /release \
    && mv node_modules dist prisma /release/ \
    && rm -rf /tmp/pnpm-store /root/.cache/pnpm

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=build --chown=node:node /release/ ./
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
