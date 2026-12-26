# BlindCall

Private video calls in the browser: camera, microphone, screen sharing and chat,
end-to-end encrypted with [blindrtc](https://github.com/blindrtc/blindrtc). A
room is a link. Whoever opened it lets people in, and nothing is kept once
everyone has left.

## Status

Being written, like blindrtc itself. Nothing has been audited. Do not rely on
this for anything people's safety depends on.

## On your own server

Needs Docker, and a reverse proxy that does HTTPS: Caddy, Traefik, nginx, a
Cloudflare Tunnel, whichever you have.

```
git clone https://github.com/blindrtc/blindcall
cd blindcall
cp .env.example .env     # and fill it in
docker compose up -d
```

Then point the proxy at `http://127.0.0.1:8000`, and open UDP 8081 for sound and
picture. [`docs/self-hosting.md`](docs/self-hosting.md) has every step and how to
check it, for you or for an AI agent that does it for you. It also has one
command that gives you HTTPS if you have no proxy.

## How it fits together

| Image | What is in it |
|---|---|
| `blindcall` | The page as built files, with [`@blindrtc/sdk`](https://www.npmjs.com/package/@blindrtc/sdk) in it, and a small web server that serves them and passes `/server` on |
| `blindrtc-server` | The server of [blindrtc](https://github.com/blindrtc/blindrtc), which hands on what it cannot read |

Encryption happens in the browser, in the SDK. How it works is in blindrtc's
[SPEC.md](https://github.com/blindrtc/blindrtc/blob/main/SPEC.md).

## Changing it

Needs Node, and a server to talk to:

```
docker run --rm --network host -e BLINDRTC_LISTEN=127.0.0.1:8080 \
  ghcr.io/blindrtc/blindrtc-server:0.1.0
```

```
cd web
npm install
npm run dev          # http://127.0.0.1:5174
```

Open a room, and open its link in another tab or browser. `VITE_BLINDRTC_SERVER`
names another server than `ws://127.0.0.1:8080/`.

## License

Apache-2.0. See [`LICENSE`](LICENSE).
