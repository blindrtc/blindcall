//! The service over real connections, beside a stand-in for blindrtc-server.

use crate::store::{Limits, Store};
use crate::{Service, router, sweep};
use axum::Router;
use axum::http::{HeaderMap, StatusCode};
use axum::routing::get;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};

const ROOM: &str = "0123456789abcdef0123456789abcdef";
const OTHER_ROOM: &str = "ffffffffffffffffffffffffffffffff";
const HOUR: Duration = Duration::from_secs(3600);
const MINUTE: Duration = Duration::from_secs(60);

struct Trial {
    address: SocketAddr,
    service: Service,
    open: Arc<AtomicBool>,
    directory: PathBuf,
}

impl Drop for Trial {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.directory);
    }
}

impl Trial {
    async fn start() -> Self {
        let open = Arc::new(AtomicBool::new(true));
        let is_open = open.clone();
        let room = move |headers: HeaderMap| async move {
            assert!(headers.contains_key("room-id"));
            match is_open.load(Ordering::Relaxed) {
                true => StatusCode::NO_CONTENT,
                false => StatusCode::NOT_FOUND,
            }
        };
        let server = serve(Router::new().route("/room", get(room))).await;
        let mut name = [0; 8];
        getrandom::fill(&mut name).unwrap();
        let name = format!("blindcall-files-{:x}", u64::from_be_bytes(name));
        let directory = std::env::temp_dir().join(name);
        let limits = Limits {
            file: 1000,
            room: 1500,
            total: 2000,
            kept: 24 * HOUR,
        };
        let service = Service {
            store: Arc::new(Mutex::new(Store::new(directory.clone(), limits).unwrap())),
            server: server.to_string().into(),
        };
        Self {
            address: serve(router(service.clone())).await,
            service,
            open,
            directory,
        }
    }

    /// The status and the body.
    async fn request(&self, head: &str, body: &[u8]) -> (u16, Vec<u8>) {
        let mut stream = TcpStream::connect(self.address).await.unwrap();
        let head = format!("{head}\r\nHost: x\r\nConnection: close\r\n\r\n");
        stream.write_all(head.as_bytes()).await.unwrap();
        let _ = stream.write_all(body).await;
        let mut answer = Vec::new();
        let _ = stream.read_to_end(&mut answer).await;
        let end = answer.windows(4).position(|part| part == b"\r\n\r\n");
        let body = answer.split_off(end.unwrap() + 4);
        let status = String::from_utf8(answer[9..12].to_vec()).unwrap();
        (status.parse().unwrap(), body)
    }

    async fn upload(&self, room: &str, body: &[u8]) -> (u16, String) {
        let length = body.len();
        let head = format!("POST /files HTTP/1.1\r\nRoom-Id: {room}\r\nContent-Length: {length}");
        let (status, id) = self.request(&head, body).await;
        (status, String::from_utf8(id).unwrap())
    }

    async fn download(&self, id: &str) -> (u16, Vec<u8>) {
        self.request(&format!("GET /files/{id} HTTP/1.1"), b"")
            .await
    }

    fn on_disk(&self) -> usize {
        std::fs::read_dir(&self.directory).unwrap().count()
    }
}

async fn serve(router: Router) -> SocketAddr {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    tokio::spawn(async move { axum::serve(listener, router).await });
    address
}

#[tokio::test]
async fn what_someone_in_an_open_room_uploads_can_be_downloaded() {
    let trial = Trial::start().await;
    let (status, id) = trial.upload(ROOM, b"sealed").await;
    assert_eq!((status, id.len()), (201, 32));
    assert_eq!(trial.download(&id).await, (200, b"sealed".to_vec()));
    assert_eq!(trial.download(&"0".repeat(32)).await.0, 404);
    assert_eq!(trial.download("..%2f..%2fetc%2fpasswd").await.0, 404);
    let (status, limit) = trial.request("GET /files HTTP/1.1", b"").await;
    assert_eq!((status, limit), (200, b"1000".to_vec()));
}

#[tokio::test]
async fn nobody_uploads_without_an_open_room() {
    let trial = Trial::start().await;
    assert_eq!(trial.upload("no id", b"sealed").await.0, 403);
    trial.open.store(false, Ordering::Relaxed);
    assert_eq!(trial.upload(ROOM, b"sealed").await.0, 403);
    assert_eq!(trial.on_disk(), 0);
}

#[tokio::test]
async fn a_file_a_room_and_the_disk_have_their_limits() {
    let trial = Trial::start().await;
    assert_eq!(trial.upload(ROOM, &[0; 1001]).await.0, 413);
    assert_eq!(trial.upload(ROOM, &[0; 1000]).await.0, 201);
    assert_eq!(trial.upload(ROOM, &[0; 501]).await.0, 507);
    assert_eq!(trial.upload(ROOM, &[0; 500]).await.0, 201);
    assert_eq!(trial.upload(OTHER_ROOM, &[0; 501]).await.0, 507);
    assert_eq!(trial.upload(OTHER_ROOM, &[0; 500]).await.0, 201);
}

#[tokio::test]
async fn an_upload_that_breaks_off_leaves_nothing_and_takes_no_room() {
    let trial = Trial::start().await;
    let mut stream = TcpStream::connect(trial.address).await.unwrap();
    let head = format!(
        "POST /files HTTP/1.1\r\nHost: x\r\nRoom-Id: {ROOM}\r\nContent-Length: 1000\r\n\r\n"
    );
    stream.write_all(head.as_bytes()).await.unwrap();
    stream.write_all(&[0; 400]).await.unwrap();
    let end = Instant::now() + Duration::from_secs(5);
    while trial.on_disk() == 0 {
        assert!(Instant::now() < end, "the upload did not start");
        tokio::time::sleep(Duration::from_millis(10)).await;
    }
    assert_eq!(trial.upload(ROOM, &[0; 501]).await.0, 507);
    drop(stream);
    while trial.on_disk() > 0 {
        assert!(Instant::now() < end, "the part that came is still there");
        tokio::time::sleep(Duration::from_millis(10)).await;
    }
    assert_eq!(trial.upload(ROOM, &[0; 1000]).await.0, 201);
}

#[tokio::test]
async fn a_file_goes_after_a_day_or_once_its_room_has_been_closed_for_minutes() {
    let trial = Trial::start().await;
    let start = Instant::now();
    let (_, id) = trial.upload(ROOM, b"sealed").await;
    sweep(&trial.service, start + 23 * HOUR).await;
    assert_eq!(trial.download(&id).await.0, 200);
    sweep(&trial.service, start + 25 * HOUR).await;
    assert_eq!((trial.download(&id).await.0, trial.on_disk()), (404, 0));

    let (_, id) = trial.upload(ROOM, b"sealed").await;
    trial.open.store(false, Ordering::Relaxed);
    sweep(&trial.service, start + MINUTE).await;
    // Someone alone reloaded: the room was gone for a moment.
    trial.open.store(true, Ordering::Relaxed);
    sweep(&trial.service, start + 2 * MINUTE).await;
    trial.open.store(false, Ordering::Relaxed);
    sweep(&trial.service, start + 3 * MINUTE).await;
    sweep(&trial.service, start + 7 * MINUTE).await;
    assert_eq!(trial.download(&id).await.0, 200);
    sweep(&trial.service, start + 8 * MINUTE).await;
    assert_eq!((trial.download(&id).await.0, trial.on_disk()), (404, 0));
}

#[tokio::test]
async fn what_an_earlier_run_left_goes_at_the_start_and_nothing_else_does() {
    let trial = Trial::start().await;
    trial.upload(ROOM, b"sealed").await;
    std::fs::write(trial.directory.join("notes.txt"), "mine").unwrap();
    let limits = Limits {
        file: 1,
        room: 1,
        total: 1,
        kept: HOUR,
    };
    Store::new(trial.directory.clone(), limits).unwrap();
    assert_eq!(trial.on_disk(), 1);
}
