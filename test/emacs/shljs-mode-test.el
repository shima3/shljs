;;; shljs-mode-test.el --- Tests of shljs-mode  -*- lexical-binding: t; -*-

;; Run by test/emacs.test.js:
;; emacs --batch -L editors/emacs -l test/emacs/shljs-mode-test.el -f ert-run-tests-batch-and-exit

(require 'ert)
(require 'shljs-mode)

(defmacro shljs-test-with (text &rest body)
  "Run BODY in a shljs-mode buffer of TEXT, coloured."
  (declare (indent 1))
  `(with-temp-buffer
     (insert ,text)
     (shljs-mode)
     (font-lock-ensure)
     (goto-char (point-min))
     ,@body))

(defun shljs-test-face (token &optional nth)
  "The face of the NTH (from 0) TOKEN in the buffer."
  (save-excursion
    (goto-char (point-min))
    (search-forward token nil nil (1+ (or nth 0)))
    (get-text-property (match-beginning 0) 'face)))

(defun shljs-test-has (face token &optional nth)
  "Non-nil if FACE is the face (or one of the faces) of TOKEN."
  (let ((f (shljs-test-face token nth)))
    (if (listp f) (memq face f) (eq face f))))

(ert-deftest shljs-command-line ()
  (shljs-test-with "$ ls -l ${dir} | wc -l > out.txt # note\n"
    (should (shljs-test-has 'shljs-command-line-face "$"))
    (should (shljs-test-has 'shljs-command-face "ls"))
    (should (shljs-test-has 'shljs-operator-face "|"))
    (should (shljs-test-has 'shljs-command-face "wc"))
    (should (shljs-test-has 'shljs-operator-face ">"))
    (should (shljs-test-has 'font-lock-comment-face "# note"))
    (should (shljs-test-has 'default "-l"))
    (should (shljs-test-has 'default "out.txt"))))

;; The wildcards of glob (PLAN 5.29).
(ert-deftest shljs-glob ()
  (shljs-test-with "$ ls src/*.[ch] ?x [!a]* '*' [ -f x ]\n"
    (should (shljs-test-has 'shljs-operator-face "*"))
    (should (shljs-test-has 'shljs-operator-face "[ch]"))
    (should (shljs-test-has 'shljs-operator-face "?"))
    (should (shljs-test-has 'shljs-operator-face "[!a]"))
    (should (shljs-test-has 'font-lock-string-face "'*'"))
    (should (shljs-test-has 'default "[ -f"))
    (should (shljs-test-has 'default "src/")))
  ;; \\] does not close a class (S9's review, #81).
  (shljs-test-with "$ ls [a\\]\n"
    (should-not (shljs-test-has 'shljs-operator-face "[a"))))

;; A bare word joined with ${...} is one word (PLAN 5.36): a written
;; wildcard is coloured, and a joined first word is not a command name.
(ert-deftest shljs-joined-word ()
  (shljs-test-with "$ ls ${d}/*.txt png:${tmp} --output=${f}\n$ ${d}/bin/x y\n"
    (should (shljs-test-has 'shljs-operator-face "*"))
    (should (shljs-test-has 'default "/"))
    (should (shljs-test-has 'default "png:"))
    (should (shljs-test-has 'default "--output="))
    (should-not (shljs-test-has 'shljs-command-face "/bin/x"))))

(ert-deftest shljs-block-builtins-quotes ()
  (shljs-test-with "function f() {\n  $ cd /tmp && echo 'it''s' \"c\\\"d\" 2>&1 &\n  return 1;\n}\n"
    (should (shljs-test-has 'shljs-builtin-face "cd"))
    (should (shljs-test-has 'shljs-operator-face "&&"))
    (should (shljs-test-has 'shljs-command-face "echo"))
    (should (shljs-test-has 'font-lock-string-face "'it'"))
    (should (shljs-test-has 'font-lock-string-face "\"c"))
    (should (shljs-test-has 'shljs-operator-face "2>&1"))
    (should (shljs-test-has 'font-lock-keyword-face "return"))
    ;; The quotes of the command line do not start strings.
    (should-not (nth 3 (syntax-ppss (progn (search-forward "return") (point))))))
  (shljs-test-with "$ builtin cd x\n"
    (should (shljs-test-has 'shljs-builtin-face "builtin")))
  (shljs-test-with "$ env -C sub ls\n"
    (should (shljs-test-has 'shljs-builtin-face "env"))))

(ert-deftest shljs-not-js-comments-or-regexps ()
  (shljs-test-with "$ ls /* | grep // && cat a/b\nconst n = 1; // c\n"
    (search-forward "const")
    (should-not (nth 8 (syntax-ppss (point))))
    (should (shljs-test-has 'shljs-command-face "grep"))
    ;; The JavaScript comment after it is one.
    (should (nth 4 (syntax-ppss (progn (search-forward "// c") (point)))))))

(ert-deftest shljs-continuation-and-capture ()
  (shljs-test-with "$ grep x \\\n  `${a}.txt` >$ lines\nconst n = 1;\n"
    (should (shljs-test-has 'shljs-escape-face "\\"))
    (should (shljs-test-has 'font-lock-string-face "`"))
    (should (shljs-test-has 'shljs-operator-face ">$"))
    (should (shljs-test-has 'shljs-variable-face "lines"))
    (should-not (get-text-property (progn (search-forward "const") (match-beginning 0)) 'shljs-command))))

(ert-deftest shljs-capture-pattern ()
  "`>$ [pattern]' (PLAN 5.11)."
  (shljs-test-with "$ grep -c x f >$ [num, , ...rest] && echo\nconst m = 1;\n"
    (should (shljs-test-has 'shljs-operator-face ">$"))
    (should (shljs-test-has 'shljs-variable-face "num"))
    (should (shljs-test-has 'shljs-variable-face "rest"))
    (should (shljs-test-has 'shljs-operator-face "..."))
    (should (shljs-test-has 'shljs-operator-face "&&"))
    (should-not (get-text-property (progn (search-forward "const") (match-beginning 0)) 'shljs-command))))

(ert-deftest shljs-command-env ()
  "`NAME=value' before a command (PLAN 5.12)."
  (shljs-test-with "$ LANG=C B='x y' sort -r f | TZ=UTC date && make CC=gcc
"
    (should (shljs-test-has 'shljs-variable-face "LANG"))
    (should (shljs-test-has 'shljs-operator-face "="))
    (should (shljs-test-has 'shljs-variable-face "B"))
    (should (shljs-test-has 'font-lock-string-face "'x"))
    (should (shljs-test-has 'shljs-command-face "sort"))
    (should (shljs-test-has 'shljs-variable-face "TZ"))
    (should (shljs-test-has 'shljs-command-face "date"))
    (should (shljs-test-has 'shljs-command-face "make"))
    (should (shljs-test-has 'default "CC"))))

(ert-deftest shljs-not-command-lines ()
  (dolist (text '("const s = \"$ ls\";\n" "// $ ls\n" "/*\n$ ls\n*/\n" "const t = `\n$ ls\n`;\n" "$x = 1;\n"))
    (shljs-test-with text
      (should-not (text-property-any (point-min) (point-max) 'shljs-command t)))))

(ert-deftest shljs-js-words-in-command-lines ()
  (shljs-test-with "$ echo for if return\n"
    (should (shljs-test-has 'default "for"))
    (should (shljs-test-has 'default "return"))))

(ert-deftest shljs-indentation ()
  (let ((text "function f() {\nif (c) {\n$ ls -l\n$ sleep 1 &\n$ grep x \\\ny\nconst n = 1;\n}\n}\n"))
    (shljs-test-with text
      (setq indent-tabs-mode nil)
      (setq-local js-indent-level 2)
      (indent-region (point-min) (point-max))
      (should (equal (buffer-string)
                     "function f() {\n  if (c) {\n    $ ls -l\n    $ sleep 1 &\n    $ grep x \\\n      y\n    const n = 1;\n  }\n}\n")))))

(ert-deftest shljs-body-command-lines ()
  "A command line as the body of a control statement (PLAN 5.13)."
  (shljs-test-with "if (c) $ rm -f 'a b' /*\nfor (const f of fs) $ ${f} x\nif (d) {} else $ echo e\nconst n = 1;\n"
    (should (shljs-test-has 'shljs-command-line-face "$"))
    (should (shljs-test-has 'shljs-command-face "rm"))
    (should (shljs-test-has 'font-lock-string-face "'a"))
    (should (shljs-test-has 'shljs-command-line-face "$" 1))
    (should (shljs-test-has 'shljs-command-face "echo"))
    ;; `/*' in the command line starts no comment.
    (let ((p (progn (search-forward "const") (match-beginning 0))))
      (should-not (nth 8 (syntax-ppss p)))
      (should-not (get-text-property p 'shljs-command))))
  (dolist (text '("if (c) $ (1);\n" "if (c) $ = 1;\n" "while (a) $ in o;\n" "if (c) $ .ajax();\n"))
    (shljs-test-with text
      (should-not (text-property-any (point-min) (point-max) 'shljs-command t)))))

(ert-deftest shljs-body-indentation ()
  "The command line on the line after `if (c)' or `else' is its body (PLAN 5.13)."
  (shljs-test-with "function f() {\nif (c)\n$ ls -l\nelse\n$ echo e &\nif (d) $ ls\nconst n = 1;\n}\n"
    (setq indent-tabs-mode nil)
    (setq-local js-indent-level 2)
    (indent-region (point-min) (point-max))
    (should (equal (buffer-string)
                   "function f() {\n  if (c)\n    $ ls -l\n  else\n    $ echo e &\n  if (d) $ ls\n  const n = 1;\n}\n"))))

(ert-deftest shljs-function-dollar ()
  (shljs-test-with "function$ up(args, input, output) {\n  $ ls\n}\nfunction$ = function$ in o;\nimport function$ from \"./m.js\";\n// function$ x\nconst s = 'function$ y';\n"
    (should (shljs-test-has 'font-lock-keyword-face "function$"))
    (should (shljs-test-has 'font-lock-function-name-face "up"))
    (should (shljs-test-has 'shljs-command-face "ls"))
    (should-not (shljs-test-has 'font-lock-keyword-face "function$" 1))
    (should-not (shljs-test-has 'font-lock-keyword-face "function$" 2))
    (should-not (shljs-test-has 'font-lock-keyword-face "function$" 3))
    (should (shljs-test-has 'font-lock-comment-face "function$" 4))
    (should (shljs-test-has 'font-lock-string-face "function$" 5))
    (let ((index (funcall imenu-create-index-function)))
      (should (equal (car (assoc "up" index)) "up"))
      (should-not (assoc "in" index))
      (should-not (assoc "from" index)))))

(ert-deftest shljs-function-dollar-expression ()
  "An expression (PLAN 5.23): coloured, and in imenu."
  (shljs-test-with "const f = function$ down(args, input, output) {\n  $ ls\n};\n"
    (should (shljs-test-has 'font-lock-keyword-face "function$"))
    (should (shljs-test-has 'font-lock-function-name-face "down"))
    (should (assoc "down" (funcall imenu-create-index-function)))))

(ert-deftest shljs-command-arrow ()
  "A command arrow function (PLAN 5.32): its $ is a keyword, also at the
start of a line, where it is no command line; $ (x) and o.$ (x) are not."
  (shljs-test-with "const up = $ (args, input, output) => {\n  $ ls\n};\nconst d =\n  $ (a) => {};\nconst v = $ (\"#id\");\nconst w = o.$ (a) => 1;\n"
    (should (shljs-test-has 'font-lock-keyword-face "$ ("))
    (should (shljs-test-has 'font-lock-keyword-face "$ (" 1))
    (should-not (shljs-test-has 'shljs-command-face "(a)"))
    (should-not (shljs-test-has 'font-lock-keyword-face "$ (" 2))
    (should-not (shljs-test-has 'font-lock-keyword-face "$ (" 3))))

(ert-deftest shljs-auto-mode ()
  (should (eq (cdr (assoc "\\.shljs\\'" auto-mode-alist)) 'shljs-mode)))

;;; shljs-mode-test.el ends here
