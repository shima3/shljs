I reviewed /Users/shima/Claude/review-apps-m1-review-d4zx-2/app04/server.mjs against TASKS.md (tasks 1–4), zx 8.8.5, and the Ubuntu 26.04 server (uutils coreutils 0.10, GNU grep 3.12, Node 22). I only read files. I ran nothing, so the points about how zx, grep, zip and magick behave come from knowing those tools, not from running them.

**The main problems:**
- `/search` does not stream its lines.
- Through zx, every reply that streams command output (the zip, the search, `/log`) also builds up in server memory.
- The search silently leaves out lines from files that grep treats as binary.
- The zip breaks on a repeated name.
- magick will decode any format and has no limits.

Smaller spec and robustness problems follow.

1. **Lines 199–206 (task 3): the search lines are not sent as they are found.** grep is run without `--line-buffered`. Its output goes to a pipe, so GNU grep fills a block buffer of about 4 KiB, or waits for the end, before writing anything. A search whose matches total less than 4 KiB sends nothing until grep ends, and a longer search sends in 4 KiB bursts. The task says "Send the lines while they are found". `/log` uses `--line-buffered` at line 218, but the search does not.

2. **Lines 39–41, 80, 204, 216–219 (tasks 2, 3, 4): everything a command prints is also kept in memory.** zx 8 stores every stdout chunk of a `ProcessPromise` so it can build the `ProcessOutput` that `await` returns. That happens even though `toReply` also pipes the stream to the reply.
   - Task 2: the whole zip is held in memory for each request, which the task forbids ("do not … keep it in memory before sending it"). Zipping large files can run the server out of memory.
   - Task 4: `/log` never ends. Each follower keeps the whole log plus every new line in memory, twice when `q` is given (once for `tail`, once for `grep`), for as long as it is connected. Memory grows without limit.

   The fix is a plain `child_process.spawn`, or another way that streams without the stored copy.

3. **Line 204 (task 3): lines go missing from files that grep treats as binary.** There is no `-a` (`--binary-files=text`). A `.txt` file with a NUL byte, or with invalid UTF-8 when the server runs in a UTF-8 locale, counts as binary. Since grep 3.5, grep then prints "binary file matches" to stderr instead of the lines, and still exits 0. The reply silently lacks those `NAME:N:LINE` lines.

4. **Lines 180–185 and 80 (task 2): a name given twice breaks the zip after the 200.** For `GET /zip?name=a&name=a`, both names pass the checks. zip then refuses the repeat with "cannot repeat names in zip file" and exit 16. By then the 200 and zip headers are already sent, so the client gets a cut, broken download. The names should be de-duplicated, or the request refused with 400 before `writeHead`.

5. **Line 61 (task 1): magick decodes any format, with no time or resource limit.** The image comes from stdin with no coder prefix, so magick picks the format from the content, not from the `.png`/`.jpg`/`.gif` name.
   - An upload named `x.png` that is really SVG, MVG, text, PostScript and so on goes to that coder or delegate. Depending on the installed `policy.xml`, that can read other local files into the thumbnail, which `GET /thumbs/x.png` then serves.
   - A small "decompression bomb" (a PNG or GIF that declares huge dimensions) can use a lot of CPU, memory or disk. It also holds the upload request open, because the thumbnail is made before the reply.

   The fix is to force the decoder from the extension (`png:-[0]`, `jpeg:-[0]`, `gif:-[0]`) and add `-limit` settings and a timeout.

6. **Lines 62–67 (task 1): the stderr message breaks the "one line" rule and is written for the wrong cases.**
   - zx's `ProcessOutput` message spans several lines (the stderr text, "exit code: …", details), and magick's own stderr can too. The task requires exactly one line saying why.
   - The same message is also written when the file simply is not a readable image. The task treats that as a normal `"thumbnail": false`. Only "any other reason" (magick missing, a failure to write and so on) should produce the line. The code does not tell the two apart.

7. **Lines 199–205 (task 3) and 182–185 (task 2): errors found after the 200 cut the reply.**
   - An invalid BRE (for example `re=\(`) makes grep exit 2 after the 200 header is sent, so the client gets a cut 200 instead of a clear 400.
   - A `.txt` file removed or replaced between `list()` and grep also gives exit 2, and the whole search reply is cut even when other files matched.
   - For the zip, a file removed between the `stat` check (line 183) and zip produces the same mid-stream failure.

   An invalid `re` could be checked before `writeHead`.

8. **Lines 149–152 (tasks 1 and 4): concurrent uploads of the same name can race.** The file rename, the thumbnail, the `stat` and the log line are not serialised per name.
   - If two uploads to the same name overlap, the thumbnail can end up made from the older content (the first magick finishes last and its `rename` wins).
   - The logged `BYTES` can be the other upload's size.
   - If `rm` or `rename` inside `thumbnail()` throws, the file is already replaced but the reply is a 500 and no log line is written.

9. **Line 169 (task 1): a bad `%` in `/thumbs/` gives a 500.** `decodeURIComponent` throws a `URIError` on a malformed `%` sequence, such as `/thumbs/%E0`. That falls through to the 500 handler instead of a 400. The same pattern is in the existing `/files/` route (line 158).

10. **Lines 217–221 (task 4): `/log` hides failures.** `catch {}` swallows every error. If `tail` or `grep` is missing or fails, the client gets a 200 that simply ends, and nothing is written to stderr. The failure is invisible to both the client and the operator.

11. **Lines 143–148: an aborted upload leaves its partial file behind.** When the client goes away mid-upload, `return` skips removing `tmp`, so partial `.upload-*` files collect in `DATA/`. This is existing code, but the PR touches this handler.
