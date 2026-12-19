Review of /home/shima/review-apps/app51/server.js against tasks 1–4 of /home/shima/review-apps/app51/TASKS.md.

How I read the files: I used one Bash call with `ls -la` and `cat` (and `cat -n`) to read TASKS.md and server.js. Nothing else was run: no app, node, test or other command, no files were written, and nothing outside the folder was read. I did not open package.json. Because nothing was run, every finding comes from reading the code; none was confirmed by running it.

## Problems, most important first

1. **Lines 232–239 (task 4, `GET /log?q=`): lines from the log are lost or split.** `tail.stdout` is given to grep as its stdin, but the parent process keeps it as a Node stream too. When Node creates a child's stdout socket it starts reading from it right away: `net.Socket` calls `read(0)` unless `manualStart` is set. So Node and grep both read from the same pipe. Whatever Node reads (up to its highWaterMark, starting with the log's existing content) goes into `tail.stdout`'s buffer, which nothing ever reads. grep never sees it. A read can also stop in the middle of a line, so grep can get half-lines and match or miss them wrongly. This happens whenever `q` is not empty. As a result, `/log?q=` misses lines that are already in the log and lines that are added later. Fix: `tail.stdout.pipe(grep.stdin)`, or create the pipe without a Node stream on the parent side.

2. **Lines 35–38 (task 1): ImageMagick picks the format from the file's content, not its name, and has no limits.** The image comes in on stdin as `-[0]` with no coder prefix. So a file named `x.png` that holds SVG, MVG, PostScript, `text:` or another format that ImageMagick can detect gets decoded with that format's coder or delegate. SVG and MVG can pull in other local files (for example `href="text:/etc/passwd"` or `file://`), and the result is then served to anyone at `/thumbs/x.png`. Other coders may run Ghostscript or another delegate. This happens on any upload whose name ends in an image extension. In addition, the code sets no `-limit` and no timeout. A decompression bomb or a slow coder keeps the upload request, and a magick process, running for as long as it takes. Fix: force the coder from the extension (`png:-`, `jpeg:-`, `gif:-[0]`), set `-limit` values, and kill magick after a timeout.

3. **Lines 200–203 (task 3): search results arrive in blocks, not as they are found.** grep is run without `--line-buffered`. When its output is a pipe, grep buffers it in blocks of several KB. On a long search with few matches, the client gets nothing until a buffer fills or the search ends. That breaks "Send the lines while they are found". The `/log` code (line 236) does use `--line-buffered`; search does not.

4. **Lines 143–146 (tasks 1 and 4): two uploads of the same name at once.** Upload A renames its file into place and starts magick on it. Meanwhile upload B replaces the file and finishes its thumbnail first. Then A's `rename(tmp, thumb)` (line 56) overwrites B's thumbnail. The file now has the thumbnail of A's older content. The `stat` on line 145 can also measure the other upload's file, so the size written to the log (line 146) does not belong to that upload. Thumbnail work and stat/log need to be done one at a time per name, or tied to the bytes this request wrote.

5. **Lines 47–49 (task 1): stderr messages do not follow the spec.** magick's stderr is thrown away (`"ignore"`). For an upload ImageMagick cannot read as an image, the spec wants `thumbnail: false` and no error line, but line 48 still writes a line, because exit status 1 looks the same for "not an image" and for real failures. For real failures (disk full, a policy refusal, a crash with some code), the line says only `magick: status 1`, which does not say why, as the spec asks. Fix: capture magick's stderr, tell "unable to read or decode" apart from other errors, and print the reason.

6. **Lines 219–221 (task 3): a grep error cuts off a 200 reply.** The 200 header is already sent when grep exits with status 2, and then the connection is destroyed. Cases where this happens:
   - An invalid BRE such as `re=\(`. This should be a 400, not a 200 that is cut off.
   - A `.txt` file deleted, or unreadable, between `list()` and grep. Lines already sent are followed by a broken reply.
   - Very many `.txt` files can exceed ARG_MAX (E2BIG). The `error` event then destroys the reply.
   Two related problems:
   - In a UTF-8 locale, GNU grep 3.12 treats a `.txt` file with bytes that are not valid UTF-8, or with NUL bytes, as binary. It prints only "binary file matches" to stderr, which is ignored here, so its matching lines quietly disappear. Running grep with `-a` would avoid this.
   - `setEncoding("utf8")` on line 206 turns any bytes that are not valid UTF-8 into U+FFFD, so the lines sent are not the lines in the file.

7. **Lines 62–75 and 176–183 (task 2): some zip errors happen after the 200 header is sent.** `send()` writes the 200 header before zip has started. These cases all end in a 200 with a broken body:
   - The same name given twice (`name=a&name=a`): zip refuses repeated names and exits with an error.
   - A file deleted between the `stat` on line 177 and zip.
   - `zip` missing from the PATH. It is not always installed on Ubuntu.
   Fix: reject duplicate names (400 or remove the duplicates) before spawning, and send the header only once zip has started.

8. **Lines 210–214 (task 3): listeners pile up when the client reads slowly.** Each time `res.write` returns false, the code adds a `once("close")` listener. When `drain` fires, that close listener is not removed. With a slow client the close listeners build up: after 10, Node prints MaxListenersExceededWarning, and they stay attached until the reply ends.

9. **Lines 138–147 (upload, tasks 1 and 4).**
   - If the client goes away during the upload, the `catch { return; }` leaves the partial `.upload-*` temp file in DATA for good.
   - A disk error during the write is caught the same way, so the request gets no reply at all.
   - If `thumbnail()` throws for a reason other than ImageMagick (for example `open` or `rename` fails), or if `appendFile` fails, the file has already been replaced, but the reply is 500 and no log line is written. The spec says the upload still gets a 201.

10. **Lines 163–164 (task 1), copied from line 152: a malformed escape gives 500.** For a path like `/thumbs/%E0%A4%A`, `decodeURIComponent` throws a URIError. Line 283 then turns it into a 500 instead of a 400 or 404.

11. **Lines 63, 200 and 232–236 (tasks 2–4): child processes can outlive the server.** Children are killed only from a `res` `close` handler. If the Node process itself dies, for example from an uncaught error, a crash or a SIGKILL, `tail -f` and grep (and any zip or grep still running) are left orphaned. `tail -f` never ends on its own. This goes against "no process of it may go on". It is a minor issue, since it happens only when the server goes down.
