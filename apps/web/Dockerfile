# syntax=docker/dockerfile:1
# Obraz frontendu: budowanie w Node, serwowanie przez nginx bez uprawnień roota (port 8080).
# Kontekst budowania to katalog główny repozytorium (npm workspaces: web korzysta z packages/shared),
# a Dockerfile.dockerignore obok przepuszcza tylko pliki potrzebne do zbudowania frontendu.

FROM node:22-alpine AS build
WORKDIR /src
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
COPY apps/mobile/package.json apps/mobile/
# tylko zależności webu (i wspólnego pakietu) – bez Expo i React Native
RUN npm ci --workspace web
COPY packages/shared packages/shared
COPY apps/web apps/web
RUN npm run build --workspace web

FROM nginxinc/nginx-unprivileged:1.29-alpine
COPY apps/web/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY apps/web/nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
# szablon z ${TRUSTED_PROXY}, wypełniany przy starcie kontenera (trafia do conf.d)
COPY apps/web/nginx/real-ip.conf.template /etc/nginx/templates/real-ip.conf.template
ENV TRUSTED_PROXY=127.0.0.1/32
COPY --from=build /src/apps/web/dist /usr/share/nginx/html
EXPOSE 8080
