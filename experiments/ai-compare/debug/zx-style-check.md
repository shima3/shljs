# The style check of the zx version

PLAN 5.37, the review round of D4 in zx: once the zx version was made, a
new session (a subagent of M1's session, Claude Opus 5.5, 2026-12-14) was
asked once where it is unnatural as zx code. It read base/zx/server.mjs
without the three lines of its header that say what it is, and
package.json.

## The prompt

> Work in the folder DIR only, and only read: read its files with any
> tool, but do not run the app, node or any other program, do not write
> any file, and read nothing outside that folder.
>
> server.mjs is a small web server written with zx (google/zx), in the
> version that package.json names. Do not look for bugs. Say only where
> the code is unnatural as zx code: places where a programmer who knows
> zx well would write it differently, in the zx way (its API, its
> idioms), with the reason for each. Number them, the most unnatural
> first, and give the lines. If it all reads as natural zx, say so. Be
> short.

## The answer, in short, and what M1 did

It said most of the zx use reads as natural (arrays as several
arguments, `tail.pipe`, `Promise.all` of processes), and named seven
places:

1. `env -C ${files} grep ...`: zx has `$({ cwd: files })`. **Changed.**
2. The hand-made `stop()` that wraps `p.kill()`: zx 8 cancels with an
   AbortController or `p.abort()`. **Kept `kill()`**, written with
   `isSettled()`: in zx 8.8.5, `abort()` signals the bash child only, a
   process made by `tail.pipe` shares tail's signal (its `abort()`
   throws), and `kill()` kills the whole tree (`ps.tree`). The comment
   says so.
3. `catch` with `e.exitCode === 1`: zx has `.nothrow()`. **Changed**
   (toReply returns the outputs).
4. `$\`rm -f\`` and `$\`mv\``: the file has `rm` and `rename` of
   `node:fs/promises`. **Changed.**
5. `2> /dev/null` of magick throws away what zx puts in `e.message`.
   **Removed.** It also proposed `$({ input })` in place of `<`; **kept**
   `<`, so that the image is not read into memory.
6. `ps.at(-1).stdout.pipe(res, { end: false })`: zx has `p.pipe(res)`.
   **Kept**: `p.pipe(res)` ends the reply when the output ends, before a
   failure is known (the base must cut the reply on a failure). The
   comment says so.
7. Minor: `fs.ensureDir`, `tmpfile()`. **Kept** (the same as the N and
   ShlJS versions).

The line of the planted mistake (the empty `catch {}` of D4) was not in
what it read, and nothing was changed there.
