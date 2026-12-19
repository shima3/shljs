// brushroom of ShlJS (docs/PLAN-ja.md 5.54): brush, a bash-compatible shell
// in Rust (https://github.com/reubeno/brush, MIT), in a Node.js addon.
//
// One brush shell lives as long as the process, in a thread of its own with
// a tokio runtime; `run` sends it the text of a command and gives a promise
// of its status. Its variables and functions stay from one call to the
// next; its working directory and environment are made those of ShlJS at
// each call (5.54, decisions 3 and 4). `get`, `set` and `unset` read and
// write its variables between the runs (brush.NAME, 5.54 stage 2): they
// wait for the thread, which is idle then, as ShlJS sees to.

use std::collections::{BTreeMap, HashSet};
use std::future::Future;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::task::Poll;

use brush_builtins::{BuiltinSet, ShellBuilderExt};
use brush_core::variables::{ShellValue, ShellVariable};
use brush_core::{Shell, SourceInfo};
use napi::bindgen_prelude::*;
use napi::JsDeferred;
use napi_derive::napi;

type Done = JsDeferred<i32, Box<dyn FnOnce(Env) -> Result<i32> + Send>>;

struct Job {
  text: String,
  cwd: String,
  env: Vec<(String, String)>,
  // NAME=value before brushroom (PLAN 5.54 stage 3): exported for this
  // text only.
  extra: Vec<(String, String)>,
  // The ends of the pipes that the text gets as its standard input, output
  // and error (|$, <$, >$, 2>$); None for those of ShlJS.
  files: [Option<brush_core::openfiles::OpenFile>; 3],
  stop: Arc<Stop>,
  done: Done,
}

// How a text is stopped: by Ctrl-C (interrupt) or by its BrushRun (stop),
// also before it begins.
struct Stop {
  stopped: AtomicBool,
  notify: tokio::sync::Notify,
}

// A variable as JavaScript gets and gives it: kind is "string" (value),
// "indexed" or "assoc" (keys and values, the indices as strings).
#[napi(object)]
pub struct BrushValue {
  pub kind: String,
  pub value: Option<String>,
  pub keys: Option<Vec<String>>,
  pub values: Option<Vec<String>>,
}

// What to do with a variable: read it, write it, or unset it.
enum VarOp {
  Get,
  Set(BrushValue),
  Unset,
}

type VarReply = std::sync::mpsc::Sender<std::result::Result<Option<BrushValue>, String>>;

enum Msg {
  Run(Job),
  Var(String, VarOp, VarReply),
}

// Set by SIGINT (Ctrl-C) or `interrupt` while a text runs.
static INTERRUPTED: AtomicBool = AtomicBool::new(false);

// The Stop of the text that runs, which `interrupt` wakes.
static RUNNING: Mutex<Option<Arc<Stop>>> = Mutex::new(None);

static JOBS: OnceLock<Mutex<tokio::sync::mpsc::UnboundedSender<Msg>>> = OnceLock::new();

// The thread of the shell, started by the first call.
fn jobs() -> &'static Mutex<tokio::sync::mpsc::UnboundedSender<Msg>> {
  JOBS.get_or_init(|| {
    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel::<Msg>();
    std::thread::Builder::new()
      .name("shljs-brush".into())
      .spawn(move || {
        let rt = tokio::runtime::Builder::new_current_thread()
          .enable_all()
          .build()
          .expect("shljs-brush: a tokio runtime");
        rt.block_on(async move {
          // tokio adds its handler of the console when brush first waits
          // for Ctrl-C, and the handler last added runs first: added here,
          // before that of a run (sigint::catch), it runs after it.
          #[cfg(windows)]
          let _ = tokio::signal::windows::ctrl_c();
          let built = Shell::builder()
            .default_builtins(BuiltinSet::BashMode)
            .kill_external_commands_on_drop(true)
            .build()
            .await;
          let mut shell = match built {
            Ok(s) => s,
            Err(e) => {
              let message = format!("brushroom: the shell could not start: {e}");
              while let Some(msg) = rx.recv().await {
                match msg {
                  Msg::Run(job) => job.done.reject(Error::from_reason(message.clone())),
                  Msg::Var(_, _, reply) => {
                    let _ = reply.send(Err(message.clone()));
                  }
                }
              }
              return;
            }
          };
          // The variables that brush exports of its own, not from the
          // environment of the process (HOME on Windows, SHLVL): they stay
          // (S9's review of shima3/shljs#251).
          let inherited: HashSet<String> = std::env::vars_os().map(|(k, _)| key(&k.to_string_lossy())).collect();
          let own: HashSet<String> = shell
            .env()
            .iter_exported()
            .map(|(k, _)| key(k))
            .filter(|k| !inherited.contains(k) && k != "PWD" && k != "OLDPWD")
            .collect();
          while let Some(msg) = rx.recv().await {
            match msg {
              Msg::Run(job) => {
                let r = run_job(&mut shell, &own, job.text, job.cwd, job.env, job.extra, job.files, job.stop).await;
                match r {
                  Ok(status) => job.done.resolve(Box::new(move |_| Ok(status))),
                  Err(message) => job.done.reject(Error::from_reason(message)),
                }
              }
              Msg::Var(name, op, reply) => {
                let _ = reply.send(var_op(&mut shell, &name, op));
              }
            }
          }
        });
      })
      .expect("shljs-brush: a thread");
    Mutex::new(tx)
  })
}

// A value of brush as JavaScript gets it; None for a variable that is
// declared but not set.
fn to_js(shell: &Shell, value: &ShellValue) -> Option<BrushValue> {
  let pairs = |keys: Vec<String>, values: Vec<String>, kind: &str| BrushValue {
    kind: kind.into(),
    value: None,
    keys: Some(keys),
    values: Some(values),
  };
  match value {
    ShellValue::Unset(_) => None,
    ShellValue::String(s) => Some(BrushValue { kind: "string".into(), value: Some(s.clone()), keys: None, values: None }),
    ShellValue::IndexedArray(m) => Some(pairs(m.keys().map(|k| k.to_string()).collect(), m.values().cloned().collect(), "indexed")),
    ShellValue::AssociativeArray(m) => Some(pairs(m.keys().cloned().collect(), m.values().cloned().collect(), "assoc")),
    ShellValue::Dynamic { getter, .. } => match getter(shell) {
      ShellValue::Dynamic { .. } => None,
      v => to_js(shell, &v),
    },
  }
}

// Reads, writes or unsets the global variable name (brush.NAME): an
// exported variable (an environment variable: ShlJS sets them at each run,
// but for brush's own, such as HOME on Windows) and a readonly one are not
// written or unset.
fn var_op(shell: &mut Shell, name: &str, op: VarOp) -> std::result::Result<Option<BrushValue>, String> {
  if let VarOp::Get = op {
    return Ok(shell.env_var(name).and_then(|v| to_js(shell, v.value())));
  }
  if let Some(var) = shell.env_var(name) {
    if var.is_readonly() {
      return Err(format!("{name} is readonly in the shell"));
    }
    if var.is_exported() {
      return Err(format!("{name} is an environment variable of the shell: write env.{name}"));
    }
  }
  match op {
    VarOp::Get => unreachable!(),
    VarOp::Unset => {
      shell.env_mut().unset(name).map_err(|e| e.to_string())?;
    }
    VarOp::Set(v) => {
      let keys = v.keys.unwrap_or_default();
      let values = v.values.unwrap_or_default();
      let value = match v.kind.as_str() {
        "string" => ShellValue::String(v.value.unwrap_or_default()),
        "indexed" => {
          let mut m = BTreeMap::new();
          for (k, x) in keys.into_iter().zip(values) {
            let i: u64 = k.parse().map_err(|_| format!("{k} is not an index"))?;
            m.insert(i, x);
          }
          ShellValue::IndexedArray(m)
        }
        "assoc" => ShellValue::AssociativeArray(keys.into_iter().zip(values).collect()),
        k => return Err(format!("{k} is not a kind of value")),
      };
      shell.set_env_global(name, ShellVariable::new(value)).map_err(|e| e.to_string())?;
    }
  }
  Ok(None)
}

// Sends a VarOp to the thread of the shell and waits for its answer.
fn var(name: String, op: VarOp) -> Result<Option<BrushValue>> {
  let (reply, answer) = std::sync::mpsc::channel();
  let tx = jobs().lock().map_err(|_| Error::from_reason("the shell is gone"))?;
  tx.send(Msg::Var(name, op, reply)).map_err(|_| Error::from_reason("the shell is gone"))?;
  drop(tx);
  match answer.recv() {
    Ok(Ok(v)) => Ok(v),
    Ok(Err(message)) => Err(Error::from_reason(message)),
    Err(_) => Err(Error::from_reason("the shell is gone")),
  }
}

/// Reads the variable name of the shell: undefined when it is not set.
#[napi]
pub fn get(name: String) -> Result<Option<BrushValue>> {
  var(name, VarOp::Get)
}

/// Writes the global variable name of the shell.
#[napi]
pub fn set(name: String, value: BrushValue) -> Result<()> {
  var(name, VarOp::Set(value)).map(|_| ())
}

/// Unsets the variable name of the shell.
#[napi]
pub fn unset(name: String) -> Result<()> {
  var(name, VarOp::Unset).map(|_| ())
}

// A name of an environment variable as it is compared: on Windows, the
// names are the same in any case.
fn key(name: &str) -> String {
  if cfg!(windows) {
    name.to_uppercase()
  } else {
    name.to_string()
  }
}

// The environment of ShlJS (process.env) in the shell: the exported
// variables are set to it, and those not in it are unset, but for those
// that brush exports of its own (own).
fn set_env(shell: &mut Shell, own: &HashSet<String>, env: &[(String, String)]) -> std::result::Result<(), String> {
  let names: HashSet<String> = env.iter().map(|(k, _)| key(k)).collect();
  let gone: Vec<String> = shell
    .env()
    .iter_exported()
    .map(|(k, _)| k.clone())
    .filter(|k| !names.contains(&key(k)) && !own.contains(&key(k)))
    .collect();
  for k in gone {
    let _ = shell.env_mut().unset(&k);
  }
  for (k, v) in env {
    let same = match shell.env_var(k) {
      Some(var) => var.is_exported() && matches!(var.value(), ShellValue::String(s) if s == v),
      None => false,
    };
    if same {
      continue;
    }
    let mut var = ShellVariable::new(v.as_str());
    var.export();
    // A readonly variable of the shell (as SHELLOPTS) keeps its value.
    let _ = shell.set_env_global(k, var);
  }
  Ok(())
}

#[allow(clippy::too_many_arguments)]
async fn run_job(
  shell: &mut Shell,
  own: &HashSet<String>,
  text: String,
  cwd: String,
  env: Vec<(String, String)>,
  extra: Vec<(String, String)>,
  files: [Option<brush_core::openfiles::OpenFile>; 3],
  stop: Arc<Stop>,
) -> std::result::Result<i32, String> {
  // Stopped before it began (its BrushRun): the pipes are closed.
  if stop.stopped.load(Ordering::SeqCst) {
    return Ok(-1);
  }
  let r = run_text(shell, own, &text, &cwd, &env, &extra, files, stop).await;
  // NAME=value before brushroom is for this text only.
  if !extra.is_empty() {
    set_env(shell, own, &env)?;
  }
  r
}

#[allow(clippy::too_many_arguments)]
async fn run_text(
  shell: &mut Shell,
  own: &HashSet<String>,
  text: &str,
  cwd: &str,
  env: &[(String, String)],
  extra: &[(String, String)],
  files: [Option<brush_core::openfiles::OpenFile>; 3],
  stop: Arc<Stop>,
) -> std::result::Result<i32, String> {
  let mut all: Vec<(String, String)> = env.iter().filter(|(k, _)| !extra.iter().any(|(e, _)| key(e) == key(k))).cloned().collect();
  all.extend(extra.iter().cloned());
  set_env(shell, own, &all)?;
  if shell.working_dir() != std::path::Path::new(cwd) {
    shell
      .set_working_dir(cwd)
      .map_err(|e| format!("brushroom: cd {cwd}: {e}"))?;
  }
  // PWD and OLDPWD as ShlJS has them (cd sets them, PLAN 5.21); without
  // them, PWD is the working directory and OLDPWD is unset, also after a cd
  // in the text before (S9's review of shima3/shljs#251).
  for k in ["PWD", "OLDPWD"] {
    match env.iter().find(|(n, _)| key(n) == k) {
      Some((_, v)) => {
        let mut var = ShellVariable::new(v.as_str());
        var.export();
        let _ = shell.set_env_global(k, var);
      }
      None if k == "PWD" => {
        let mut var = ShellVariable::new(cwd);
        var.export();
        let _ = shell.set_env_global(k, var);
      }
      None => {
        let _ = shell.env_mut().unset(k);
      }
    }
  }
  INTERRUPTED.store(false, Ordering::SeqCst);
  let saved = sigint::catch();
  let mut params = shell.default_exec_params();
  for (fd, file) in files.into_iter().enumerate() {
    if let Some(file) = file {
      params.set_fd(fd as brush_core::ShellFd, file);
    }
  }
  *RUNNING.lock().unwrap() = Some(stop.clone());
  // Ctrl-C drops the run, as bash leaves the rest of a script after a
  // command that SIGINT ended; brush leaves the functions and scopes it
  // entered when its future is dropped. brush itself would go on to the
  // next command at once, when the child ends: the flag, which the handler
  // of SIGINT sets before that, is looked at first whenever the run wakes.
  let mut notified = Box::pin(stop.notify.notified());
  let interrupted = std::future::poll_fn(|cx| {
    if INTERRUPTED.load(Ordering::SeqCst) || stop.stopped.load(Ordering::SeqCst) || notified.as_mut().poll(cx).is_ready() {
      Poll::Ready(())
    } else {
      Poll::Pending
    }
  });
  let source = SourceInfo::default();
  let result = tokio::select! {
    biased;
    _ = interrupted => None,
    r = shell.run_string(text, &source, &params) => Some(r),
  };
  *RUNNING.lock().unwrap() = None;
  // brush waits for SIGINT while a child runs (tokio's ctrl_c), whose
  // handler does not chain to the default action: without this, Ctrl-C
  // would no longer end ShlJS after the first brushroom.
  sigint::restore(saved);
  // The pipes of the text are closed here (params), before its status is
  // given.
  drop(params);
  let result = if INTERRUPTED.load(Ordering::SeqCst) || stop.stopped.load(Ordering::SeqCst) { None } else { result };
  match result {
    None => Ok(-1),
    Some(Ok(r)) => Ok(i32::from(u8::from(r.exit_code))),
    Some(Err(e)) => Err(format!("brushroom: {e}")),
  }
}

// While a text runs, SIGINT sets INTERRUPTED and goes on to the handler
// that was there (that of Node.js, as ShlJS listens to SIGINT then). After
// it, the handler that was there is put back: brush waits for SIGINT with
// tokio, whose handler does not go on to the default action, and Ctrl-C
// would no longer end ShlJS.
#[cfg(unix)]
mod sigint {
  use std::sync::atomic::Ordering;

  pub struct Saved(libc::sigaction);
  static mut PREV: Option<libc::sigaction> = None;

  extern "C" fn handler(sig: libc::c_int, info: *mut libc::siginfo_t, data: *mut libc::c_void) {
    super::INTERRUPTED.store(true, Ordering::SeqCst);
    // SAFETY: PREV is written only while this handler is not installed.
    let prev = unsafe { *std::ptr::addr_of!(PREV) };
    if let Some(prev) = prev {
      let f = prev.sa_sigaction;
      if f == libc::SIG_DFL || f == libc::SIG_IGN {
        return;
      }
      unsafe {
        if prev.sa_flags & libc::SA_SIGINFO != 0 {
          let f: extern "C" fn(libc::c_int, *mut libc::siginfo_t, *mut libc::c_void) = std::mem::transmute(f);
          f(sig, info, data);
        } else {
          let f: extern "C" fn(libc::c_int) = std::mem::transmute(f);
          f(sig);
        }
      }
    }
  }

  pub fn catch() -> Option<Saved> {
    unsafe {
      let mut old: libc::sigaction = std::mem::zeroed();
      if libc::sigaction(libc::SIGINT, std::ptr::null(), &mut old) != 0 {
        return None;
      }
      *std::ptr::addr_of_mut!(PREV) = Some(old);
      let mut new: libc::sigaction = std::mem::zeroed();
      new.sa_sigaction = handler as *const () as usize;
      new.sa_flags = libc::SA_SIGINFO | libc::SA_RESTART;
      libc::sigemptyset(&mut new.sa_mask);
      libc::sigaction(libc::SIGINT, &new, std::ptr::null_mut());
      Some(Saved(old))
    }
  }

  pub fn restore(saved: Option<Saved>) {
    if let Some(Saved(old)) = saved {
      unsafe {
        libc::sigaction(libc::SIGINT, &old, std::ptr::null_mut());
      }
    }
  }
}

// On Windows, Ctrl-C is CTRL_C_EVENT to every process of the console, and
// the handlers of the console run from the one added last, until one
// returns TRUE. tokio's, which brush has while it waits for a child, returns
// TRUE, so that Node.js (and its SIGINT) may not hear of it: the shell
// thread adds tokio's first, and while a text runs, this handler, added
// after it, sets INTERRUPTED and returns FALSE. It runs in a thread that the
// system starts, before the child ends and brush goes on to the next command
// (S9 in shima3/shljs#253).
#[cfg(windows)]
mod sigint {
  use std::sync::atomic::Ordering;

  type Handler = unsafe extern "system" fn(u32) -> i32;

  #[link(name = "kernel32")]
  extern "system" {
    fn SetConsoleCtrlHandler(handler: Option<Handler>, add: i32) -> i32;
  }

  const CTRL_C_EVENT: u32 = 0;
  const CTRL_BREAK_EVENT: u32 = 1;

  pub struct Saved;

  unsafe extern "system" fn handler(event: u32) -> i32 {
    if event == CTRL_C_EVENT || event == CTRL_BREAK_EVENT {
      super::INTERRUPTED.store(true, Ordering::SeqCst);
    }
    0
  }

  pub fn catch() -> Option<Saved> {
    // SAFETY: handler is a function of the right type that lives as long as
    // the process.
    if unsafe { SetConsoleCtrlHandler(Some(handler), 1) } != 0 {
      Some(Saved)
    } else {
      None
    }
  }

  pub fn restore(saved: Option<Saved>) {
    if saved.is_some() {
      // SAFETY: as in catch.
      unsafe {
        SetConsoleCtrlHandler(Some(handler), 0);
      }
    }
  }
}

#[cfg(not(any(unix, windows)))]
mod sigint {
  pub struct Saved;
  pub fn catch() -> Option<Saved> {
    None
  }
  pub fn restore(_: Option<Saved>) {}
}

/// Stops the text that runs (on Ctrl-C): its call gives -1.
#[napi]
pub fn interrupt() {
  if let Some(stop) = RUNNING.lock().unwrap().as_ref() {
    INTERRUPTED.store(true, Ordering::SeqCst);
    stop.notify.notify_one();
  }
}

/// A text sent by `start`: `stop()` stops it, also before it begins; its
/// call then gives -1.
#[napi]
pub struct BrushRun {
  stop: Arc<Stop>,
}

#[napi]
impl BrushRun {
  #[napi]
  pub fn stop(&self) {
    self.stop.stopped.store(true, Ordering::SeqCst);
    self.stop.notify.notify_one();
  }
}

fn pairs_of(v: Vec<Vec<String>>) -> Vec<(String, String)> {
  v.into_iter()
    .filter_map(|p| match p.as_slice() {
      [k, v] => Some((k.clone(), v.clone())),
      _ => None,
    })
    .collect()
}

fn send(job: Job) {
  let tx = match jobs().lock() {
    Ok(tx) => tx,
    Err(_) => {
      job.done.reject(Error::from_reason("brushroom: the shell is gone"));
      return;
    }
  };
  if let Err(e) = tx.send(Msg::Run(job)) {
    if let Msg::Run(job) = e.0 {
      job.done.reject(Error::from_reason("brushroom: the shell is gone"));
    }
  }
}

fn new_stop() -> Arc<Stop> {
  Arc::new(Stop { stopped: AtomicBool::new(false), notify: tokio::sync::Notify::new() })
}

/// Runs the bash text in the shell, in the working directory cwd with the
/// environment env (pairs of a name and a value), and the standard input,
/// output and error of the process; the promise gives its status, or -1
/// when Ctrl-C stopped it. The shell runs one text at a time: the calls
/// wait in turn.
#[napi]
pub fn run<'a>(env_js: &'a Env, text: String, cwd: String, env: Vec<Vec<String>>) -> Result<Object<'a>> {
  let (done, promise) = env_js.create_deferred::<i32, Box<dyn FnOnce(Env) -> Result<i32> + Send>>()?;
  send(Job { text, cwd, env: pairs_of(env), extra: Vec::new(), files: [None, None, None], stop: new_stop(), done });
  Ok(promise)
}

/// As `run`, with extra (pairs, NAME=value before brushroom) in the
/// environment of this text only, and pipes for the standard input, output
/// and error whose io is true (PLAN 5.54 stage 3). Gives { done, fds, run }:
/// done is the promise of the status (-1 when it was stopped), fds the file
/// descriptors of the ends of the pipes that ShlJS has (the one it writes
/// for 0, those it reads for 1 and 2; -1 where io is false), and run the
/// BrushRun. The descriptors are ShlJS's to close.
#[napi]
pub fn start<'a>(env_js: &'a Env, text: String, cwd: String, env: Vec<Vec<String>>, extra: Vec<Vec<String>>, io: Vec<bool>) -> Result<Object<'a>> {
  let mut files: [Option<brush_core::openfiles::OpenFile>; 3] = [None, None, None];
  // The ends of ShlJS stay owned until all pipes are made: if one cannot
  // be made, those before are closed (S9's review of shima3/shljs#256).
  let mut ours: Vec<Option<Ours>> = vec![None, None, None];
  for fd in 0..3 {
    if !io.get(fd).copied().unwrap_or(false) {
      continue;
    }
    let (theirs, end) = pipe_end(fd == 0)?;
    files[fd] = Some(theirs);
    ours[fd] = Some(end);
  }
  let fds: Vec<i64> = ours.into_iter().map(|o| o.map_or(-1, raw_fd)).collect();
  let (done, promise) = env_js.create_deferred::<i32, Box<dyn FnOnce(Env) -> Result<i32> + Send>>()?;
  let stop = new_stop();
  let handle = BrushRun { stop: stop.clone() };
  send(Job { text, cwd, env: pairs_of(env), extra: pairs_of(extra), files, stop, done });
  let mut obj = Object::new(env_js)?;
  obj.set_named_property("done", promise)?;
  obj.set_named_property("fds", fds)?;
  obj.set_named_property("run", handle)?;
  Ok(obj)
}

// The end of a pipe that ShlJS gets (none yet on Windows).
#[cfg_attr(not(unix), allow(dead_code))]
enum Ours {
  Reader(std::io::PipeReader),
  Writer(std::io::PipeWriter),
}

// A pipe: the end that brush gets (the read end for its standard input,
// input true, else the write end), and the other.
#[cfg(unix)]
fn pipe_end(input: bool) -> Result<(brush_core::openfiles::OpenFile, Ours)> {
  let (reader, writer) = std::io::pipe().map_err(|e| Error::from_reason(format!("brushroom: a pipe: {e}")))?;
  Ok(if input {
    (reader.into(), Ours::Writer(writer))
  } else {
    (writer.into(), Ours::Reader(reader))
  })
}

// The file descriptor of an end, which ShlJS closes from now on.
#[cfg(unix)]
fn raw_fd(end: Ours) -> i64 {
  use std::os::fd::IntoRawFd;
  i64::from(match end {
    Ours::Reader(r) => r.into_raw_fd(),
    Ours::Writer(w) => w.into_raw_fd(),
  })
}

#[cfg(not(unix))]
fn pipe_end(_input: bool) -> Result<(brush_core::openfiles::OpenFile, Ours)> {
  Err(Error::from_reason("brushroom: |$, <$, >$ and 2>$ are not made on this OS yet; use bashroom"))
}

#[cfg(not(unix))]
fn raw_fd(end: Ours) -> i64 {
  drop(end);
  -1
}
