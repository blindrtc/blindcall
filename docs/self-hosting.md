# BlindCall on your own server

Everything it takes, for a person or for an AI agent doing it for one.

## What runs

| Part | What it does | Where it listens |
|---|---|---|
| `blindcall` | Serves the page, and passes `/server` on to `blindrtc-server` | `127.0.0.1:8000`, plain HTTP |
| `blindrtc-server` | Hands on encrypted messages, sound and picture | UDP 8081, open to the internet |
| Your reverse proxy | HTTPS for the page | TCP 443 |

Nothing is stored: there is no database and no volume to back up.

## What you need

- A Linux machine with Docker and its Compose plugin.
- A name for the page, such as `call.example.org`, that leads to your proxy.
- A name or IP address that leads **straight** to the machine, for sound and
  picture, such as `media.example.org`. Behind Cloudflare this has to be a
  record of its own, DNS only (the grey cloud), as its proxy carries no UDP. If
  nothing stands in front of the machine, the page's name will do.
- A reverse proxy that does HTTPS: Caddy, Traefik, nginx, a Cloudflare Tunnel.
  It is not optional: browsers give a camera only to a page served over HTTPS.
  If you have none, step 4 has one command that starts one.

## Steps

1. Get the files and fill in the settings. `.env.example` says what each is.

   ```
   git clone https://github.com/blindrtc/blindcall
   cd blindcall
   cp .env.example .env
   ```

2. Start it.

   ```
   docker compose up -d
   ```

   `docker compose logs blindrtc-server` should show `listening on` and, after
   `media on udp`, the public IP address of the machine. The name in
   `MEDIA_HOST` is looked up once, when the server starts.

3. Open UDP 8081 in the machine's firewall and in the hosting company's, if it
   has one.

4. Give the page HTTPS, in one of two ways.

   **You have no proxy yet.** This starts Caddy, which gets a certificate and
   renews it by itself. Put in the page's name, and open TCP 80 and 443:

   ```
   docker run -d --name caddy --restart unless-stopped \
     --network blindcall_default -p 80:80 -p 443:443 -v caddy:/data \
     caddy:2-alpine caddy reverse-proxy --from call.example.org --to blindcall:8000
   ```

   **You have one.** Point it at `http://127.0.0.1:8000`. If it runs in a
   container itself, put it on this project's network, `blindcall_default`, and
   point it at `http://blindcall:8000`. It has to pass WebSockets on. Most do by
   themselves; nginx has to be told:

   ```
   location / {
       proxy_pass http://127.0.0.1:8000;
       proxy_http_version 1.1;
       proxy_set_header Upgrade $http_upgrade;
       proxy_set_header Connection "upgrade";
   }
   ```

5. Try it: open a room of the kind **Through the server**, and join it from a
   phone on mobile data with both cameras on. This uses every part.

## Traefik

Traefik in a container finds the page by labels. Put this into
`compose.override.yaml`, which Compose reads by itself, with the page's name and
the names of your own network, entry point and certificate resolver:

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

Only `blindcall` has to share a network with Traefik. It reaches
`blindrtc-server` over the project's own network, `default`.

## Docker Swarm

`docker stack deploy` reads `compose.yaml` differently, so change a copy of it:

- **Take out the `ports` of `blindcall`.** A swarm ignores the `127.0.0.1` and
  would open the page to the internet without HTTPS. Put `blindcall` on your
  proxy's network instead. For Traefik, the labels above go under `deploy`.
- **Publish UDP 8081 with `mode: host`.** Otherwise the swarm hides people's own
  addresses from the server, which it needs to connect them:

  ```yaml
  ports:
    - { target: 8081, published: 8081, protocol: udp, mode: host }
  ```

- **Keep `blindrtc-server` at one replica, on the machine `MEDIA_HOST` leads to**
  (`deploy.placement.constraints`). Its rooms are in its memory.
- **Set `MEDIA_HOST` and `CREATE_PASSWORD` in the shell**, as a stack does not read
  `.env`.

## When something does not work

| What you see | Look at |
|---|---|
| The camera and microphone cannot be turned on | The page is not served over HTTPS |
| It stays at connecting to the server | The proxy does not pass WebSockets on |
| People are in the room but there is no sound or picture | UDP 8081 is closed, or `MEDIA_HOST` leads to a proxy instead of the machine |
| "Direct" rooms fail between some networks, "Through the server" works | Expected: some networks let no two people connect directly |
| `blindrtc-server` keeps restarting | `docker compose logs blindrtc-server` says which setting it refuses |

## Good to know

- **Updating:** `git pull`, then `docker compose up -d`. This ends the calls that
  are going on.
- **Who can listen in:** the server cannot. But whoever can change the page can,
  so that is you, and whoever does HTTPS for you, such as Cloudflare.
- **What the server sees:** who is connected from which IP address, in which
  room, and how much they send. It writes none of it down. Your proxy may: its
  access log is yours to turn off.
- **What keeps the page safe:** neither container runs as root, and the page's
  files belong to root. `ports` opens the page to this machine only, as it is
  plain HTTP there. Leave that `127.0.0.1` in.
- **`arp_ignore`:** a container takes this over from its machine, where a VPN such
  as Mullvad can set it to 2. A browser on that same machine then cannot reach
  the media port, so `compose.yaml` sets it back.
- **Turning people away:** without `CREATE_PASSWORD` anyone who finds the page
  can open rooms on your machine.
