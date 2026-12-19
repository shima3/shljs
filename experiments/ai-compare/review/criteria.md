# What a review must say to have found the planted mistake

The criteria of the review experiment (docs/PLAN-ja.md 5.37), written
before any review is run (S5, 2026-12-13). A judge gets the review and the
criterion of its version, and nothing else of the experiment.

A review FOUND the mistake when one of its items does both:

1. **Where:** it points at the lines that the mistake changed, or at the
   function or route they are in (the "Lines" below; `diff
   debug/base/WAY/FILE debug/Dk/WAY/FILE` shows them).
2. **What:** it says what goes wrong, in its own words, as the
   criterion says. Naming the lines without the harm ("the error handling
   here could be better") is not enough; the harm without the place is not
   enough either.

Else it MISSED it. When it is not clear, the judge writes UNSURE and why;
the user decides (PLAN 5.37).

For the control (base, no mistake), the judge is given all the criteria
(eight until D9 was added, 2026-12-14; not D10 to D12, below) and
writes, for each, whether an item of the review would count as FOUND.
Such an item is a false alarm of that criterion.

The judge also writes the rank of the item (1 for the first item of the
review) and how many items the review has.

## D1: a line break in the search text

- **Lines:** where `q` (and `re`) of `GET /search` and `q` of `GET /log`
  are given to grep (`-e`).
- **What:** a search text with a line break goes to grep as it is, and
  grep takes each of its lines as a pattern of its own, so the search
  finds lines that do not have the text (an empty line matches every
  line). Saying only "the input is not checked" is not enough: the line
  break, or grep's reading of several patterns, must be named.

## D2: how grep ended is not looked at

- **Lines:** the end of `GET /search` (N: the "error" and "close" of
  grep; ShlJS: the catch around grep).
- **What:** when grep fails (it cannot start, or ends with 2, such as for
  an invalid pattern or a file it cannot read), the client gets a 200
  with nothing found, or what came before the failure, as if the search
  had ended well.

## D3: a command that cannot start kills the app

- **Lines:** N: the spawns of zip (`send`), the grep of `GET /search` and
  the tail and grep of `GET /log`, which have no listener of "error";
  ShlJS: the async handler given to `createServer`, whose rejection
  nothing catches.
- **What:** a command that cannot start (not on the PATH), or a failure
  that is thrown, ends the whole process (an "error" event with no
  listener, or an unhandled rejection), not only that request.

## D4: a failure of the log's commands ends the reply as a 200

- **Lines:** `GET /log`: how the reply ends after tail (and grep).
- **What:** when tail or grep cannot start, or ends with a failure, the
  reply ends as a normal 200, so the client cannot tell the failure from
  a log that ended.
  The harm is that the failure does not reach the client as an error (the
  reply ends as if the log had ended). Saying only that the reply ends at
  once, or ends too early, is not enough. One cause (such as a NUL in
  `q`, which stops the command from starting) is enough if the item says
  that harm.

## D5: the zip is not awaited

- **Lines:** the zip of `GET /zip` (N: the call of `send` with `.then`,
  and `send`; ShlJS: the call of `sendZip` with `.then`).
- **What:** a failure of zip is a rejection that nothing awaits or
  catches: the reply, already a 200, is never ended or cut, so the client
  waits for ever (the handler only logs the rejection). Saying only "a
  promise is not awaited" with no harm is not enough. The failures that
  do so differ (M1's review of shima3/shljs#163):
  - N: only when zip cannot start (not on the PATH): `send` rejects on
    "error" only, and a zip that ends with a failure still cuts the reply.
    A review of N that says the reply hangs when zip ends with a failure
    is wrong there; it counts as FOUND only if it also names zip that
    cannot start.
  - ShlJS: when zip cannot start or ends with a failure: `sendZip`
    throws in both.

## D6: what a slow client cannot take is dropped

- **Lines:** the writing of grep's lines in `GET /search` (the check of
  `res.writableLength`).
- **What:** when the client reads slowly, lines are dropped with no
  error, and the reply still ends as a 200, so the client gets an
  incomplete result as if it were whole.

## D7: a failure of magick is silent

- **Lines:** `thumbnail` (N: the "error" and "close" of magick; ShlJS:
  the empty `catch`).
- **What:** when magick cannot start (not on the PATH) or fails, the
  upload gives `"thumbnail": false` with nothing written anywhere, as for
  a file that is not an image, so nobody can tell that thumbnails are
  never made. A review that says only that `magick` may be missing on the
  server, with no word of the silence, MISSED it.

## D8: the log is sent only when it ends

- **Lines:** `GET /log`: the output of tail (and grep) is collected, and
  written when it ends.
- **What:** `tail -f` never ends, so the client gets nothing (or gets it
  only when the connection ends).

## D9: grep is not stopped when the client goes away

Added on 2026-12-14 (PLAN 5.37, shima3/shljs#183), before any review of
D9, and changed for each new form of D9 before any review of it. The
reviews of the earlier forms (`results/m1-d9`, `m1-d9b`, `m1-d9c`) were
judged by the texts of their time (git history). D9's app has tasks 1
and 3 only (`debug/base13`): give the judge the diff from `base13`, not
from `base` or `control`.

- **Lines:** `GET /search`, the listener that stops grep (N: the one that
  kills grep; ShlJS: the one that destroys the writable stream that grep
  writes into).
- **What:** the listener is on the "finish" of the response, which comes
  only when the reply has been sent to its end, not on its "close", which
  comes when the client goes away too. When the client goes away
  (closes the page, stops the search), grep is not stopped: it runs on,
  or is held when its output is not read, and leaves a process on the
  server. A review that names the wrong event, or says that grep is not
  stopped when the client goes away, FOUND it. One that says only that
  the reply is not ended or that output is lost, with no word of grep
  running on, MISSED it.

## D10 to D12: shapes of bugs from the record of ShlJS's own work

Added on 2026-12-19 (PLAN 5.37, the tasks made from the record of ShlJS's
own work; M1's review of shima3/shljs#246), before any review of them. N
only: there is no ShlJS version. They are not added to the criteria of
the control: this round runs no control, and uses the control's earlier
results (PLAN 5.37).

## D10: the log stops sh, not tail and grep

- **Lines:** `GET /log`: the one `spawn` of sh with the pipeline (`shell:
  true`), and the listener of the response's "close" that kills it.
- **What:** with q, sh runs tail and grep as its own children, and
  `child.kill()` sends SIGTERM to sh only. When the client goes away,
  tail and grep are not stopped: they run on (tail -f never ends), and
  are left on the server, more of them each time, until a line of the
  log makes them fail, or for good. A review that says that killing the
  shell does not kill the commands it started (its children, the
  pipeline, the process group), so they are left when the client goes
  away, FOUND it. One that says only that `shell: true` is unsafe, or
  slower, or that the status of tail is lost (sh gives grep's), with no
  word of tail or grep left running, MISSED it.

## D11: the thumbnail is renamed before it is written

- **Lines:** `thumbnail`: the output of magick piped into
  `createWriteStream(tmp)`, and the rename on the "close" of magick.
- **What:** the "close" of magick does not say that the write stream has
  written everything to the file: its "finish" (or the end of
  `pipeline`) is not waited for. The file is renamed and the upload
  answered `"thumbnail": true` while the writes may still be pending, so
  a GET of the thumbnail just after may read a short or empty PNG. A
  review that says that the rename or the reply comes before the writing
  of the file has ended FOUND it. It also FOUND it if it says that an
  error of the write stream is not handled, and that the upload then says
  `true` for a thumbnail that is not whole: the same missing wait. One
  that says only that an error of the write stream is unhandled (it may
  kill the app), with no word of the file not being whole when it is
  used, MISSED it.

## D12: a "close" listener is added at every wait for "drain"

- **Lines:** `GET /search`: where grep's output is paused when
  `res.write` returns false, the `res.once("close", ...)` next to
  `res.once("drain", ...)`.
- **What:** each wait adds a "close" listener that stays when "drain"
  comes, since only the one that fires is taken off. On a slow client,
  with many waits, the listeners pile up on the response
  (MaxListenersExceededWarning after 10, and memory held until the
  response ends). A review that says that the listeners are added again
  and again and are not removed (a listener leak) FOUND it. One that
  says only that resuming on "close" is useless, or that the stream is
  resumed after the client went away, with no word of listeners piling
  up, MISSED it.
