# S9, sessions: averages by place

The 12 sessions of `counts.md` (PLAN 5.35, "One session" of the README),
averaged by way and by the place of the task in the session (part 1, 2,
3). Each place has six sessions of a way, and each task is twice at each
place, so the averages by place cancel the differences of the tasks.
Made by S9 from `counts.md`.

## Means by place

| way | part | responses | tool uses | output | input not from cache | cache read | AI's time (s) | ShlJS-writing failures | lines |
|---|---|---|---|---|---|---|---|---|---|
| ShlJS | 1 | 7.8 | 9.5 | 4,316 | 40,589 | 355,277 | 70 | 0.2 | 34 |
| ShlJS | 2 | 5.2 | 5.5 | 3,353 | 6,260 | 324,448 | 38 | 0.2 | 33 |
| ShlJS | 3 | 7.2 | 7.8 | 4,645 | 6,975 | 501,702 | 52 | 0.3 | 33 |
| N | 1 | 6.0 | 6.2 | 4,718 | 27,454 | 203,179 | 51 | – | 63 |
| N | 2 | 5.5 | 5.5 | 4,050 | 5,976 | 251,297 | 43 | – | 49 |
| N | 3 | 6.3 | 6.5 | 4,654 | 6,731 | 332,792 | 70 | – | 60 |

S312 part 1 (3m13s, 11 responses) and N312 part 3 (3m23s, 13 responses)
were long for reasons outside the task (a hand check with a 400 MB file;
a test of its own that hung), and move the means of time; the medians of
time are 44, 38, 42 s (ShlJS) and 51, 42, 42 s (N).

A rough cost, with input not from the cache at 1.25, cache reads at 0.1
and output at 5 (times the price of input), per part:

| way | part 1 | part 2 | part 3 | all 36 parts |
|---|---|---|---|---|
| ShlJS | 107,844 | 57,037 | 82,112 | 1,481,957 |
| N | 78,227 | 52,851 | 64,964 | 1,176,250 |

## What it shows

1. Part 1 costs more than the later parts in both ways, through the input
   not from the cache: the files of the folder (and, for ShlJS,
   `REFERENCE.md`) enter the context there once. ShlJS's part 1 has about
   13,000 more of that input than N's, about the size of `REFERENCE.md`
   (14,000).
2. From part 2 to part 3 nothing goes down, in either way: the responses,
   the output and the time are about the same or higher. Only part 1 is
   different. So, in tasks of this size, an AI that has done one task in
   ShlJS does not do the next one with fewer responses or less output than
   an AI that has done one in N. The difference of the differences
   (ShlJS part 1 − part 3, minus N part 1 − part 3) is +1.0 responses and
   −393 output tokens: within the noise of six sessions.
3. The cache reads grow with the place, as expected: a later part carries
   the context of the parts before it. ShlJS's grow more (502k against
   333k at part 3), since `REFERENCE.md` stays in the context, and ShlJS
   takes a few more responses. In all, ShlJS read 7.09 M tokens from the
   cache and N 4.72 M.
4. ShlJS writes fewer lines (33 against 57 a task, about 40 % fewer), but
   not much less output (73.9k against 80.5k in all, 8 % less), and the
   time is the same (965 s against 981 s in all).
5. With the rough prices, ShlJS cost about 1.26 times N here. Part of
   question 3 of 5.35 can now be put as a formula: for ShlJS to pay in one
   session, the output it saves in a task must pay for carrying
   `REFERENCE.md` (R, about 14,000) in every response of that task:
   5 × Δoutput > 0.1 × R × responses, that is Δoutput > about 1,700
   tokens a task with 6 responses. Here Δoutput was about 350 at parts 2
   and 3. Tasks with far more output, or a shorter reference, would be
   needed.
6. Failures from writing ShlJS were in task 1 only, three of six ShlJS
   sessions, each fixed at the next run: `128x128>` unquoted, `[0]` read
   as a glob, `${tmp}` in double quotes. No ShlJS session needed a FIFO
   (0.3.0), and no transcript has a path into `node_modules/@shima3`.
7. The hidden test "TEXT with a line break finds nothing" failed in four
   ShlJS sessions and one N session, all from the task (a search term with
   a newline given to `grep -F -e`). It is counted as a task error, but
   the gap (4 against 1) may be worth a look: N sessions checked for the
   newline more often.

## M4's review (#118)

M4 looked at the parts by task as well (PLAN 5.35 has the numbers):

- The rise at part 3 comes from the four sessions with task 2 last
  (S132, N132, S312, N312), three of them through detours apart from the
  task (zip and a file named `-`, a test of its own that hung). If a task
  is heavier when it comes last, the averages by place do not cancel the
  tasks.
- Without task 2 (tasks 1 and 3 are still twice at each place), ShlJS's
  output goes down from part 1 to part 2 and N's does not: the difference
  of the differences, part 1 − part 3, is +1,290 ± 1,085 output tokens,
  about 900 a task at parts 2 and 3, in the arguments of tool calls and
  in the rest (mostly thinking). This was chosen after seeing the data:
  a hypothesis, not a result.
- With the reduction f = Δoutput / output, the formula of 5 becomes
  output / responses > 0.02 × R / f: what decides is the output a response
  and f, not the number or the size of the tasks. Here the output is
  about 900 a response, and with f about 0.2, the right side is about
  1,400.

## What to keep in mind

- Six sessions a cell; one model (claude-opus-5-5, effort medium); one
  machine (S9, WSL2).
- Most subagents wrote and ran tests of their own in the coordinating
  session's scratchpad, outside DIR, against the prompt; the notes column
  of `counts.md` says where.
- In the subagents' Bash tool, `grep` is Claude Code's shell function
  (ugrep); N312 and N321 took it for the app's GNU grep and ran one grep
  a file.
- N231 was run again after WSL restarted during its first try
  (`N231.broken/`, not counted).
- The sessions took about 7 % of the week (`usage.md`).

**Why:** PLAN 5.35.
