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
