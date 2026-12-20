# Built from the root of the repo (see compose.prod.yaml): the lockfile is there,
# and the frontend uses the types of the backend and shared packages.
FROM node:26-alpine AS build
WORKDIR /app
RUN npm install -g pnpm@12.26.0
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/
COPY shared/package.json ./shared/
RUN pnpm install --frozen-lockfile
COPY shared ./shared
COPY backend ./backend
COPY frontend ./frontend
WORKDIR /app/frontend
RUN pnpm build

FROM nginx:alpine
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/frontend/dist /usr/share/nginx/html
EXPOSE 80
