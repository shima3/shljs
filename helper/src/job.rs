//! shljs-job: runs the external commands of one pipeline of ShlJS in a
//! process group of their own, gives that group the terminal, and tells
//! ShlJS when the commands stop (Ctrl-Z) and when they end.
//! docs/PLAN-ja.md 4.4 and 5.7.
//!
//! Usage: shljs-job [--fg | --pipes] STAGE...
//! Each STAGE is `[-e NAME=VALUE]... IN OUT ERR COUNT WORD...`:
//! - `-e NAME=VALUE`: an environment variable for this command only.
//! - IN, OUT, ERR: a descriptor of shljs-job (0, 1 and 2 as inherited, the
//!   others as ShlJS gave them), `p` for the pipe from the stage before (IN)
//!   or to the stage after (OUT), or `o` (ERR) for where OUT goes (2>&1).
//! - COUNT: the number of words that follow: the command and its arguments.
//!
//! Descriptor 3 is the channel to shljs. shljs-job writes these lines:
//! - `started PGID`
//! - `stopped`: every command that runs has stopped (Ctrl-Z, or SIGTTIN).
//! - `exit STATUS...`: one for each stage, `cN` (exit status N), `sN`
//!   (killed by signal N) or `eN` (could not start: errno N).
//!
//! and reads these: `fg` (give the group the terminal and continue it) and
//! `bg` (continue it). With --fg the group gets the terminal at once.
//!
//! With --pipes (docs/PLAN-ja.md 5.15), shljs-job only joins the commands by
//! OS pipes, for a script on macOS: the commands stay in the process group
//! of ShlJS and get no terminal; Ctrl-Z is not watched. shljs-job itself
//! ignores SIGINT and SIGQUIT, so that it tells ShlJS how the commands
//! ended. The commands get the default handling of signals, as when Node.js
//! starts them (it sets the default before exec).
//!
//! When a stage ends, however it ends, the stages before it that still run
//! and write into the pipe to it get SIGPIPE, and SIGTERM if they have not
//! ended 100 ms later; they are told as killed by SIGPIPE whatever ended
//! them (docs/PLAN-ja.md 5.38, docs/REFERENCE.md 8).
//!
//! It uses no crates: a few calls of the C library are declared here.

use std::fs::File;
use std::io::{BufRead, BufReader, Write};
use std::os::fd::{AsRawFd, BorrowedFd, FromRawFd, OwnedFd, RawFd};
use std::os::unix::process::CommandExt;
use std::process::{Command, Stdio};
use std::sync::{Arc, Mutex};

extern "C" {
    fn waitpid(pid: i32, status: *mut i32, options: i32) -> i32;
    fn tcsetpgrp(fd: i32, pgrp: i32) -> i32;
    fn getpgrp() -> i32;
    fn setpgid(pid: i32, pgid: i32) -> i32;
    fn kill(pid: i32, sig: i32) -> i32;
    fn signal(sig: i32, handler: usize) -> usize;
    fn fcntl(fd: i32, cmd: i32, ...) -> i32;
    fn pipe(fds: *mut i32) -> i32;
}

const WUNTRACED: i32 = 2;
const SIG_DFL: usize = 0;
const SIG_IGN: usize = 1;
const F_SETFD: i32 = 2;
const FD_CLOEXEC: i32 = 1;
const SIGINT: i32 = 2;
const SIGQUIT: i32 = 3;
const SIGPIPE: i32 = 13;
const SIGTERM: i32 = 15;
/// How long a stage that SIGPIPE did not end gets before SIGTERM.
const GRACE: std::time::Duration = std::time::Duration::from_millis(100);
const SIGTTIN: i32 = 21;
const SIGTTOU: i32 = 22;
#[cfg(any(target_os = "macos", target_os = "freebsd", target_os = "openbsd", target_os = "netbsd"))]
const SIGTSTP: i32 = 18;
#[cfg(any(target_os = "macos", target_os = "freebsd", target_os = "openbsd", target_os = "netbsd"))]
const SIGCONT: i32 = 19;
#[cfg(not(any(target_os = "macos", target_os = "freebsd", target_os = "openbsd", target_os = "netbsd")))]
const SIGTSTP: i32 = 20;
#[cfg(not(any(target_os = "macos", target_os = "freebsd", target_os = "openbsd", target_os = "netbsd")))]
const SIGCONT: i32 = 18;

const CHANNEL: RawFd = 3;

#[derive(Clone, Copy)]
enum Io {
    Fd(RawFd),
    Pipe,
    Out,
}

struct Stage {
    io: [Io; 3],
    words: Vec<String>,
    env: Vec<(String, String)>,
}

fn usage(message: &str) -> ! {
    eprintln!("shljs-job: {message}");
    eprintln!("usage: shljs-job [--fg | --pipes] ([-e NAME=VALUE]... IN OUT ERR COUNT WORD...)...");
    std::process::exit(2);
}

#[derive(Clone, Copy, PartialEq)]
enum Mode {
    Job,
    Fg,
    Pipes,
}

fn parse(args: &[String]) -> (Mode, Vec<Stage>) {
    let mut mode = Mode::Job;
    let mut i = 0;
    match args.first().map(String::as_str) {
        Some("--fg") => mode = Mode::Fg,
        Some("--pipes") => mode = Mode::Pipes,
        _ => {}
    }
    if mode != Mode::Job {
        i = 1;
    }
    let io = |s: &str, k: usize| -> Io {
        match s {
            "p" if k < 2 => Io::Pipe,
            "o" if k == 2 => Io::Out,
            _ => Io::Fd(s.parse().unwrap_or_else(|_| usage(&format!("bad descriptor: {s}")))),
        }
    };
    let mut stages = Vec::new();
    while i < args.len() {
        let mut env = Vec::new();
        while args.get(i).map(String::as_str) == Some("-e") {
            let pair = args.get(i + 1).unwrap_or_else(|| usage("-e needs NAME=VALUE"));
            let (name, value) = pair.split_once('=').unwrap_or_else(|| usage(&format!("bad -e: {pair}")));
            env.push((name.to_string(), value.to_string()));
            i += 2;
        }
        if i + 4 > args.len() {
            usage("a stage needs IN OUT ERR COUNT");
        }
        let count: usize = args[i + 3].parse().unwrap_or_else(|_| usage("bad COUNT"));
        if count == 0 || i + 4 + count > args.len() {
            usage("bad COUNT");
        }
        stages.push(Stage {
            io: [io(&args[i], 0), io(&args[i + 1], 1), io(&args[i + 2], 2)],
            words: args[i + 4..i + 4 + count].to_vec(),
            env,
        });
        i += 4 + count;
    }
    if stages.is_empty() {
        usage("no stage");
    }
    (mode, stages)
}

fn errno() -> i32 {
    std::io::Error::last_os_error().raw_os_error().unwrap_or(0)
}

// A new descriptor for fd, which stays open here.
fn dup(fd: RawFd) -> OwnedFd {
    unsafe { BorrowedFd::borrow_raw(fd) }
        .try_clone_to_owned()
        .unwrap_or_else(|e| usage(&format!("descriptor {fd}: {e}")))
}

fn os_pipe() -> (OwnedFd, OwnedFd) {
    let mut fds = [0; 2];
    if unsafe { pipe(fds.as_mut_ptr()) } < 0 {
        eprintln!("shljs-job: pipe: {}", std::io::Error::last_os_error());
        std::process::exit(2);
    }
    for fd in fds {
        unsafe { fcntl(fd, F_SETFD, FD_CLOEXEC) };
    }
    unsafe { (OwnedFd::from_raw_fd(fds[0]), OwnedFd::from_raw_fd(fds[1])) }
}

// What the waiting knows of the stages, shared with the thread that reads
// the channel.
struct State {
    pids: Vec<Option<i32>>,
    done: Vec<Option<String>>,
    stopped: Vec<bool>,
    fg: bool,
    told_stopped: bool,
    /// The stages stopped because a stage after them ended.
    cut: Vec<bool>,
}

/// Stage k has ended: stops the stages before it that still run and write
/// into the pipe to it (docs/PLAN-ja.md 5.38).
fn cut_before(state: &Arc<Mutex<State>>, stages: &[Stage], k: usize) {
    let mut s = state.lock().unwrap();
    let mut j = k;
    let mut any = false;
    while j > 0 && matches!(stages[j - 1].io[1], Io::Pipe) && matches!(stages[j].io[0], Io::Pipe) {
        j -= 1;
        if s.done[j].is_none() && !s.cut[j] {
            if let Some(pid) = s.pids[j] {
                s.cut[j] = true;
                any = true;
                unsafe { kill(pid, SIGPIPE) };
            }
        }
    }
    if !any {
        return;
    }
    drop(s);
    let state = Arc::clone(state);
    std::thread::spawn(move || {
        std::thread::sleep(GRACE);
        let s = state.lock().unwrap();
        for (i, pid) in s.pids.iter().enumerate() {
            if let (Some(pid), true, None) = (pid, s.cut[i], &s.done[i]) {
                unsafe { kill(*pid, SIGTERM) };
            }
        }
    });
}

pub fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let (mode, stages) = parse(&args);
    let pipes = mode == Mode::Pipes;

    // The commands must not get the descriptors that ShlJS gave: only those
    // put in their 0, 1 and 2.
    for fd in 3..1024 {
        unsafe { fcntl(fd, F_SETFD, FD_CLOEXEC) };
    }
    // shljs-job gives the terminal back from the background, and does not
    // stop with the job. With --pipes, Ctrl-C does not end shljs-job.
    unsafe {
        if pipes {
            signal(SIGINT, SIG_IGN);
            signal(SIGQUIT, SIG_IGN);
        }
        signal(SIGTTOU, SIG_IGN);
        signal(SIGTTIN, SIG_IGN);
        signal(SIGTSTP, SIG_IGN);
    }
    let shell = unsafe { getpgrp() };
    let tty = if pipes { None } else { File::options().read(true).write(true).open("/dev/tty").ok() };
    let tty_fd = tty.as_ref().map(|t| t.as_raw_fd());
    let mut channel = unsafe { File::from_raw_fd(CHANNEL) };

    // Start the stages.
    let mut pgid: Option<i32> = None;
    let mut pids = Vec::new();
    let mut done = Vec::new();
    let mut from_before: Option<OwnedFd> = None;
    for stage in &stages {
        let input = match stage.io[0] {
            Io::Pipe => from_before.take().unwrap_or_else(|| usage("the first stage has no pipe before it")),
            Io::Fd(fd) => dup(fd),
            Io::Out => unreachable!(),
        };
        let (output, next) = match stage.io[1] {
            Io::Pipe => {
                let (r, w) = os_pipe();
                (w, Some(r))
            }
            Io::Fd(fd) => (dup(fd), None),
            Io::Out => unreachable!(),
        };
        let error = match stage.io[2] {
            Io::Out => output.try_clone().unwrap_or_else(|e| usage(&format!("{e}"))),
            Io::Fd(fd) => dup(fd),
            Io::Pipe => unreachable!(),
        };
        let mut command = Command::new(&stage.words[0]);
        command
            .args(&stage.words[1..])
            .envs(stage.env.iter().map(|(n, v)| (n, v)))
            .stdin(Stdio::from(input))
            .stdout(Stdio::from(output))
            .stderr(Stdio::from(error));
        if !pipes {
            command.process_group(pgid.unwrap_or(0));
        }
        unsafe {
            command.pre_exec(|| {
                for s in [SIGINT, SIGQUIT, SIGTSTP, SIGTTIN, SIGTTOU] {
                    signal(s, SIG_DFL);
                }
                Ok(())
            });
        }
        match command.spawn() {
            Ok(child) => {
                let pid = child.id() as i32;
                let group = *pgid.get_or_insert(pid);
                // Also here, so that the group is there before tcsetpgrp.
                if !pipes {
                    unsafe { setpgid(pid, group) };
                }
                pids.push(Some(pid));
                done.push(None);
            }
            Err(e) => {
                pids.push(None);
                done.push(Some(format!("e{}", e.raw_os_error().unwrap_or(0))));
            }
        }
        // The command (if it started) has the parent's ends; the pipe to the
        // next stage stays for it.
        from_before = next;
    }
    drop(from_before);

    let Some(pgid) = pgid else {
        let _ = writeln!(channel, "exit {}", done.iter().map(|d| d.clone().unwrap()).collect::<Vec<_>>().join(" "));
        return;
    };
    let fg = mode == Mode::Fg && tty_fd.is_some();
    if fg {
        unsafe { tcsetpgrp(tty_fd.unwrap(), pgid) };
    }
    let _ = writeln!(channel, "started {pgid}");

    let count = stages.len();
    let state = Arc::new(Mutex::new(State {
        pids: pids.clone(),
        done,
        stopped: vec![false; count],
        fg,
        told_stopped: false,
        cut: vec![false; count],
    }));
    // A stage that could not start has ended.
    for k in 0..count {
        if pids[k].is_none() {
            cut_before(&state, &stages, k);
        }
    }

    // ShlJS asks to continue the job, in front or behind.
    {
        let state = Arc::clone(&state);
        let reader = channel.try_clone().expect("channel");
        std::thread::spawn(move || {
            for line in BufReader::new(reader).lines() {
                let Ok(line) = line else { break };
                let front = match line.trim() {
                    "fg" => true,
                    "bg" => false,
                    _ => continue,
                };
                let mut s = state.lock().unwrap();
                if front {
                    if let Some(t) = tty_fd {
                        unsafe { tcsetpgrp(t, pgid) };
                        s.fg = true;
                    }
                }
                s.stopped.iter_mut().for_each(|x| *x = false);
                s.told_stopped = false;
                unsafe { kill(-pgid, SIGCONT) };
            }
        });
    }

    loop {
        {
            let s = state.lock().unwrap();
            if s.done.iter().all(Option::is_some) {
                break;
            }
        }
        let mut status = 0;
        // With --pipes, the commands are the only children, and not a group.
        let pid = if pipes {
            unsafe { waitpid(-1, &mut status, 0) }
        } else {
            unsafe { waitpid(-pgid, &mut status, WUNTRACED) }
        };
        if pid < 0 {
            if errno() == 4 {
                continue; // EINTR
            }
            break;
        }
        let mut s = state.lock().unwrap();
        let Some(k) = s.pids.iter().position(|p| *p == Some(pid)) else { continue };
        let mut ended = true;
        if status & 0xff == 0x7f {
            s.stopped[k] = true;
            ended = false;
        } else if s.cut[k] {
            s.done[k] = Some(format!("s{SIGPIPE}"));
            s.stopped[k] = false;
        } else if status & 0x7f == 0 {
            s.done[k] = Some(format!("c{}", (status >> 8) & 0xff));
            s.stopped[k] = false;
        } else {
            s.done[k] = Some(format!("s{}", status & 0x7f));
            s.stopped[k] = false;
        }
        if ended {
            drop(s);
            cut_before(&state, &stages, k);
            s = state.lock().unwrap();
        }
        let running = (0..count).filter(|&i| s.done[i].is_none() && !s.stopped[i]).count();
        let all_done = s.done.iter().all(Option::is_some);
        if !all_done && running == 0 && !s.told_stopped {
            s.told_stopped = true;
            if s.fg {
                unsafe { tcsetpgrp(tty_fd.unwrap(), shell) };
                s.fg = false;
            }
            let _ = writeln!(channel, "stopped");
        }
    }

    let s = state.lock().unwrap();
    if s.fg {
        unsafe { tcsetpgrp(tty_fd.unwrap(), shell) };
    }
    let statuses: Vec<String> = s.done.iter().map(|d| d.clone().unwrap_or_else(|| "s9".into())).collect();
    let _ = writeln!(channel, "exit {}", statuses.join(" "));
}
