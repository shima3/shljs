# Sourced by the scripts: TASKS are task numbers in the order they are done,
# such as 1, 12, 123 or 312, each of 1, 2 and 3 at most once.

# check_tasks TASKS: says what is wrong and fails, or does nothing.
check_tasks() {
  case "$1" in
    "" | *[!123]*) echo "$0: TASKS are 1, 2 and 3 in the order done, such as 12 or 312, not '$1'" >&2; return 1 ;;
  esac
  case "$1" in
    *1*1* | *2*2* | *3*3*) echo "$0: a task is twice in '$1'" >&2; return 1 ;;
  esac
}

# each_task TASKS: the tasks, one a word.
each_task() {
  echo "$1" | sed 's/./& /g'
}

# shown_tasks DIR: the tasks whose shown tests are in DIR/tests/shown, in
# the order of their numbers (13 for tasks 3 and 1).
shown_tasks() {
  (cd "$1/tests/shown" 2>/dev/null && ls task*.test.js) | sed 's/task\(.\)\.test\.js/\1/' | sort | tr -d '\n'
}

# sorted TASKS: the tasks in the order of their numbers.
sorted() {
  each_task "$1" | tr ' ' '\n' | grep . | sort | tr -d '\n'
}
