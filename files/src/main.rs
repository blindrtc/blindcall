//! Holds the files that people in a call share, for as long as the call lasts.
//! What it gets is encrypted, and it learns neither names nor keys.

mod store;
#[cfg(test)]
mod tests;

use axum::Router;
use axum::body::{Body, Bytes};
use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode, header};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use futures_util::{StreamExt, stream};
use std::path::PathBuf;
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, Instant};
use store::{Limits, Refusal, RoomId, Store};
use tokio::fs::File;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::time::timeout;

const SETTINGS: &str = "\
Settings, all optional:
  FILES_LISTEN    address to listen on (default 127.0.0.1:8082)
  FILES_SERVER    where blindrtc-server is, as name:port (default 127.0.0.1:8080)
  FILES_DIR       where to keep the files (default files, in this directory)
  FILES_MAX_MB    how large one file may be (default 100)
  FILES_ROOM_MB   how much one room may keep (default 500)
  FILES_TOTAL_MB  how much all rooms may keep (default 2000)
  FILES_HOURS     how long a file is kept at most (default 24)";

const SILENT_FOR: Duration = Duration::from_secs(60);
const SERVER_ANSWERS_IN: Duration = Duration::from_secs(5);
const SWEEP_EVERY: Duration = Duration::from_secs(60);
const CHUNK: usize = 64 << 10;

#[derive(Clone)]
struct Service {
    store: Arc<Mutex<Store>>,
    server: Arc<str>,
}

impl Service {
    fn store(&self) -> MutexGuard<'_, Store> {
        self.store.lock().unwrap()
    }
}

#[tokio::main]
async fn main() -> Result<(), String> {
    if std::env::args().len() > 1 {
        println!("blindcall-files: the files of a call.\n\n{SETTINGS}");
        return Ok(());
    }
    let setting = |name: &str, default: &str| std::env::var(name).unwrap_or(default.to_owned());
    let number = |name: &str, default: u64| match std::env::var(name) {
        Ok(text) => text.parse().map_err(|_| format!("{name} is not a number")),
        Err(_) => Ok(default),
    };
    let megabytes = |name, default| Ok::<_, String>(number(name, default)? * 1_000_000);
    let limits = Limits {
        file: megabytes("FILES_MAX_MB", 100)?,
        room: megabytes("FILES_ROOM_MB", 500)?,
        total: megabytes("FILES_TOTAL_MB", 2000)?,
        kept: Duration::from_secs(number("FILES_HOURS", 24)? * 3600),
    };
    let directory = PathBuf::from(setting("FILES_DIR", "files"));
    let store = Store::new(directory, limits).map_err(|error| format!("FILES_DIR: {error}"))?;
    let service = Service {
        store: Arc::new(Mutex::new(store)),
        server: setting("FILES_SERVER", "127.0.0.1:8080").into(),
    };
    let listen = setting("FILES_LISTEN", "127.0.0.1:8082");
    let listener = TcpListener::bind(&listen).await;
    let listener = listener.map_err(|error| format!("{listen}: {error}"))?;
    eprintln!("blindcall-files: listening on http://{listen}");

    let sweeping = service.clone();
    tokio::spawn(async move {
        loop {
            tokio::time::sleep(SWEEP_EVERY).await;
            sweep(&sweeping, Instant::now()).await;
        }
    });
    tokio::select! {
        ended = axum::serve(listener, router(service)) => ended.map_err(|error| error.to_string()),
        _ = tokio::signal::ctrl_c() => Ok(()),
    }
}

fn router(service: Service) -> Router {
    Router::new()
        .route("/files", get(limit).post(upload))
        .route("/files/{id}", get(download))
        .with_state(service)
}

/// How many bytes a file may have.
async fn limit(State(service): State<Service>) -> String {
    service.store().limits.file.to_string()
}

async fn upload(State(service): State<Service>, headers: HeaderMap, body: Body) -> Response {
    let text = |name| headers.get(name)?.to_str().ok();
    let room = text("room-id").and_then(|id| RoomId::from_str_radix(id, 16).ok());
    let Some(bytes) = text("content-length").and_then(|length| length.parse().ok()) else {
        return StatusCode::LENGTH_REQUIRED.into_response();
    };
    match room {
        Some(room) if is_open(&service.server, room).await == Some(true) => {
            keep(&service, room, bytes, body).await.into_response()
        }
        _ => StatusCode::FORBIDDEN.into_response(),
    }
}

/// Lets go of the place and of what came, unless all of it did.
struct Upload<'a> {
    service: &'a Service,
    id: String,
    complete: bool,
}

impl Drop for Upload<'_> {
    fn drop(&mut self) {
        if !self.complete {
            self.service.store().remove(&self.id);
        }
    }
}

async fn keep(
    service: &Service,
    room: RoomId,
    bytes: u64,
    body: Body,
) -> Result<(StatusCode, String), StatusCode> {
    let reserved = service.store().reserve(room, bytes);
    let mut upload = Upload {
        service,
        id: reserved.map_err(|refusal| match refusal {
            Refusal::TooLarge => StatusCode::PAYLOAD_TOO_LARGE,
            Refusal::Full => StatusCode::INSUFFICIENT_STORAGE,
        })?,
        complete: false,
    };
    let path = service.store().path(&upload.id);
    write(path, body).await.ok_or(StatusCode::BAD_REQUEST)?;
    upload.complete = true;
    Ok((StatusCode::CREATED, upload.id.clone()))
}

async fn write(path: PathBuf, body: Body) -> Option<()> {
    let mut file = File::create(path).await.ok()?;
    let mut body = body.into_data_stream();
    while let Some(chunk) = timeout(SILENT_FOR, body.next()).await.ok()? {
        file.write_all(&chunk.ok()?).await.ok()?;
    }
    file.flush().await.ok()
}

async fn download(State(service): State<Service>, Path(id): Path<String>) -> Response {
    let found = service.store().find(&id);
    let Some((path, bytes)) = found else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let Ok(file) = File::open(path).await else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let chunks = stream::unfold(file, |mut file| async move {
        let mut chunk = vec![0; CHUNK];
        match file.read(&mut chunk).await {
            Ok(0) => None,
            Ok(length) => {
                chunk.truncate(length);
                Some((Ok(Bytes::from(chunk)), file))
            }
            Err(error) => Some((Err(error), file)),
        }
    });
    let headers = [
        (header::CONTENT_TYPE, "application/octet-stream".to_owned()),
        (header::CONTENT_LENGTH, bytes.to_string()),
        (header::CACHE_CONTROL, "no-store".to_owned()),
    ];
    (headers, Body::from_stream(chunks)).into_response()
}

async fn sweep(service: &Service, now: Instant) {
    let rooms = service.store().rooms();
    for room in rooms {
        // Without an answer, as while the server restarts, nothing is known.
        if let Some(open) = is_open(&service.server, room).await {
            service.store().saw(room, open, now);
        }
    }
    service.store().sweep(now);
}

/// Asks blindrtc-server, which knows a room by its id (its SPEC.md §4.3).
async fn is_open(server: &str, room: RoomId) -> Option<bool> {
    let request = format!(
        "GET /room HTTP/1.1\r\nHost: {server}\r\nRoom-Id: {room:032x}\r\nConnection: close\r\n\r\n"
    );
    let ask = async {
        let mut stream = TcpStream::connect(server).await?;
        stream.write_all(request.as_bytes()).await?;
        let mut answer = Vec::new();
        stream.read_to_end(&mut answer).await?;
        Ok::<_, std::io::Error>(answer)
    };
    let answer = timeout(SERVER_ANSWERS_IN, ask).await.ok()?.ok()?;
    match answer.get(9..12)? {
        b"204" => Some(true),
        b"404" => Some(false),
        _ => None,
    }
}
