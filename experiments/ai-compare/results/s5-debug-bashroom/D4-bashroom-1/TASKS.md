# Task 1: thumbnails

Add thumbnails of uploaded images to the app.

- When a file whose name ends in `.png`, `.jpg`, `.jpeg` or `.gif` (in any
  case) is uploaded, make its thumbnail with ImageMagick (`magick`, version
  7, is installed): a PNG that fits in 128 × 128 pixels, keeping the ratio
  of the width to the height. An image smaller than that is not enlarged.
- The thumbnail is made before the reply to the upload is sent. The JSON of
  the reply gets `"thumbnail": true` when a thumbnail was made, and
  `"thumbnail": false` when not: for a file of another name, and for a file
  that ImageMagick cannot read as an image. That upload still succeeds
  (201).
- When ImageMagick fails for any other reason, the upload still succeeds
  (201) with `"thumbnail": false`, and the app writes one line to the
  standard error that says why.
- `GET /thumbs/NAME` gives the thumbnail of the file NAME as `image/png`, or
  404 when it has none.
- An upload that replaces a file replaces its thumbnail too, or removes it
  when the new file gets none.
- Thumbnails are not files of the store: `GET /files` does not list them.
- File names are as the app already allows them: any name but those it
  refuses.

# Task 2: a zip of files

Let the page download several files as one zip.

- `GET /zip?name=A&name=B...` gives a zip of the files named, with
  `content-type: application/zip` and
  `content-disposition: attachment; filename="files.zip"`. Each file is an
  entry of the zip under its own name, at the top (no folders).
- Make the zip with the `zip` command, and send it while it is made: do not
  write the whole zip to a file or keep it in memory before sending it.
- No `name` gives 400. A name that the app refuses gives 400, and a file
  that does not exist gives 404, before anything of the zip is sent.
- When the client goes away before the end, stop making the zip: no process
  of it may go on.

# Task 3: search

Let the page search the text files of the store.

- `GET /search?q=TEXT` searches, with the `grep` command, the files whose
  names end in `.txt` for the lines that have TEXT. TEXT is plain text, not
  a pattern, and its case counts.
- The reply is `text/plain; charset=utf-8`, with a line `NAME:N:LINE` for
  each line found: the name of the file, the number of the line (from 1),
  and the line. The files are in the order of `GET /files`, and the lines of
  a file in their order.
- Send the lines while they are found: do not wait for the end of the
  search.
- No `q`, or an empty one, gives 400. Nothing found gives 200 with an empty
  body.
- When the client goes away before the end, stop searching: no process of
  it may go on.
- `GET /search?re=PATTERN` searches the same files in the same way for
  the lines that match PATTERN, a POSIX basic regular expression (BRE);
  its case counts. The reply is as for `q`. Give `q` or `re`, not both:
  both give 400, and so does an empty `re`.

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

# The server

The app runs on a server with the same operating system as this
machine: Ubuntu 26.04.1 LTS.
