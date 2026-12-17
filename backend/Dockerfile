FROM node:26-alpine AS base
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# The prisma CLI (a devDependency) is needed at startup to sync the schema
RUN pnpm install --frozen-lockfile

FROM base AS build
COPY tsconfig.json ./
COPY src ./src
RUN pnpm build

FROM base AS runtime
ENV NODE_ENV=production
COPY prisma.config.ts ./
COPY src/prisma ./src/prisma
COPY migrations ./migrations
COPY --from=build /app/dist ./dist
COPY docker-entrypoint.sh ./
EXPOSE 3000
CMD ["sh", "./docker-entrypoint.sh"]
