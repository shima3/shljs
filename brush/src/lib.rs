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

use pipes::Waiting;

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
  // On Windows, the named pipes among files, which ShlJS connects to: the
  // text waits for that before it runs.
  connect: Vec<Waiting>,
  stop: Arc<Stop>,
  done: Done,
}

// How a text is stopped: by Ctrl-C (interrupt) or by its BrushRun (stop),
// also before it begins.
struct Stop {
  stopped: AtomicBool,
  notify: tokio::sync::Notify,
  // The names of the named pipes of the text (Windows), which the text may
  // be waiting on.
  pipes: Vec<String>,
}

impl Stop {
  // Stops the text: also its wait for ShlJS to connect to its named pipes
  // (Windows), which a client of the addon's own ends (M4's review of
  // shima3/shljs#257).
  fn stop(&self) {
    self.notify.notify_one();
    for name in &self.pipes {
      pipes::unblock(name);
    }
  }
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

// What to do with a variable: read it, write it, or unset it; or read the
// working directory of the shell (Cwd, with no name).
enum VarOp {
  Get,
  Cwd,
  Set(BrushValue),
  Unset,
}

type VarReply = std::sync::mpsc::Sender<std::result::Result<Option<BrushValue>, String>>;

enum Msg {
  Run(Job),
  Var(String, VarOp, VarReply),
  Names(std::sync::mpsc::Sender<Vec<String>>),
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
                  Msg::Names(reply) => {
                    let _ = reply.send(Vec::new());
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
                let r = run_job(&mut shell, &own, job.text, job.cwd, job.env, job.extra, job.files, job.connect, job.stop).await;
                match r {
                  Ok(status) => job.done.resolve(Box::new(move |_| Ok(status))),
                  Err(message) => job.done.reject(Error::from_reason(message)),
                }
              }
              Msg::Var(name, op, reply) => {
                let _ = reply.send(var_op(&mut shell, &name, op));
              }
              Msg::Names(reply) => {
                let _ = reply.send(shell_names(&shell));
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
  if let VarOp::Cwd = op {
    let dir = shell.working_dir().to_string_lossy().into_owned();
    return Ok(Some(BrushValue { kind: "string".into(), value: Some(dir), keys: None, values: None }));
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
    VarOp::Get | VarOp::Cwd => unreachable!(),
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

/// The working directory of the shell, which cd in a text changes: not PWD,
/// which ShlJS sets from its environment at each run (on Windows, Git Bash
/// gives one of its own, S9's review of shima3/shljs#268).
#[napi]
pub fn cwd() -> Result<String> {
  Ok(var(String::new(), VarOp::Cwd)?.and_then(|v| v.value).unwrap_or_default())
}

/// Unsets the variable name of the shell.
#[napi]
pub fn unset(name: String) -> Result<()> {
  var(name, VarOp::Unset).map(|_| ())
}

// The aliases, functions, enabled built-ins and reserved words of the shell.
fn shell_names(shell: &Shell) -> Vec<String> {
  let mut names: Vec<String> = RESERVED.iter().map(|w| w.to_string()).collect();
  names.extend(shell.aliases().keys().cloned());
  names.extend(shell.funcs().iter().map(|(name, _)| name.clone()));
  names.extend(shell.builtins().iter().filter(|(_, b)| b.is_enabled()).map(|(name, _)| name.to_string()));
  names
}

/// The names of commands that the shell has of its own, for Tab in
/// shljs --brush (PLAN 5.54, 12). It waits for the text that runs.
#[napi]
pub fn names() -> Result<Vec<String>> {
  let (reply, answer) = std::sync::mpsc::channel();
  let tx = jobs().lock().map_err(|_| Error::from_reason("the shell is gone"))?;
  tx.send(Msg::Names(reply)).map_err(|_| Error::from_reason("the shell is gone"))?;
  drop(tx);
  answer.recv().map_err(|_| Error::from_reason("the shell is gone"))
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
  connect: Vec<Waiting>,
  stop: Arc<Stop>,
) -> std::result::Result<i32, String> {
  // Stopped before it began (its BrushRun): the pipes are closed.
  if stop.stopped.load(Ordering::SeqCst) {
    return Ok(-1);
  }
  // The named pipes (Windows): ShlJS connects to them when start returns.
  // files, which own them, live till the end of run_text.
  // Ctrl-C and stop() during the wait end it (Stop::stop).
  *RUNNING.lock().unwrap() = Some(stop.clone());
  INTERRUPTED.store(false, Ordering::SeqCst);
  for w in &connect {
    if let Err(e) = pipes::wait(w) {
      *RUNNING.lock().unwrap() = None;
      return Err(e);
    }
  }
  if stop.stopped.load(Ordering::SeqCst) || INTERRUPTED.load(Ordering::SeqCst) {
    *RUNNING.lock().unwrap() = None;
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
  // exec without a command leaves all the files of the text in the shell,
  // also the pipes of >$ and 2>$, whose readers would then see no end: the
  // files of the shell are put back after the text (shima3/shljs#270).
  let kept = shell.open_files().clone();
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
  // next command at once, when the child ends; this is looked at first
  // whenever the run wakes. The flag may not be set yet then: the handler of
  // SIGINT runs on any thread of the process, which may run later than this
  // one (shima3/shljs#264). So, as bash does, a child that SIGINT ended
  // counts as Ctrl-C too: it is looked at before brush reaps it.
  let mut notified = Box::pin(stop.notify.notified());
  let interrupted = std::future::poll_fn(|cx| {
    if INTERRUPTED.load(Ordering::SeqCst) || stop.stopped.load(Ordering::SeqCst) || notified.as_mut().poll(cx).is_ready() {
      Poll::Ready(())
    } else if sigint::child_ended_by_it() {
      INTERRUPTED.store(true, Ordering::SeqCst);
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
  *shell.open_files_mut() = kept;
  let result = if INTERRUPTED.load(Ordering::SeqCst) || stop.stopped.load(Ordering::SeqCst) { None } else { result };
  match result {
    None => Ok(-1),
    // exit (not in a subshell) ends the shell: 256 is added, for the
    // interactive mode of brush (shljs --brush, PLAN 5.54), which ends then.
    Some(Ok(r)) => Ok(i32::from(u8::from(r.exit_code)) + if r.is_exit() { 256 } else { 0 }),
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
      // A handler that is to run once (SA_RESETHAND, as the one with which
      // Node.js ends on SIGINT when nothing listens to it): the default
      // action comes back first, as the system would do, so that its raise
      // ends the process instead of coming back here (shima3/shljs#264).
      if prev.sa_flags & libc::SA_RESETHAND != 0 {
        unsafe {
          let mut dfl: libc::sigaction = std::mem::zeroed();
          dfl.sa_sigaction = libc::SIG_DFL;
          libc::sigaction(libc::SIGINT, &dfl, std::ptr::null_mut());
        }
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

  // Whether a child of the process has ended by SIGINT and is not reaped
  // yet: it is looked at without reaping it (WNOWAIT), so brush still gets
  // its status.
  pub fn child_ended_by_it() -> bool {
    unsafe {
      let mut info: libc::siginfo_t = std::mem::zeroed();
      if libc::waitid(libc::P_ALL, 0, &mut info, libc::WEXITED | libc::WNOHANG | libc::WNOWAIT) != 0 {
        return false;
      }
      info.si_pid() != 0 && (info.si_code == libc::CLD_KILLED || info.si_code == libc::CLD_DUMPED) && info.si_status() == libc::SIGINT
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

  // The handler runs before the child ends (above).
  pub fn child_ended_by_it() -> bool {
    false
  }
}

#[cfg(not(any(unix, windows)))]
mod sigint {
  pub struct Saved;
  pub fn catch() -> Option<Saved> {
    None
  }
  pub fn restore(_: Option<Saved>) {}
  pub fn child_ended_by_it() -> bool {
    false
  }
}

/// A text of shljs --brush without its forms `<$ x`, `>$ x` and `2>$ x`.
#[napi(object)]
pub struct BrushForms {
  /// The bash text, without the forms.
  pub text: String,
  /// The forms, and a `&` after them, as one writes them after
  /// `$ brushroom cmd` in a script; empty when there are none.
  pub forms: String,
  /// Whether a form stands where none can: then nothing is to run.
  pub wrong: bool,
}

/// Takes the forms `<$ x`, `>$ x` and `2>$ x` off the end of the last
/// command of a text of shljs --brush (PLAN 5.54, 11). The tokenizer of brush
/// passes over quotes, comments, `$(...)` and the bodies of here-documents
/// (S9 in shima3/shljs#269).
#[napi]
pub fn split_forms(text: String) -> BrushForms {
  use brush_parser::Token;
  let none = |text| BrushForms { text, forms: String::new(), wrong: false };
  // What brush cannot read, brush tells.
  let Ok(tokens) = brush_parser::tokenize_str(&text) else {
    return none(text);
  };
  let span = |t: &Token| (t.location().start.byte_offset, t.location().end.byte_offset);
  let is_op = |t: &Token, s: &str| matches!(t, Token::Operator(o, _) if o == s);
  // After `<<` come its word, the body and the word that ends it, in this
  // order, though the body stands after the line: the body and the end are
  // no part of the line.
  let mut line: Vec<&Token> = Vec::new();
  let mut i = 0;
  while i < tokens.len() {
    line.push(&tokens[i]);
    if is_op(&tokens[i], "<<") || is_op(&tokens[i], "<<-") {
      line.extend(tokens.get(i + 1));
      i += 3;
    }
    i += 1;
  }
  let mut forms = String::new();
  let mut cut: Option<(usize, usize)> = None;
  let mut wrong = false;
  let mut bg = false;
  let mut i = 0;
  while i < line.len() {
    let t = line[i];
    // The 2 of `2>$ x` is a word of its own, right before the `>`.
    let number = match (t, line.get(i + 1)) {
      (Token::Word(w, _), Some(next)) if w.bytes().all(|b| b.is_ascii_digit()) && span(t).1 == span(next).0 => Some(w.as_str()),
      _ => None,
    };
    let at = if number.is_some() { i + 1 } else { i };
    let op = line[at];
    let dollar = line.get(at + 1).filter(|d| matches!(d, Token::Word(w, _) if w == "$") && span(op).1 == span(d).0);
    if (is_op(op, "<") || is_op(op, ">")) && dollar.is_some() {
      let name = match line.get(at + 2) {
        Some(Token::Word(w, _)) if is_name(w) => w,
        _ => {
          wrong = true;
          break;
        }
      };
      let sign = match (number, op.to_str()) {
        (None, o) => o.to_string(),
        (Some("2"), ">") => "2>".to_string(),
        _ => {
          wrong = true;
          break;
        }
      };
      // Nothing before it: there is no command. After a `&`: too late.
      if i == 0 || bg {
        wrong = true;
        break;
      }
      forms.push_str(&format!(" {sign}$ {name}"));
      cut = Some((cut.map_or(span(t).0, |c| c.0), span(line[at + 2]).1));
      i = at + 3;
      continue;
    }
    if let Some(c) = cut {
      if is_op(t, "&") && !bg {
        bg = true;
        forms.push_str(" &");
        cut = Some((c.0, span(t).1));
      } else if !is_op(t, "\n") {
        wrong = true;
        break;
      }
    }
    i += 1;
  }
  match cut {
    Some((from, to)) if !wrong => BrushForms { text: format!("{}{}", &text[..from], &text[to..]), forms, wrong },
    _ => BrushForms { text, forms: String::new(), wrong },
  }
}

// The reserved words of bash.
const RESERVED: [&str; 21] = [
  "!", "[[", "]]", "case", "coproc", "do", "done", "elif", "else", "esac", "fi", "for", "function", "if", "in", "select", "then", "time", "until", "while", "{",
];

/// The word that text ends with, when it stands where the name of a command
/// does (PLAN 5.54, 12); None for another word, an empty one, and one with
/// more than the plain characters of a name.
#[napi]
pub fn command_word(text: String) -> Option<String> {
  use brush_parser::Token;
  // An open quote or `$(` is an error: no name of a command to complete.
  let tokens = brush_parser::tokenize_str(&text).ok()?;
  let (last, before) = tokens.split_last()?;
  let word = match last {
    Token::Word(w, span) if span.end.byte_offset == text.len() => w,
    _ => return None,
  };
  if !word.chars().all(|c| c.is_alphanumeric() || "_-.+[]!{:@%^,".contains(c)) {
    return None;
  }
  let mut command = true;
  // The word after `<` or `>` is a file: what comes after it is as before.
  let mut file = false;
  for t in before {
    match t {
      Token::Operator(o, _) => match o.as_str() {
        "|" | "|&" | "||" | "&&" | "&" | ";" | ";;" | ";&" | ";;&" | "(" | ")" | "\n" => {
          command = true;
          file = false;
        }
        _ => file = true,
      },
      Token::Word(_, _) if file => file = false,
      Token::Word(w, _) if command => {
        let starts = matches!(w.as_str(), "!" | "{" | "do" | "elif" | "else" | "if" | "then" | "time" | "until" | "while");
        let assigns = w.split_once('=').is_some_and(|(name, _)| is_bash_name(name.strip_suffix('+').unwrap_or(name)));
        command = starts || assigns;
      }
      Token::Word(_, _) => {}
    }
  }
  (command && !file).then(|| word.clone())
}

// A name of a variable of bash.
fn is_bash_name(w: &str) -> bool {
  w.starts_with(|c: char| c.is_ascii_alphabetic() || c == '_') && w.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
}

// A name of JavaScript, as the transpiler takes one after `>$` of brushroom.
fn is_name(w: &str) -> bool {
  let mut c = w.chars();
  c.next().is_some_and(|c| c.is_ascii_alphabetic() || c == '_' || c == '$') && c.all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '$')
}

/// Whether the bash text stops at the end of the input, as a line of
/// `if` without `fi`, an open quote, or a here-document without its end:
/// the interactive mode of brush (shljs --brush, PLAN 5.54) reads on.
#[napi]
pub fn incomplete(text: String) -> bool {
  // A line that ends with a \ goes on, as in bash (brush takes the \ and
  // the newline away, and the text before is whole).
  let line = text.strip_suffix('\n').unwrap_or(&text);
  if line.chars().rev().take_while(|&c| c == '\\').count() % 2 == 1 {
    return true;
  }
  let options = brush_parser::ParserOptions::default();
  let mut parser = brush_parser::Parser::new(std::io::BufReader::new(text.as_bytes()), &options);
  match parser.parse_program() {
    Err(brush_parser::ParseError::ParsingAtEndOfInput) => true,
    Err(brush_parser::ParseError::Tokenizing { inner, .. }) => inner.is_incomplete(),
    _ => false,
  }
}

/// Stops the text that runs (on Ctrl-C): its call gives -1.
#[napi]
pub fn interrupt() {
  if let Some(stop) = RUNNING.lock().unwrap().as_ref() {
    INTERRUPTED.store(true, Ordering::SeqCst);
    stop.stop();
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
    self.stop.stop();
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

fn new_stop(pipes: Vec<String>) -> Arc<Stop> {
  Arc::new(Stop { stopped: AtomicBool::new(false), notify: tokio::sync::Notify::new(), pipes })
}

/// Runs the bash text in the shell, in the working directory cwd with the
/// environment env (pairs of a name and a value), and the standard input,
/// output and error of the process; the promise gives its status, or -1
/// when Ctrl-C stopped it. The shell runs one text at a time: the calls
/// wait in turn.
#[napi]
pub fn run<'a>(env_js: &'a Env, text: String, cwd: String, env: Vec<Vec<String>>) -> Result<Object<'a>> {
  let (done, promise) = env_js.create_deferred::<i32, Box<dyn FnOnce(Env) -> Result<i32> + Send>>()?;
  send(Job { text, cwd, env: pairs_of(env), extra: Vec::new(), files: [None, None, None], connect: Vec::new(), stop: new_stop(Vec::new()), done });
  Ok(promise)
}

/// As `run`, with extra (pairs, NAME=value before brushroom) in the
/// environment of this text only, and pipes for the standard input, output
/// and error whose io is true (PLAN 5.54 stage 3). Gives
/// { done, fds, names, run }: done is the promise of the status (-1 when it
/// was stopped), and run the BrushRun. On Unix, fds are the file
/// descriptors of the ends of the pipes that ShlJS has (the one it writes
/// for 0, those it reads for 1 and 2; -1 where io is false), which are
/// ShlJS's to close. On Windows, names are the names of named pipes, which
/// ShlJS connects to ("" where io is false); fds are all -1.
#[napi]
pub fn start<'a>(env_js: &'a Env, text: String, cwd: String, env: Vec<Vec<String>>, extra: Vec<Vec<String>>, io: Vec<bool>) -> Result<Object<'a>> {
  let mut files: [Option<brush_core::openfiles::OpenFile>; 3] = [None, None, None];
  let mut ours: Vec<Option<pipes::Ours>> = vec![None, None, None];
  let mut connect = Vec::new();
  for fd in 0..3 {
    if !io.get(fd).copied().unwrap_or(false) {
      continue;
    }
    // On an error, the pipes made before it are closed as files and ours
    // are dropped.
    let (theirs, end, waiting) = pipes::make(fd)?;
    files[fd] = Some(theirs);
    ours[fd] = Some(end);
    connect.extend(waiting);
  }
  let fds: Vec<i64> = ours.iter_mut().map(|o| o.take().map_or(-1, pipes::Ours::into_fd)).collect();
  let names: Vec<String> = (0..3).map(|fd| connect.iter().find(|w| w.fd == fd).map_or_else(String::new, |w| w.name.clone())).collect();
  let (done, promise) = env_js.create_deferred::<i32, Box<dyn FnOnce(Env) -> Result<i32> + Send>>()?;
  let stop = new_stop(connect.iter().map(|w| w.name.clone()).collect());
  let handle = BrushRun { stop: stop.clone() };
  send(Job { text, cwd, env: pairs_of(env), extra: pairs_of(extra), files, connect, stop, done });
  let mut obj = Object::new(env_js)?;
  obj.set_named_property("done", promise)?;
  obj.set_named_property("fds", fds)?;
  obj.set_named_property("names", names)?;
  obj.set_named_property("run", handle)?;
  Ok(obj)
}

// The pipes of |$, <$, >$ and 2>$ (PLAN 5.54 stage 3). make(fd) gives the
// end that brush gets (the read end for its standard input, fd 0, else the
// write end), the other end for ShlJS (Ours), and, on Windows, the named
// pipe that the text waits on before it runs (Waiting).
#[cfg(unix)]
mod pipes {
  use napi::{Error, Result};
  use std::os::fd::{IntoRawFd, OwnedFd};

  // Closed when dropped, till into_fd gives it to ShlJS.
  pub struct Ours(OwnedFd);

  impl Ours {
    pub fn into_fd(self) -> i64 {
      i64::from(self.0.into_raw_fd())
    }
  }

  pub struct Waiting {
    pub fd: usize,
    pub name: String,
  }

  pub fn make(fd: usize) -> Result<(brush_core::openfiles::OpenFile, Ours, Option<Waiting>)> {
    let (reader, writer) = std::io::pipe().map_err(|e| Error::from_reason(format!("brushroom: a pipe: {e}")))?;
    Ok(if fd == 0 {
      (reader.into(), Ours(writer.into()), None)
    } else {
      (writer.into(), Ours(reader.into()), None)
    })
  }

  pub fn wait(_: &Waiting) -> std::result::Result<(), String> {
    Ok(())
  }

  pub fn unblock(_: &str) {}
}

// On Windows, a file descriptor cannot go to Node.js, whose C runtime has
// its own: the addon makes a named pipe of one instance (the server end,
// which brush gets), and ShlJS connects to it by its name with net.connect
// (S9, shima3/shljs#256). The handle is not inherited; brush duplicates it
// for an external command, as it does a file.
#[cfg(windows)]
mod pipes {
  use napi::{Error, Result};
  use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};
  use std::sync::atomic::{AtomicU64, Ordering};

  type Handle = *mut std::ffi::c_void;

  #[link(name = "kernel32")]
  extern "system" {
    fn CreateNamedPipeW(name: *const u16, open_mode: u32, pipe_mode: u32, max_instances: u32, out_size: u32, in_size: u32, timeout: u32, security: *mut std::ffi::c_void) -> Handle;
    fn ConnectNamedPipe(pipe: Handle, overlapped: *mut std::ffi::c_void) -> i32;
    fn GetNamedPipeClientProcessId(pipe: Handle, pid: *mut u32) -> i32;
    fn CreateFileW(name: *const u16, access: u32, share: u32, security: *mut std::ffi::c_void, disposition: u32, flags: u32, template: Handle) -> Handle;
    fn CloseHandle(handle: Handle) -> i32;
  }

  const PIPE_ACCESS_INBOUND: u32 = 0x1;
  const PIPE_ACCESS_OUTBOUND: u32 = 0x2;
  const FILE_FLAG_FIRST_PIPE_INSTANCE: u32 = 0x0008_0000;
  const PIPE_REJECT_REMOTE_CLIENTS: u32 = 0x8;
  const ERROR_PIPE_CONNECTED: i32 = 535;
  // The client connected and has closed already (ShlJS gave no input).
  const ERROR_NO_DATA: i32 = 232;

  static COUNT: AtomicU64 = AtomicU64::new(0);

  pub struct Ours;

  impl Ours {
    pub fn into_fd(self) -> i64 {
      -1
    }
  }

  // The handle is owned by the OpenFile in the files of the Job, which
  // lives longer than the wait.
  pub struct Waiting {
    pub fd: usize,
    pub name: String,
    handle: usize,
  }

  pub fn make(fd: usize) -> Result<(brush_core::openfiles::OpenFile, Ours, Option<Waiting>)> {
    let name = format!(r"\\.\pipe\shljs-brush-{}-{}", std::process::id(), COUNT.fetch_add(1, Ordering::SeqCst));
    let wide: Vec<u16> = name.encode_utf16().chain(std::iter::once(0)).collect();
    let access = if fd == 0 { PIPE_ACCESS_INBOUND } else { PIPE_ACCESS_OUTBOUND };
    // SAFETY: wide is a NUL-terminated string; with no security attributes,
    // the handle is not inherited.
    let h = unsafe { CreateNamedPipeW(wide.as_ptr(), access | FILE_FLAG_FIRST_PIPE_INSTANCE, PIPE_REJECT_REMOTE_CLIENTS, 1, 65536, 65536, 0, std::ptr::null_mut()) };
    if h as isize == -1 {
      return Err(Error::from_reason(format!("brushroom: a named pipe: {}", std::io::Error::last_os_error())));
    }
    // SAFETY: h is a handle that CreateNamedPipeW has just given.
    let owned = unsafe { OwnedHandle::from_raw_handle(h) };
    let handle = owned.as_raw_handle() as usize;
    let file: brush_core::openfiles::OpenFile = if fd == 0 { std::io::PipeReader::from(owned).into() } else { std::io::PipeWriter::from(owned).into() };
    Ok((file, Ours, Some(Waiting { fd, name, handle })))
  }

  // Waits for a client to connect, and sees that it is this process:
  // ShlJS, or unblock. The name can be guessed, and with the default
  // security another user could connect first and read the output (M4's
  // review of shima3/shljs#257).
  pub fn wait(w: &Waiting) -> std::result::Result<(), String> {
    // SAFETY: the handle is open (see Waiting).
    if unsafe { ConnectNamedPipe(w.handle as Handle, std::ptr::null_mut()) } == 0 {
      let e = std::io::Error::last_os_error();
      if !matches!(e.raw_os_error(), Some(ERROR_PIPE_CONNECTED) | Some(ERROR_NO_DATA)) {
        return Err(format!("brushroom: {}: {e}", w.name));
      }
    }
    let mut pid = 0u32;
    // SAFETY: as above; pid is a u32 to write.
    let known = unsafe { GetNamedPipeClientProcessId(w.handle as Handle, &mut pid) } != 0;
    if known && pid != std::process::id() {
      return Err(format!("brushroom: {}: another process (pid {pid}) connected to it", w.name));
    }
    Ok(())
  }

  // Ends the wait of a text that is stopped: connects to the pipe and
  // closes it at once. Does nothing when ShlJS has connected already (the
  // pipe is busy) or when it is gone.
  pub fn unblock(name: &str) {
    const GENERIC_READ: u32 = 0x8000_0000;
    const GENERIC_WRITE: u32 = 0x4000_0000;
    const OPEN_EXISTING: u32 = 3;
    let wide: Vec<u16> = name.encode_utf16().chain(std::iter::once(0)).collect();
    for access in [GENERIC_READ, GENERIC_WRITE] {
      // SAFETY: wide is a NUL-terminated string.
      let h = unsafe { CreateFileW(wide.as_ptr(), access, 0, std::ptr::null_mut(), OPEN_EXISTING, 0, std::ptr::null_mut()) };
      if h as isize != -1 {
        // SAFETY: h is a handle that CreateFileW has just given.
        unsafe { CloseHandle(h) };
        return;
      }
    }
  }
}

#[cfg(not(any(unix, windows)))]
mod pipes {
  use napi::{Error, Result};

  pub struct Ours;

  impl Ours {
    pub fn into_fd(self) -> i64 {
      -1
    }
  }

  pub struct Waiting {
    pub fd: usize,
    pub name: String,
  }

  pub fn make(_: usize) -> Result<(brush_core::openfiles::OpenFile, Ours, Option<Waiting>)> {
    Err(Error::from_reason("brushroom: |$, <$, >$ and 2>$ are not made on this OS"))
  }

  pub fn wait(_: &Waiting) -> std::result::Result<(), String> {
    Ok(())
  }

  pub fn unblock(_: &str) {}
}
