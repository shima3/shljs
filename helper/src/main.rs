//! shljs-job, the helper for job control of ShlJS (docs/PLAN-ja.md 4.4,
//! 5.7). It is in job.rs. ShlJS has no job control on Windows, so the
//! helper builds only on Unix (macOS, Linux).

#[cfg(not(unix))]
compile_error!("shljs-job builds only on Unix (macOS, Linux): ShlJS has no job control on Windows");

#[cfg(unix)]
mod job;

#[cfg(unix)]
fn main() {
    job::main()
}

#[cfg(not(unix))]
fn main() {}
