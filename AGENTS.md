# AGENTS.md

BlindCall is an app over the blindrtc SDK. The protocol, the server and the SDK
are in the `blindrtc` repository, beside this one.

## Layout

- `web`: the app, in React. `src/call/session.ts` is all that talks to the SDK.
- `web/tests`: the browser tests. They use the app as a person would, by what is
  written on it.
- `compose.yaml`: the app on a server, from published images: `blindcall`,
  which is Caddy with the page, and `blindrtc-server`. HTTPS is left to a proxy in front.
- `docs/self-hosting.md`: for whoever runs it, and enough on its own.

## Commands, in `web`

- `npm install`, `npm run dev`, `npm run check`
- `npm test`: Chromium, against a server it builds from `blindrtc`. On NixOS,
  inside `nix develop`
- The images, until they are published, from the root and with the SDK built:
  `docker build -t ghcr.io/blindrtc/blindrtc-server:0.1.0 ../blindrtc` and
  `docker build -t ghcr.io/blindrtc/blindcall:0.1.0 --build-context
  sdk=../blindrtc/web/sdk web`
- The app uses the SDK as built: after changing it, `npm run build` in
  `blindrtc/web/sdk`, and `npm run wasm` there first if the core changed

## Code

- No protocol rule lives here. What an app needs and the SDK lacks goes into the
  SDK, and only its public interface is used.
- Names carry the meaning. Avoid comments: write one only to say why or to warn
  about a trap. Never restate the code.
- Test names are sentences that state the behaviour.
- No new dependency without a reason.

## Commits

- One line: `<type>: <subject>`, no body, no trailers.
- Do not push unless asked.
