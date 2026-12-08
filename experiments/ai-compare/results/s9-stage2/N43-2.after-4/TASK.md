# Task 4: following the log

Let the page follow the uploads as they come.

- The app keeps a log in `DATA/log.txt`. It makes the file, empty, when it
  starts, if it is not there. For each upload that gives 201, it adds a
  line `TIME upload NAME BYTES`: the time as `new Date().toISOString()`
  gives it, the name of the file as `JSON.stringify` writes it (so that a
  name with a line break or a quote is one line), and the size of the file.
  For example: `2026-12-09T10:00:00.000Z upload "my notes.txt" 120`.
- `GET /log` sends the lines of the log as `text/plain; charset=utf-8`:
  first those already in it, then each new line as it is added. It does
  not end: it follows the log with the `tail` command until the client goes
  away.
- `GET /log?q=TEXT` sends only the lines that have TEXT, picked with the
  `grep` command from the output of `tail`. TEXT is plain text, not a
  pattern, and its case counts. An empty `q` is as no `q`.
- Send each line as soon as it is in the log: do not wait for more lines.
- When the client goes away, stop following: no process of it may go on.
