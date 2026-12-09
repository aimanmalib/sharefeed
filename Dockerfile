# Sharefeed demo site (P6, ADR 0009): static pages from apps/web served by nginx. Built by deploy/deploy.sh from a clean
# `git archive` of HEAD through ~/bin/bina-imej.sh. Stage 1 builds the site and its security headers; stage 2 is nginx only.
FROM node:22-alpine AS build
WORKDIR /app
RUN npm install -g pnpm@12.9.1 --no-audit --no-fund
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY packages/sdk/package.json packages/sdk/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --filter @sharefeed/web...
COPY . .
RUN pnpm --filter @sharefeed/web build \
  && node scripts/site/headers.mjs apps/web/dist /app/headers.conf

FROM nginx:alpine
COPY deploy/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/headers.conf /etc/nginx/sharefeed/headers.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/healthz >/dev/null || exit 1
