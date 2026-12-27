# BlindCall on your own server

For a person, or for an AI agent doing it for one.

1. [How it works](#how-it-works)
2. [Before you start](#before-you-start)
3. [Install](#install)
4. [HTTPS](#https): [no proxy yet](#no-proxy-yet), [Caddy](#caddy),
   [nginx](#nginx), [Traefik](#traefik), [Cloudflare](#cloudflare)
5. [Check that it works](#check-that-it-works)
6. [Files](#files)
7. [Update and remove](#update-and-remove)
8. [When something does not work](#when-something-does-not-work)
9. [Docker Swarm](#docker-swarm)
10. [Privacy and security](#privacy-and-security)

## How it works

```
browser ── HTTPS, TCP 443 ──> your reverse proxy ──> blindcall ──> blindrtc-server
                                                              └──> blindcall-files
browser ── sound and picture, UDP 8081 ─────────────────────────> blindrtc-server
```

- **`blindcall`** serves the page, and passes `/server` and `/files` on to the other
  two. Your proxy needs only this one address.
- **`blindrtc-server`** hands on encrypted messages, sound and picture. It cannot
  read them.
- **`blindcall-files`** holds the files shared in the chat, which it cannot read
  either. See [Files](#files).
- **Your reverse proxy** does HTTPS. Browsers give a camera only to a page served
  over HTTPS, so there is no way around it.

There is no database and nothing to back up.

## Before you start

You need a Linux machine with Docker and its Compose plugin, and two names:

| Name | Leads to | For |
|---|---|---|
| `call.example.org` | Your reverse proxy | The page |
| `media.example.org` | **Straight** to the machine | Sound and picture |

If nothing such as Cloudflare stands in front of the machine, one name does for
both. An IP address does for the second.

These ports have to be open, in the machine's firewall and in the hosting
company's if it has one:

| Port | For |
|---|---|
| TCP 80 and 443 | The reverse proxy |
| UDP 8081 | Sound and picture, which no reverse proxy carries |

## Install

```
git clone https://github.com/blindrtc/blindcall
cd blindcall
cp .env.example .env
```

Fill in `.env`:

| Setting | What it is |
|---|---|
| `MEDIA_HOST` | The name or IP address that leads straight to the machine |
| `CREATE_PASSWORD` | What opening a room takes, at least 12 characters. `openssl rand -hex 24` makes one. Left empty, anyone who finds the page can open rooms on your machine. Joining a room takes only its link |

Start it:

```
docker compose up -d
```

The page is now at `http://127.0.0.1:8000`, on this machine only.

## HTTPS

Take the one that fits. Some need a file `compose.override.yaml` beside
`compose.yaml`: Compose reads it by itself, and updates leave it alone. Run
`docker compose up -d` again after writing it.

### No proxy yet

This adds Caddy, which gets a certificate and renews it by itself. In
`compose.override.yaml`, with your page's name:

```yaml
services:
  caddy:
    image: caddy:2-alpine
    restart: unless-stopped
    command: caddy reverse-proxy --from call.example.org --to blindcall:8000
    ports: ["80:80", "443:443"]
    volumes: ["caddy:/data"]

volumes:
  caddy:
```

### Caddy

In your `Caddyfile`:

```
call.example.org {
    reverse_proxy 127.0.0.1:8000
}
```

### nginx

nginx passes WebSockets on, and files larger than 1 MB, only when told to.
`certbot --nginx` can add the certificate to this:

```nginx
server {
    listen 80;
    server_name call.example.org;
    client_max_body_size 100m;

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
```

### Traefik

In `compose.override.yaml`, with your page's name and the names of your own
network, entry point and certificate resolver:

```yaml
services:
  blindcall:
    ports: !reset []
    networks: [default, traefik]
    labels:
      traefik.enable: "true"
      traefik.docker.network: traefik
      traefik.http.routers.blindcall.rule: Host(`call.example.org`)
      traefik.http.routers.blindcall.entrypoints: websecure
      traefik.http.routers.blindcall.tls.certresolver: letsencrypt
      traefik.http.services.blindcall.loadbalancer.server.port: "8000"

networks:
  traefik:
    external: true
```

Only `blindcall` shares a network with Traefik. It reaches `blindrtc-server` over
the project's own.

### Cloudflare

- **A tunnel:** point it at `http://127.0.0.1:8000`. You need no other proxy, and
  TCP 80 and 443 can stay closed.
- **Its proxy** (the orange cloud) in front of one of the above: set SSL/TLS to
  **Full (strict)**.

Either way, `media.example.org` has to be a record of its own that is **DNS only**
(the grey cloud).

### A proxy in a container

Inside a container, `127.0.0.1` is the container itself. Put the proxy on the
network `blindcall_default`, and point it at `http://blindcall:8000` instead.

## Check that it works

1. `docker compose ps` shows every service as `Up`.
2. `docker compose logs blindrtc-server` says `media on udp` and then the public
   IP address of the machine.
3. `curl -I https://call.example.org` answers `200`.
4. Open a room of the kind **Through the server**, and join it from a phone on
   mobile data, with both cameras on. This uses every part.

## Files

Only people with the link of a room that is open can upload. A file goes a few
minutes after its room closes, and after a day at most. All of them go when
`blindcall-files` restarts.

These settings go under its `environment` in `compose.override.yaml`:

| Setting | What it is | Default |
|---|---|---|
| `FILES_MAX_MB` | How large one file may be | 100 |
| `FILES_ROOM_MB` | How much one room may keep | 500 |
| `FILES_TOTAL_MB` | How much all rooms may keep, on the machine's disk | 2000 |
| `FILES_HOURS` | How long a file is kept at most | 24 |

A larger `FILES_MAX_MB` needs a proxy that lets it through: Cloudflare's free plan
stops at 100 MB. To do without files, take `blindcall-files` out of
`compose.yaml`: the page then has no button for them.

## Update and remove

```
git pull && docker compose up -d     # ends the calls that are going on
docker compose down                  # stops it and removes its containers
```

The server looks `MEDIA_HOST` up once, when it starts. If the machine's address
changes, run `docker compose restart blindrtc-server`.

## When something does not work

| What you see | What to look at |
|---|---|
| Camera and microphone cannot be turned on | The page is not served over HTTPS |
| It stays at "Connecting to the server…" | The proxy does not pass WebSockets on |
| People are in the room, without sound or picture | UDP 8081 is closed, or `MEDIA_HOST` leads to a proxy instead of the machine |
| "Direct" rooms fail for some people | Some networks let no two people connect directly. Use "Through the server" |
| Small files are sent, larger ones are not | The proxy's own limit, such as nginx's `client_max_body_size` |
| `blindrtc-server` keeps restarting | Its log says which setting it refuses |

## Docker Swarm

`docker stack deploy` reads `compose.yaml` differently, so change a copy of it:

- **Take out `ports` of `blindcall`.** A swarm ignores the `127.0.0.1` in it, and
  would open the page to the internet without HTTPS. Put `blindcall` on your
  proxy's network instead. Traefik's labels go under `deploy`.
- **Publish UDP 8081 with `mode: host`.** Otherwise the server does not see
  people's own addresses, which it needs to connect them:

  ```yaml
  ports:
    - { target: 8081, published: 8081, protocol: udp, mode: host }
  ```

- **Run one `blindrtc-server`**, on the machine that `MEDIA_HOST` leads to: set
  `deploy.placement.constraints`. Its rooms are in its memory.
- **Set `MEDIA_HOST` and `CREATE_PASSWORD` in the shell.** A stack does not read
  `.env`.

## Privacy and security

- **Who can listen in.** Not the server. But whoever can change the page can: you,
  and whoever does HTTPS for you, such as Cloudflare.
- **What the server sees.** Who is connected from which IP address, in which room,
  and how much they send. It writes none of it down. Your proxy might: its access
  log is yours to turn off.
- **What people see of each other.** In a "Direct" room, each other's IP address.
- **What `blindcall-files` sees.** How large each file is, when it came and for which
  room. Its name, its kind and its key go through the chat.
- **What a file tells by itself.** JPEG photos lose their place, date and camera
  before they are sent. Videos and other files go as they are.
- **The containers.** None runs as root, and `blindcall` cannot change its own
  page. Leave the `127.0.0.1` in its `ports`: without it, the page is open to the
  internet without HTTPS.
