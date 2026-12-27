# Keep the version equal to rust-toolchain.toml's.
FROM rust:1.94.1-alpine@sha256:77237dd363a0b127bb5ef532c2d64c0deb380b738e43a9c4bdac73398d6d0a08 AS build
RUN apk add --no-cache musl-dev
WORKDIR /src
COPY Cargo.toml Cargo.lock ./
COPY src src
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/src/target \
    cargo build --release --locked && cp target/release/blindcall-files /blindcall-files
RUN mkdir /files

# Nothing but the binary, which is linked statically, and where it keeps files.
FROM scratch
COPY --from=build /blindcall-files /blindcall-files
COPY --from=build --chown=65532:65532 /files /files
USER 65532:65532
ENV FILES_LISTEN=0.0.0.0:8082 FILES_DIR=/files
EXPOSE 8082
# It ends on SIGINT; as a container's first process it ignores SIGTERM.
STOPSIGNAL SIGINT
ENTRYPOINT ["/blindcall-files"]
