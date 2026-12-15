# syntax=docker/dockerfile:1
# Obraz frontendu: budowanie w Node, serwowanie przez nginx bez uprawnień roota (port 8080).

FROM node:22-alpine AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.29-alpine
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
# szablon z ${TRUSTED_PROXY}, wypełniany przy starcie kontenera (trafia do conf.d)
COPY nginx/real-ip.conf.template /etc/nginx/templates/real-ip.conf.template
ENV TRUSTED_PROXY=127.0.0.1/32
COPY --from=build /src/dist /usr/share/nginx/html
EXPOSE 8080
