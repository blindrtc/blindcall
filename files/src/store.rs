//! What is kept, for whom and until when. It lives in memory: the directory
//! holds only ciphertext under random names, and a new run starts empty.

use std::collections::HashMap;
use std::path::PathBuf;
use std::time::{Duration, Instant};

pub type RoomId = u128;

/// Longer than a reload by the last member, during which the room is gone.
const CLOSED_FOR: Duration = Duration::from_secs(5 * 60);

pub struct Limits {
    /// Bytes in a file, in one room's files and in all of them.
    pub file: u64,
    pub room: u64,
    pub total: u64,
    pub kept: Duration,
}

#[derive(Debug, PartialEq)]
pub enum Refusal {
    TooLarge,
    Full,
}

struct File {
    room: RoomId,
    bytes: u64,
    since: Instant,
}

pub struct Store {
    directory: PathBuf,
    pub limits: Limits,
    files: HashMap<String, File>,
    closed_since: HashMap<RoomId, Instant>,
}

impl Store {
    pub fn new(directory: PathBuf, limits: Limits) -> std::io::Result<Self> {
        std::fs::create_dir_all(&directory)?;
        for entry in std::fs::read_dir(&directory)? {
            let entry = entry?;
            if entry.file_name().to_str().is_some_and(is_id) {
                std::fs::remove_file(entry.path())?;
            }
        }
        Ok(Self {
            directory,
            limits,
            files: HashMap::new(),
            closed_since: HashMap::new(),
        })
    }

    /// Takes the place of a whole file before any of it is there. Whoever uploads
    /// learns its id once all of it is.
    pub fn reserve(&mut self, room: RoomId, bytes: u64) -> Result<String, Refusal> {
        if bytes > self.limits.file {
            return Err(Refusal::TooLarge);
        }
        let taken = |mine: &dyn Fn(&File) -> bool| -> u64 {
            let files = self.files.values().filter(|file| mine(file));
            files.map(|file| file.bytes).sum()
        };
        if taken(&|file| file.room == room) + bytes > self.limits.room
            || taken(&|_| true) + bytes > self.limits.total
        {
            return Err(Refusal::Full);
        }
        let mut id = [0; 16];
        getrandom::fill(&mut id).expect("the system has randomness");
        let id = format!("{:032x}", u128::from_be_bytes(id));
        let file = File {
            room,
            bytes,
            since: Instant::now(),
        };
        self.files.insert(id.clone(), file);
        Ok(id)
    }

    pub fn path(&self, id: &str) -> PathBuf {
        self.directory.join(id)
    }

    /// Where a file is, and how many bytes it has.
    pub fn find(&self, id: &str) -> Option<(PathBuf, u64)> {
        let file = self.files.get(id)?;
        Some((self.path(id), file.bytes))
    }

    pub fn remove(&mut self, id: &str) {
        if self.files.remove(id).is_some() {
            let _ = std::fs::remove_file(self.path(id));
        }
    }

    pub fn rooms(&self) -> Vec<RoomId> {
        let mut rooms: Vec<_> = self.files.values().map(|file| file.room).collect();
        rooms.sort_unstable();
        rooms.dedup();
        rooms
    }

    pub fn saw(&mut self, room: RoomId, open: bool, now: Instant) {
        if open {
            self.closed_since.remove(&room);
        } else {
            self.closed_since.entry(room).or_insert(now);
        }
    }

    pub fn sweep(&mut self, now: Instant) {
        let is_over = |since: Instant, after: Duration| now.duration_since(since) >= after;
        let over = |file: &File| {
            let closed = self.closed_since.get(&file.room);
            is_over(file.since, self.limits.kept)
                || closed.is_some_and(|since| is_over(*since, CLOSED_FOR))
        };
        let gone = self.files.iter().filter(|(_, file)| over(file));
        let gone: Vec<_> = gone.map(|(id, _)| id.clone()).collect();
        for id in gone {
            self.remove(&id);
        }
        let rooms = self.rooms();
        self.closed_since.retain(|room, _| rooms.contains(room));
    }
}

fn is_id(name: &str) -> bool {
    name.len() == 32 && name.bytes().all(|byte| byte.is_ascii_hexdigit())
}
