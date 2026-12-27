# AGENTS.md

BlindCall is an app over `@blindrtc/sdk`. The protocol, the server and the SDK are
in the [`blindrtc`](https://github.com/blindrtc/blindrtc) repository.

## Layout

- `web`: the app, in React. `src/call/session.ts` is all that talks to the SDK.
- `web/tests`: the browser tests. They use the app as a person would, by what is
  written on it.
- `files`: the service for shared files, in Rust. It takes nothing from `web`, and
  learns neither names nor keys. `web/src/call/files.ts` is the other end.
- `compose.yaml`: the app on a server, from published images: `blindcall`,
  which is Caddy with the page, `blindcall-files` and `blindrtc-server`. HTTPS is
  left to a proxy in front.
- `docs/self-hosting.md`: for whoever runs it, and enough on its own.

## Commands, in `web`

- `npm install`, `npm run dev`, `npm run check`
- `npm test`: Chromium, against the published server's image and one built from
  `files`, so it needs Docker.
  Run `npx playwright install chromium` once; on NixOS, use `nix develop` instead
- To try an SDK that is not released: `npm install --no-save` with the path of
  `web/sdk` in a clone of `blindrtc`, where it is built
- A new version of the SDK goes into `web/package.json`; of the server, into
  `compose.yaml`, `README.md` and `web/playwright.config.ts`
- CI runs the check and the tests on `main` and on pull requests, in Playwright's
  Chromium and in the current Chrome: `npm run test:chrome`, for whoever has it

In `files`: `cargo test`, `cargo clippy --all-targets`, `cargo fmt --check`.

## Releases

1. Put the new version into `web/package.json` (with `npm install`, for the lock
   file) and into both `blindcall` images in `compose.yaml`. Only a release changes
   it, not every commit. Fixes and small additions raise the last number.
2. Commit `build: release x.y.z` and push. Once CI is green, tag it `vx.y.z` and
   push the tag, which publishes both images.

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
