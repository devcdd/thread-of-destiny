# 빌드 맥락: 저장소 루트(pnpm workspace가 루트 lockfile을 읽는다)
FROM node:24-alpine AS build
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
RUN pnpm install --filter web --frozen-lockfile
COPY apps/web apps/web
# VITE_* 값은 빌드할 때 번들에 박힌다.
ARG VITE_APPLE_SERVICE_ID
ARG VITE_APPLE_REDIRECT_URI
ARG VITE_KAKAO_JAVASCRIPT_KEY
ENV VITE_APPLE_SERVICE_ID=$VITE_APPLE_SERVICE_ID VITE_APPLE_REDIRECT_URI=$VITE_APPLE_REDIRECT_URI VITE_KAKAO_JAVASCRIPT_KEY=$VITE_KAKAO_JAVASCRIPT_KEY
RUN pnpm --filter web build

FROM nginx:alpine
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 80
