//! The two `arabicbasic` child processes the UI talks to: `lsp` (the language server) and
//! `session` (the interpreter). Each speaks JSON-RPC with Content-Length framing on its standard
//! streams; this relays whole messages in both directions.

use crate::framing::{encode, FrameParser};
use serde::Serialize;
use std::collections::{HashMap, VecDeque};
use std::io::{Read, Write};
use std::path::PathBuf;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::mpsc::{channel, Sender};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

/// How long a process gets to leave on its own after its input is closed.
const GRACE: Duration = Duration::from_millis(2000);

/// How many of a process's last lines of error output are kept to explain a failure.
const STDERR_LINES: usize = 20;

/// What happens on a process, in order.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(tag = "event", content = "data", rename_all = "camelCase")]
pub enum ProcessEvent {
    /// One whole JSON-RPC message.
    Message(String),
    /// The process is gone. The reason is set when it ended abnormally.
    Closed(Option<String>),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Lsp,
    Session,
}

impl Kind {
    pub fn parse(name: &str) -> Option<Kind> {
        match name {
            "lsp" => Some(Kind::Lsp),
            "session" => Some(Kind::Session),
            _ => None,
        }
    }

    fn subcommand(self) -> &'static str {
        match self {
            Kind::Lsp => "lsp",
            Kind::Session => "session",
        }
    }
}

/// A language tag like `ar`, `en-US` or `zh_Hant`: what `--locale` accepts, and nothing a shell or
/// an option parser could take for something else.
pub fn is_locale_tag(tag: &str) -> bool {
    let mut parts = tag.split(['-', '_']);
    let language_ok = parts
        .next()
        .is_some_and(|language| (2..=3).contains(&language.len()) && language.chars().all(|c| c.is_ascii_alphabetic()));
    language_ok
        && parts.all(|part| !part.is_empty() && part.len() <= 8 && part.chars().all(|c| c.is_ascii_alphanumeric()))
}

/// How to start `arabicbasic`: a program and the arguments that come before the subcommand (empty
/// for the native binary; `-jar file.jar` for the JAR).
#[derive(Debug, Clone)]
pub struct Launcher {
    pub program: PathBuf,
    pub fixed_args: Vec<String>,
}

impl Launcher {
    /// The bundled sidecar next to the app's executable, or the command line in
    /// `ARABICBASIC_SIDECAR` (split on spaces) for development and tests.
    pub fn locate() -> Result<Launcher, String> {
        if let Ok(configured) = std::env::var("ARABICBASIC_SIDECAR") {
            let mut parts = configured.split_whitespace().map(str::to_owned);
            if let Some(program) = parts.next() {
                return Ok(Launcher {
                    program: program.into(),
                    fixed_args: parts.collect(),
                });
            }
        }
        let exe = std::env::current_exe().map_err(|e| format!("cannot find the app's own location: {e}"))?;
        let dir = exe.parent().ok_or("the app has no folder")?;
        let name = if cfg!(windows) {
            "arabicbasic.exe"
        } else {
            "arabicbasic"
        };
        let program = dir.join(name);
        if program.exists() {
            Ok(Launcher {
                program,
                fixed_args: Vec::new(),
            })
        } else {
            Err(format!("the interpreter is missing: {}", program.display()))
        }
    }

    fn command(&self, kind: Kind, locale: &str, debug: bool) -> Command {
        let mut command = Command::new(&self.program);
        command.args(&self.fixed_args).arg(kind.subcommand());
        command.arg("--locale").arg(locale);
        if debug && kind == Kind::Session {
            command.arg("--debug");
        }
        command
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            // no console window flashing up next to the app
            command.creation_flags(0x0800_0000);
        }
        command
    }
}

struct Running {
    /// Messages for the writer thread, which owns the process's input. Dropping this ends the
    /// thread, which closes the input, which makes the process leave.
    outbox: Sender<Vec<u8>>,
    child: Arc<Mutex<Child>>,
}

/// The processes that are running, by the id the web view knows them by.
#[derive(Default)]
pub struct ProcessManager {
    next_id: AtomicU32,
    running: Mutex<HashMap<u32, Running>>,
}

type Sink = Box<dyn Fn(ProcessEvent) + Send + 'static>;

impl ProcessManager {
    pub fn new() -> Self {
        Self::default()
    }

    /// Starts a process and returns its id. {@code sink} receives every event, on other threads.
    pub fn open(&self, launcher: &Launcher, kind: Kind, locale: &str, debug: bool, sink: Sink) -> Result<u32, String> {
        if !is_locale_tag(locale) {
            return Err(format!("not a language tag: {locale:?}"));
        }
        let mut child = launcher
            .command(kind, locale, debug)
            .spawn()
            .map_err(|e| format!("could not start {}: {e}", launcher.program.display()))?;

        let stdin = child.stdin.take().expect("stdin was piped");
        let stdout = child.stdout.take().expect("stdout was piped");
        let stderr = child.stderr.take().expect("stderr was piped");
        let child = Arc::new(Mutex::new(child));
        let id = self.next_id.fetch_add(1, Ordering::Relaxed) + 1;

        let tail = Arc::new(Mutex::new(VecDeque::<String>::new()));
        let stderr_done = spawn_stderr_reader(stderr, tail.clone());
        spawn_reader(stdout, child.clone(), tail, stderr_done, sink);

        let (outbox, inbox) = channel::<Vec<u8>>();
        spawn_writer(stdin, inbox);

        self.running.lock().unwrap().insert(id, Running { outbox, child });
        Ok(id)
    }

    /// Queues one message for a process. Messages reach it in the order they were sent, and
    /// sending never waits for the process to read.
    pub fn send(&self, id: u32, message: &str) -> Result<(), String> {
        let running = self.running.lock().unwrap();
        let process = running.get(&id).ok_or_else(|| format!("no process {id}"))?;
        process
            .outbox
            .send(encode(message))
            .map_err(|_| "the process has ended".to_owned())
    }

    /// Closes a process's input so that it can leave; kills it if it does not.
    pub fn close(&self, id: u32) {
        let removed = self.running.lock().unwrap().remove(&id);
        if let Some(Running { outbox, child }) = removed {
            drop(outbox);
            thread::spawn(move || end_after_grace(&child));
        }
    }

    /// Kills everything, for when the app quits.
    pub fn kill_all(&self) {
        let all: Vec<Running> = self
            .running
            .lock()
            .unwrap()
            .drain()
            .map(|(_, process)| process)
            .collect();
        for process in all {
            let _ = process.child.lock().unwrap().kill();
        }
    }

    /// How many processes are being tracked, for tests.
    #[cfg(test)]
    pub fn count(&self) -> usize {
        self.running.lock().unwrap().len()
    }
}

/// Writes queued messages to the process, in order, until the queue is closed or the process stops
/// reading. Ending drops the input, which is how a process is told to leave.
fn spawn_writer(mut stdin: ChildStdin, inbox: std::sync::mpsc::Receiver<Vec<u8>>) {
    thread::spawn(move || {
        while let Ok(frame) = inbox.recv() {
            if stdin.write_all(&frame).and_then(|()| stdin.flush()).is_err() {
                break;
            }
        }
    });
}

fn end_after_grace(child: &Arc<Mutex<Child>>) {
    let deadline = Instant::now() + GRACE;
    while Instant::now() < deadline {
        if matches!(child.lock().unwrap().try_wait(), Ok(Some(_))) {
            return;
        }
        thread::sleep(Duration::from_millis(20));
    }
    let _ = child.lock().unwrap().kill();
}

/// Reads the helper's error output into `tail`. The returned receiver gets a message once the output
/// has ended and every line is in `tail`, so the exit reason can include the last one.
fn spawn_stderr_reader(
    mut stderr: impl Read + Send + 'static,
    tail: Arc<Mutex<VecDeque<String>>>,
) -> std::sync::mpsc::Receiver<()> {
    let (done, finished) = channel::<()>();
    thread::spawn(move || {
        let mut text = String::new();
        let mut buffer = [0u8; 4096];
        let mut pending: Vec<u8> = Vec::new();
        while let Ok(read) = stderr.read(&mut buffer) {
            if read == 0 {
                break;
            }
            pending.extend_from_slice(&buffer[..read]);
            while let Some(newline) = pending.iter().position(|&b| b == b'\n') {
                let line: Vec<u8> = pending.drain(..=newline).collect();
                text.clear();
                text.push_str(String::from_utf8_lossy(&line).trim_end());
                eprintln!("[arabicbasic] {text}");
                let mut tail = tail.lock().unwrap();
                if tail.len() == STDERR_LINES {
                    tail.pop_front();
                }
                tail.push_back(text.clone());
            }
        }
        let _ = done.send(());
    });
    finished
}

fn spawn_reader(
    mut stdout: impl Read + Send + 'static,
    child: Arc<Mutex<Child>>,
    tail: Arc<Mutex<VecDeque<String>>>,
    stderr_done: std::sync::mpsc::Receiver<()>,
    sink: Sink,
) {
    thread::spawn(move || {
        let mut parser = FrameParser::new();
        let mut buffer = [0u8; 16 * 1024];
        let mut failure: Option<String> = None;

        loop {
            match stdout.read(&mut buffer) {
                Ok(0) | Err(_) => break,
                Ok(read) => match parser.push(&buffer[..read]) {
                    Ok(messages) => messages.into_iter().for_each(|m| sink(ProcessEvent::Message(m))),
                    Err(error) => {
                        failure = Some(error.to_string());
                        let _ = child.lock().unwrap().kill();
                        break;
                    }
                },
            }
        }

        // the output ended: collect the exit status without holding the lock while waiting
        let status = loop {
            match child.lock().unwrap().try_wait() {
                Ok(Some(status)) => break Some(status),
                Ok(None) => {}
                Err(_) => break None,
            }
            thread::sleep(Duration::from_millis(20));
        };

        // The error output ends when the process does, but this thread can get here first. Wait for
        // it, for a moment only: a grandchild that keeps the pipe open must not hold up the report.
        let _ = stderr_done.recv_timeout(Duration::from_millis(500));

        let reason = failure.or_else(|| match status {
            Some(status) if status.success() => None,
            Some(status) => {
                let last = tail.lock().unwrap().back().cloned().unwrap_or_default();
                let code = status
                    .code()
                    .map_or_else(|| "was killed".to_owned(), |c| format!("exited with {c}"));
                Some(if last.is_empty() {
                    format!("the process {code}")
                } else {
                    format!("the process {code}: {last}")
                })
            }
            None => Some("the process could not be waited for".to_owned()),
        });
        sink(ProcessEvent::Closed(reason));
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_language_tags() {
        for tag in ["ar", "en", "en-US", "en_US", "zh-Hant-TW", "ar-u"] {
            assert!(is_locale_tag(tag), "{tag}");
        }
    }

    #[test]
    fn refuses_anything_else() {
        for tag in [
            "",
            "a",
            "toolong",
            "ar --evil",
            "ar;rm",
            "-ar",
            "ar-",
            "ar--x",
            "ar/../x",
            "عربي",
            "e n",
        ] {
            assert!(!is_locale_tag(tag), "{tag:?}");
        }
    }

    #[test]
    fn knows_the_two_subcommands() {
        assert_eq!(Kind::parse("lsp"), Some(Kind::Lsp));
        assert_eq!(Kind::parse("session"), Some(Kind::Session));
        assert_eq!(Kind::parse("run"), None);
        assert_eq!(Kind::parse("--version"), None);
    }

    // ---- against a real process --------------------------------------------------------------

    use std::sync::mpsc::{channel, Receiver};

    /// The interpreter built in this repository, or `None` if nothing is built (the tests that
    /// need it then say so and pass: CI builds it first).
    fn real_launcher() -> Option<Launcher> {
        let target = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../target");
        let native = target.join(if cfg!(windows) {
            "arabicbasic.exe"
        } else {
            "arabicbasic"
        });
        if native.exists() {
            return Some(Launcher {
                program: native,
                fixed_args: Vec::new(),
            });
        }
        let jar = std::fs::read_dir(&target)
            .ok()?
            .flatten()
            .map(|entry| entry.path())
            .filter(|path| {
                path.file_name().and_then(|name| name.to_str()).is_some_and(|name| {
                    name.starts_with("ArabicBASIC-") && name.ends_with("-jar-with-dependencies.jar")
                })
            })
            .max()?;
        Some(Launcher {
            program: "java".into(),
            fixed_args: vec!["-jar".into(), jar.to_string_lossy().into_owned()],
        })
    }

    fn open(manager: &ProcessManager, launcher: &Launcher, kind: Kind) -> (u32, Receiver<ProcessEvent>) {
        let (sender, receiver) = channel();
        let id = manager
            .open(
                launcher,
                kind,
                "en",
                false,
                Box::new(move |event| drop(sender.send(event))),
            )
            .expect("the process starts");
        (id, receiver)
    }

    fn next(receiver: &Receiver<ProcessEvent>) -> ProcessEvent {
        receiver
            .recv_timeout(Duration::from_secs(20))
            .expect("an event arrives")
    }

    fn message(event: ProcessEvent) -> serde_json::Value {
        match event {
            ProcessEvent::Message(text) => serde_json::from_str(&text).expect("JSON"),
            other => panic!("expected a message, got {other:?}"),
        }
    }

    #[test]
    fn a_session_runs_a_program_and_ends_when_closed() {
        let Some(launcher) = real_launcher() else {
            eprintln!("skipped: arabicbasic is not built");
            return;
        };
        let manager = ProcessManager::new();
        let (id, events) = open(&manager, &launcher, Kind::Session);

        let request = serde_json::json!({
            "jsonrpc": "2.0", "id": 1, "method": "session/run",
            "params": { "source": "اطبع \"مرحبا\"", "name": null }
        });
        manager.send(id, &request.to_string()).unwrap();

        let output = message(next(&events));
        assert_eq!(output["method"], "session/output");
        assert_eq!(output["params"]["text"], "مرحبا ");
        let response = message(next(&events));
        assert_eq!(response["id"], 1);
        assert_eq!(response["result"]["status"], "ok");

        manager.close(id);
        assert_eq!(next(&events), ProcessEvent::Closed(None), "a clean exit has no reason");
        assert_eq!(manager.count(), 0);
    }

    #[test]
    fn the_language_server_answers_initialize() {
        let Some(launcher) = real_launcher() else {
            eprintln!("skipped: arabicbasic is not built");
            return;
        };
        let manager = ProcessManager::new();
        let (id, events) = open(&manager, &launcher, Kind::Lsp);

        let request = serde_json::json!({
            "jsonrpc": "2.0", "id": 1, "method": "initialize",
            "params": { "processId": null, "rootUri": null, "capabilities": {} }
        });
        manager.send(id, &request.to_string()).unwrap();

        let response = message(next(&events));
        assert_eq!(response["result"]["serverInfo"]["name"], "arabicbasic");
        manager.close(id);
    }

    #[test]
    fn closing_stops_a_program_that_is_still_running() {
        let Some(launcher) = real_launcher() else {
            eprintln!("skipped: arabicbasic is not built");
            return;
        };
        let manager = ProcessManager::new();
        let (id, events) = open(&manager, &launcher, Kind::Session);
        let request = serde_json::json!({
            "jsonrpc": "2.0", "id": 1, "method": "session/run",
            "params": { "source": "صار ن = ٠\nطالما ن < ١\n    صار م = ١\nختام طالما\n" }
        });
        manager.send(id, &request.to_string()).unwrap();
        thread::sleep(Duration::from_millis(300));

        manager.close(id);

        // the process ends within the grace period, however it gets there
        loop {
            if let ProcessEvent::Closed(_) = next(&events) {
                break;
            }
        }
    }

    #[test]
    fn a_program_that_cannot_start_is_an_error() {
        let launcher = Launcher {
            program: "/nonexistent/arabicbasic".into(),
            fixed_args: Vec::new(),
        };

        let result = ProcessManager::new().open(&launcher, Kind::Session, "en", false, Box::new(|_| {}));

        assert!(result.unwrap_err().contains("could not start"));
    }

    #[test]
    fn a_bad_language_tag_never_reaches_the_command_line() {
        let launcher = Launcher {
            program: "/bin/echo".into(),
            fixed_args: Vec::new(),
        };

        let result = ProcessManager::new().open(&launcher, Kind::Session, "ar --evil", false, Box::new(|_| {}));

        assert!(result.unwrap_err().contains("not a language tag"));
    }

    #[test]
    fn sending_to_an_unknown_process_is_an_error() {
        assert!(ProcessManager::new().send(99, "x").is_err());
    }

    #[cfg(unix)]
    #[test]
    fn an_abnormal_exit_is_explained_by_the_last_error_line() {
        let launcher = Launcher {
            program: "/bin/sh".into(),
            fixed_args: vec![
                "-c".into(),
                "echo 'first' >&2; echo 'boom' >&2; exit 3".into(),
                "--".into(),
            ],
        };
        let manager = ProcessManager::new();
        let (_, events) = open(&manager, &launcher, Kind::Session);

        match next(&events) {
            ProcessEvent::Closed(Some(reason)) => {
                assert!(reason.contains("exited with 3"), "{reason}");
                assert!(reason.contains("boom"), "{reason}");
            }
            other => panic!("unexpected {other:?}"),
        }
    }

    #[cfg(unix)]
    #[test]
    fn output_that_is_not_framed_ends_the_process_with_a_reason() {
        let launcher = Launcher {
            program: "/bin/sh".into(),
            fixed_args: vec![
                "-c".into(),
                "printf 'Foo: bar\\r\\n\\r\\n'; sleep 5".into(),
                "--".into(),
            ],
        };
        let manager = ProcessManager::new();
        let (_, events) = open(&manager, &launcher, Kind::Session);

        match next(&events) {
            ProcessEvent::Closed(Some(reason)) => assert!(reason.contains("Content-Length"), "{reason}"),
            other => panic!("unexpected {other:?}"),
        }
    }

    #[test]
    fn kill_all_ends_everything() {
        let Some(launcher) = real_launcher() else {
            eprintln!("skipped: arabicbasic is not built");
            return;
        };
        let manager = ProcessManager::new();
        let (_, events) = open(&manager, &launcher, Kind::Session);

        manager.kill_all();

        assert!(matches!(next(&events), ProcessEvent::Closed(_)));
        assert_eq!(manager.count(), 0);
    }
}
