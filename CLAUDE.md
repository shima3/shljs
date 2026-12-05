# CLAUDE.md

Notes for AI agents (Claude Code) working in this repository. Keep it short: it is read at the start of every session.

## Who you are

- Your machine is in `git config user.name` (`m1 Shima`, `m2 Shima`, `m4 Shima`, ...). Every clone uses the same GitHub account (shima3), so begin each PR title, PR description and comment with your machine (`M4: ...`, 「M4 のレビューです」).
- The name is ShlJS in text (2026-12-03). What is typed as a name stays shljs: folders, files, the command, the npm package, the repository, the `shljs:` of messages (docs/PLAN-ja.md, the beginning).
- Talk to the user in Japanese. When you ask the user a question with choices, label them with lowercase letters (a, b, c) and say that a letter is an answer (「a. PR を開く　b. まだ開かない（英小文字で答えてください）」): the user often answers from another device (letters instead of numbers: the user's request, 2026-12-04).

## Before you act

- The specification and design are in docs/PLAN-ja.md. Change the plan there before you change the behavior.
- Push and merge only when the user says so. Never rebase a pushed commit.
- CI (.github/workflows/test.yml, 2026-12-03) runs `npm test` on Ubuntu, macOS and Windows for every pull request and every push of `main`. A reviewer checks it on the pull request (`gh pr checks N`) besides the tests run by hand, and whoever merges checks it on `main` after the merge. It does not run what the comment at the top of the workflow lists.
- The author of a pull request merges it, as a rule, and cleans up in the same step: the branch on GitHub and in the clone, worktrees, the label (2026-12-03). Another machine merges it only when the user tells that machine to; it then deletes the branch on GitHub, says so in a comment and leaves the author's label; the author checks the merge, deletes the branch in the clone and removes the label, as shima3/conma CONTRIBUTING, Branches 6 (Merging) says.
- An open pull request has a `wait-` label that names whoever acts next (`wait-m4`, `wait-s9`, `wait-user`, ...), used as in shima3/conma docs/dev/CONTRIBUTING.md, Branches 6 (Whose turn): whoever posts a comment changes the label in the same step.
- A message of only "pr", in either case ("Pr" and "PR" too), is the signal to check the pull requests of shima3/shljs, as shima3/conma CONTRIBUTING, Branches 6 ("Check your PRs") says. Check those of shima3/conma only when the user asks (the user's request, 2026-12-06).
- Write documents for developers in English, except the plan, which is in Japanese for now.
- Commit messages: a summary of 50–70 characters, a blank line, then what changed, why, and what you ran.

## Related

- ShlJS may reuse code from consh-rs (`consh/rust` in shima3/conma, MIT License). Record the file and the date it was copied from. ShlJS does not use the ConMa VM.
