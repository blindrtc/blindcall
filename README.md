# BlindCall

Private video calls in the browser: camera, microphone, screen sharing and chat,
end-to-end encrypted with [blindrtc](https://github.com/blindrtc/blindrtc). A
room is a link. Whoever opened it lets people in, and nothing is kept once
everyone has left.

![Three views of a call: a shared screen, the people with their safety code, and the chat](docs/assets/preview.png)

## Status

An early version, for trying out. **Nothing has been audited: do not rely on it for
anything people's safety depends on.**

## What it does

- **Two kinds of room:** direct between up to 4 people, or through the server
  for up to 100.
- **A door:** a link only lets people knock. Whoever runs the room lets them in,
  and can remove them or let others run it too.
- **A safety code:** if everyone reads the same one, nobody sits in between.
- **Files and pictures in the chat,** sealed in the browser. Nothing is fetched
  before you ask for it, and a photo goes without where and when it was taken.
- **No accounts,** and nothing to install for whoever joins.

## Run it on your own server

```
git clone https://github.com/blindrtc/blindcall
cd blindcall
cp .env.example .env     # and fill it in
docker compose up -d
```

This opens the page on that machine only, at `http://127.0.0.1:8000`. For others
to join it needs HTTPS and one open UDP port.
[`docs/self-hosting.md`](docs/self-hosting.md) has the rest: Caddy, nginx, Traefik
or Cloudflare, how to check that it works, and what to do when it does not. You
can hand it to an AI agent as it is.

## How it fits together

| Image | What is in it |
|---|---|
| `blindcall` | The page as built files, with [`@blindrtc/sdk`](https://www.npmjs.com/package/@blindrtc/sdk) in it, and a small web server that serves them and passes `/server` and `/files` on |
| `blindcall-files` | A small service that holds shared files, sealed, until the call is over |
| `blindrtc-server` | The server of [blindrtc](https://github.com/blindrtc/blindrtc), which hands on what it cannot read |

Encryption happens in the browser, in the SDK. How it works is in blindrtc's
[SPEC.md](https://github.com/blindrtc/blindrtc/blob/main/SPEC.md).

## Changing it

Needs Node, and a server to talk to:

```
docker run --rm --network host -e BLINDRTC_LISTEN=127.0.0.1:8080 \
  ghcr.io/blindrtc/blindrtc-server:0.1.1
```

```
cd web
npm install
npm run dev          # http://127.0.0.1:5174
```

Open a room, and open its link in another tab or browser. `VITE_BLINDRTC_SERVER`
names another server than `ws://127.0.0.1:8080/`. To have files too, run
`cargo run` in `files`.

## License

Apache-2.0. See [`LICENSE`](LICENSE).
