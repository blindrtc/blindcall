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
server in `VITE_BLINDRTC_SERVER`, `ws://127.0.0.1:8080/` by default, read when it
is built or started.

`npm test` runs the app in Chromium against a server it builds from the
neighbouring repository. On NixOS, run it inside `nix develop`; elsewhere, run
`npx playwright install chromium` first.

## On a server

`npm run build` writes the page to `web/dist`. Browsers give a camera only to a
page served over HTTPS, and whoever can change the page can listen in: serve it
as read-only files, apart from everything else.

## License

Apache-2.0. See [`LICENSE`](LICENSE).
