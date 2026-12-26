# BlindCall

Private video calls in the browser: camera, microphone, screen sharing and chat,
end-to-end encrypted with [blindrtc](https://github.com/blindrtc/blindrtc). A
room is a link. Whoever opened it lets people in, and nothing is kept once
everyone has left.

## Status

Being written, like blindrtc itself. Nothing has been audited. Do not rely on
this for anything people's safety depends on.

## Running it

Needs Node, and the `blindrtc` repository beside this one, since the SDK is not
published yet:

```
git clone https://github.com/blindrtc/blindrtc
git clone https://github.com/blindrtc/blindcall
```

Build the SDK and start the server as blindrtc's README says. Then:

```
cd blindcall/web
npm install
npm run dev          # http://127.0.0.1:5174
```

Open a room, and open its link in another tab or browser. The app uses the
server at `ws://127.0.0.1:8080/`, or the one in `VITE_BLINDRTC_SERVER`.

`npm test` runs the app in Chromium against a server it builds from the
neighbouring repository. On NixOS, run it inside `nix develop`; elsewhere, run
`npx playwright install chromium` first.

## On a server

Needs Docker, and a reverse proxy that does HTTPS: Caddy, Traefik, nginx, a
Cloudflare Tunnel, whichever you have.

```
cp .env.example .env     # and fill it in
docker compose up -d
```

Then point the proxy at `http://127.0.0.1:8000`, and open UDP 8081 for sound and
picture. [`docs/self-hosting.md`](docs/self-hosting.md) has every step and how to
check it, for you or for an AI agent that does it for you.

### Building the images

They are not published yet. Until then, with the SDK built as above:

```
docker build -t ghcr.io/blindrtc/blindrtc-server:0.1.0 ../blindrtc
docker build -t ghcr.io/blindrtc/blindcall:0.1.0 --build-context sdk=../blindrtc/web/sdk web
```

## License

Apache-2.0. See [`LICENSE`](LICENSE).
