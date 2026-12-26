FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS build
WORKDIR /blindcall/web
COPY package.json package-lock.json ./
# The SDK, as built in the repository beside this one, until it is on npm.
COPY --from=sdk package.json /blindrtc/web/sdk/
COPY --from=sdk dist /blindrtc/web/sdk/dist
COPY --from=sdk wasm /blindrtc/web/sdk/wasm
RUN npm ci
COPY index.html tsconfig.json vite.config.ts ./
COPY public public
COPY src src
RUN npm run build

FROM caddy:2-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /blindcall/web/dist /srv
# Not root, so that nobody who gets in can change the page.
USER 65532:65532
EXPOSE 8000
