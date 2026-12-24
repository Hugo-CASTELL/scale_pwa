# Built from the root of the repo (see compose.prod.yaml): the lockfile is there,
# and the backend needs the shared package.
FROM node:26-alpine AS base
WORKDIR /app
RUN npm install -g pnpm@12.26.0
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
COPY backend/package.json ./backend/
COPY shared/package.json ./shared/
# The prisma CLI (a devDependency) is needed at startup to sync the schema
RUN pnpm install --frozen-lockfile --filter @scale/backend...
# Not compiled: Node runs its TypeScript directly
COPY shared ./shared
WORKDIR /app/backend

FROM base AS build
COPY backend/tsconfig.json ./
COPY backend/src ./src
RUN pnpm build

FROM base AS runtime
ENV NODE_ENV=production
COPY backend/prisma.config.ts ./
COPY backend/src/prisma ./src/prisma
COPY backend/migrations ./migrations
COPY --from=build /app/backend/dist ./dist
COPY backend/docker-entrypoint.sh backend/crontab ./
EXPOSE 3000
CMD ["sh", "./docker-entrypoint.sh"]
