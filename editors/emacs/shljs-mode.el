;;; shljs-mode.el --- Major mode for ShlJS, JavaScript with command lines  -*- lexical-binding: t; -*-

;; Copyright (C) 2026 Kazuyuki Shima
;; License: MIT (see LICENSE in https://github.com/shima3/shljs)
;; Version: 0.1.0
;; Package-Requires: ((emacs "29.1"))
;; URL: https://github.com/shima3/shljs

;;; Commentary:

;; shljs-mode is js-mode with the command lines of shljs: lines whose
;; first non-blank characters are `$ ', outside strings and comments, to
;; the end of the line (a `\' at the end goes on to the next line).
;; A `$ ' after `)', `else' or `do' on the same line begins one too, as
;; the body of a control statement without braces (`if (c) $ ls').
;; docs/PLAN-ja.md 3.1, 5.9 and 5.13.
;;
;; In a command line, quotes and `/' do not start JavaScript strings,
;; regular expressions or comments (`$ ls /*' would start a comment in
;; js-mode); the command line is coloured as in a shell: the command,
;; built-ins, quoted words, `#' comments, redirections and operators.
;; `${...}' is JavaScript.
;;
;; Put this file in a directory on `load-path' and add:
;;
;;   (require 'shljs-mode)
;;
;; Files named *.shljs, and scripts that begin with #!...shljs, open in it.

;;; Code:

(require 'js)

(defgroup shljs nil
  "Major mode for ShlJS, JavaScript with command lines."
  :group 'languages
  :prefix "shljs-")

(defface shljs-command-line-face '((t :inherit font-lock-keyword-face))
  "Face for the `$' that begins a command line.")

(defface shljs-command-face '((t :inherit font-lock-function-name-face))
  "Face for the command of a pipeline.")

(defface shljs-builtin-face '((t :inherit font-lock-builtin-face))
  "Face for a built-in command (cd, export, exit, wait, jobs, fg, bg, alias, unalias, builtin, env, bashroom).")

(defface shljs-operator-face '((t :inherit font-lock-keyword-face))
  "Face for pipes, lists, `&' and redirections.")

(defface shljs-variable-face '((t :inherit font-lock-variable-name-face))
  "Face for the variable of `<$' and `>$'.")

(defface shljs-escape-face '((t :inherit font-lock-escape-face))
  "Face for `\\' before a character or at the end of a line.")

(defconst shljs-builtins '("cd" "export" "exit" "wait" "jobs" "fg" "bg" "alias" "unalias" "builtin" "env" "bashroom")
  "The built-in commands of ShlJS (PLAN 5.4, 5.7).")

;;; Finding command lines

(defun shljs--command-end ()
  "The end of the command line that begins at point (after continuations)."
  (end-of-line)
  (while (and (eq (char-before) ?\\) (not (eobp)))
    (forward-line 1)
    (end-of-line))
  (point))

(defun shljs--command-start (pos)
  "The beginning of the line of POS, going back over continued lines."
  (save-excursion
    (goto-char pos)
    (beginning-of-line)
    (while (and (not (bobp)) (eq (char-before (1- (point))) ?\\))
      (forward-line -1))
    (point)))

(defconst shljs--arrow-after-re
  "[ \t]+([^()\n]*)[ \t]*=>"
  "What follows the `$' of a command arrow function `$ (args, input, output) =>'
\(PLAN 5.32): a one-line parameter list without parentheses in it.")

(defconst shljs--body-command-re
  "\\(?:)\\|\\_<else\\|\\_<do\\)[ \t]+\\(\\$\\)[ \t]+\\(?:[A-Za-z_'\"-]\\|\\${\\)"
  "A `$ ' after `)', `else' or `do' on the same line, before a word, a quote,
`-' or `${': the body of a control statement without braces (PLAN 5.13).")

(defun shljs--propertize-command (b)
  "Mark the command line from B (at its `$') to its end; return the end."
  (let ((e (progn (goto-char b) (shljs--command-end))))
    (put-text-property b e 'shljs-command t)
    (put-text-property b e 'font-lock-multiline t)
    (goto-char b)
    (while (re-search-forward "[\"'`/]" e t)
      (put-text-property (match-beginning 0) (match-end 0)
                         'syntax-table (string-to-syntax ".")))
    (goto-char e)))

(defun shljs-syntax-propertize (start end)
  "Propertize from START to END as js-mode does, then the command lines.
A command line gets the text property `shljs-command', and its quotes
and `/' get punctuation syntax."
  (js-syntax-propertize start end)
  (let ((from (shljs--command-start start)))
    (goto-char from)
    ;; syntax-ppss changes the match data: take what is needed first.
    (while (re-search-forward "^[ \t]*\\(\\$\\)[ \t]" end t)
      (let ((b (match-beginning 1)) (after (match-end 0)))
        ;; `$ (...) =>' is a command arrow function (PLAN 5.32).
        (if (or (nth 8 (save-excursion (syntax-ppss b)))
                (save-excursion (goto-char (1+ b)) (looking-at shljs--arrow-after-re)))
            (goto-char after)
          (shljs--propertize-command b))))
    ;; The body of a control statement on the same line (PLAN 5.13).
    (goto-char from)
    (while (re-search-forward shljs--body-command-re end t)
      (let ((b (match-beginning 1)) (after (match-end 1)))
        (if (or (get-text-property b 'shljs-command)
                (nth 8 (save-excursion (syntax-ppss b)))
                (save-excursion
                  (goto-char after)
                  (looking-at "[ \t]+\\(?:in\\|of\\|instanceof\\)\\_>")))
            (goto-char after)
          (shljs--propertize-command b))))))

(defun shljs--extend-region (start end)
  "Extend START back to the beginning of a command line that it is in.
For `syntax-propertize-extend-region-functions'."
  (let ((s (shljs--command-start start)))
    (when (< s start) (cons s end))))

;;; Colouring command lines

(defun shljs--face (b e face)
  "Put FACE from B to E."
  (put-text-property b e 'face face))

(defun shljs--skip-braces ()
  "Skip `${...}' at point, with the braces inside it."
  (let ((depth 0) (done nil))
    (forward-char 1)                    ; $
    (while (and (not done) (not (eobp)))
      (pcase (char-after)
        (?{ (setq depth (1+ depth)))
        (?} (setq depth (1- depth)) (when (= depth 0) (setq done t))))
      (forward-char 1))))

(defun shljs--fontify-command (b e)
  "Colour the command line from B (at the `$') to E."
  (save-excursion
    (goto-char b)
    (shljs--face b (1+ b) 'shljs-command-line-face)
    (forward-char 1)
    (let ((first t))
      (while (< (point) e)
        (let ((p (point)))
          (cond
           ((looking-at "[ \t\n]+") (goto-char (match-end 0)))
           ((looking-at "\\\\\n")
            (shljs--face p (1+ p) 'shljs-escape-face)
            (goto-char (match-end 0)))
           ((and (eq (char-after) ?#) (memq (char-before) '(?\s ?\t)))
            (shljs--face p (line-end-position) 'font-lock-comment-face)
            (goto-char (line-end-position))
            (when (eq (char-before) ?\\) (forward-char 1)))
           ;; `>$ [pattern]' (PLAN 5.11): names, empty places, `...name', `...'.
           ((looking-at "\\(>\\$\\)[ \t]+\\[\\([^]\n]*\\)]")
            (shljs--face (match-beginning 1) (match-end 1) 'shljs-operator-face)
            (let ((end (match-end 0))
                  (inner (match-end 2)))
              (goto-char (match-beginning 2))
              (while (re-search-forward "\\.\\.\\.\\|[[:alpha:]_$][[:alnum:]_$]*" inner t)
                (shljs--face (match-beginning 0) (match-end 0)
                             (if (eq (char-after (match-beginning 0)) ?.)
                                 'shljs-operator-face
                               'shljs-variable-face)))
              (goto-char end)))
           ((looking-at "\\([<>]\\$\\)[ \t]+\\([[:alpha:]_$][[:alnum:]_$]*\\)")
            (shljs--face (match-beginning 1) (match-end 1) 'shljs-operator-face)
            (shljs--face (match-beginning 2) (match-end 2) 'shljs-variable-face)
            (goto-char (match-end 0)))
           ((looking-at "2>&1\\|2>>\\|2>\\|>>\\|[<>]")
            (shljs--face p (match-end 0) 'shljs-operator-face)
            (goto-char (match-end 0)))
           ((looking-at "||\\|&&\\|[|;]")
            (shljs--face p (match-end 0) 'shljs-operator-face)
            (goto-char (match-end 0))
            (setq first t))
           ((eq (char-after) ?&)
            (shljs--face p (1+ p) 'shljs-operator-face)
            (forward-char 1))
           (t
            ;; A word: quotes, `${...}', escapes and plain characters. A
            ;; `NAME=value' before the command (PLAN 5.12) leaves the
            ;; command still to come.
            (let ((word-start p)
                  (assign (and first (looking-at "\\([[:alpha:]_][[:alnum:]_]*\\)="))))
              (when assign
                (shljs--face (match-beginning 1) (match-end 1) 'shljs-variable-face)
                (shljs--face (match-end 1) (match-end 0) 'shljs-operator-face)
                (goto-char (match-end 0)))
              (while (and (< (point) e) (not (looking-at "[ \t\n|&;<>]")))
                (let ((q (point)))
                  (cond
                   ((looking-at "'[^'\n]*'?")
                    (shljs--face q (match-end 0) 'font-lock-string-face)
                    (goto-char (match-end 0)))
                   ((looking-at "\"\\(?:\\\\.\\|[^\"\\\n]\\)*\"?")
                    (shljs--face q (match-end 0) 'font-lock-string-face)
                    (goto-char (match-end 0)))
                   ((eq (char-after) ?`)
                    (forward-char 1)
                    (while (and (< (point) e) (not (eq (char-after) ?`)))
                      (if (looking-at "\\${")
                          (shljs--skip-braces)
                        (shljs--face (point) (1+ (point)) 'font-lock-string-face)
                        (forward-char (if (eq (char-after) ?\\) 2 1))))
                    (when (eq (char-after) ?`)
                      (shljs--face q (1+ q) 'font-lock-string-face)
                      (shljs--face (point) (1+ (point)) 'font-lock-string-face)
                      (forward-char 1)))
                   ((looking-at "\\${") (shljs--skip-braces))
                   ((looking-at "\\\\.")
                    (shljs--face q (match-end 0) 'shljs-escape-face)
                    (goto-char (match-end 0)))
                   ;; The wildcards of glob (PLAN 5.29): `*', `?' and a
                   ;; closed `[...]' (a `[' without its `]' is a word; one with
                   ;; `\\' in it is left plain, since `\\]' does not close it).
                   ((looking-at "[*?]\\|\\[[!^]?]?[^] \t\n'\"`$|&;<>\\\\]*]")
                    (shljs--face q (match-end 0) 'shljs-operator-face)
                    (goto-char (match-end 0)))
                   ((looking-at "[^ \t\n|&;<>'\"`$\\\\*?[]+\\|.")
                    ;; Plain characters: not JavaScript (js-mode coloured
                    ;; `for' in `$ echo for').
                    (shljs--face q (match-end 0) 'default)
                    (goto-char (match-end 0))))))
              (when (and first (not assign))
                (let ((word (buffer-substring-no-properties word-start (point))))
                  (when (string-match-p "\\`[^'\"`$\\\\]+\\'" word)
                    (shljs--face word-start (point)
                                 (if (member word shljs-builtins)
                                     'shljs-builtin-face
                                   'shljs-command-face)))))
              (setq first assign)))))))))

(defun shljs--fontify-commands (limit)
  "Colour the command lines from point to LIMIT.
A matcher of `font-lock-keywords' that colours by itself and returns nil."
  (let ((pos (point)))
    (when (and (> pos (point-min)) (get-text-property (1- pos) 'shljs-command))
      (setq pos (or (previous-single-property-change pos 'shljs-command) (point-min))))
    (while (< pos limit)
      (let ((b (if (get-text-property pos 'shljs-command)
                   pos
                 (next-single-property-change pos 'shljs-command nil limit))))
        (if (>= b limit)
            (setq pos limit)
          (let ((e (next-single-property-change b 'shljs-command nil (point-max))))
            (shljs--fontify-command b e)
            (setq pos e))))))
  nil)

;;; function$

(defconst shljs--function-regexp
  "\\_<\\(function\\$\\)[ \t]+\\([A-Za-z_$][A-Za-z0-9_$]*\\)\\_>"
  "`function$ name', which defines a command function (PLAN 3.3, 5.20).")

(defun shljs--function-p ()
  "Non-nil if the last match of `shljs--function-regexp' defines a function.
Not a property (`o.function$'), an operator after the name `function$'
\(`function$ in o'), a string, a comment or a command line."
  (save-match-data
    (save-excursion                     ; `syntax-ppss' moves point to B
      (let ((b (match-beginning 0)))
        (and (not (eq (char-before b) ?.))
             (not (member (match-string 2) '("in" "of" "instanceof" "as" "from")))
             (not (nth 8 (syntax-ppss b)))
             (not (get-text-property b 'shljs-command)))))))

(defun shljs--match-function (limit)
  "Find the next `function$ name' before LIMIT, for `font-lock-keywords'.
js-mode reads `function$' as one name, so it is coloured here as the
keyword `function' and a function name are."
  (let (found)
    (while (and (not found) (re-search-forward shljs--function-regexp limit t))
      (setq found (shljs--function-p)))
    found))

(defun shljs--match-arrow (limit)
  "Find the next `$' of `$ (args, input, output) =>' before LIMIT (PLAN 5.32).
Only a one-line parameter list without parentheses in it; not a property
\(`o.$ ('), a part of a name, a string, a comment or a command line."
  (let (found)
    (while (and (not found) (re-search-forward (concat "\\(\\$\\)" shljs--arrow-after-re) limit t))
      (let ((b (match-beginning 1)))
        (setq found (and (not (memq (char-before b) '(?. ?$ ?_)))
                         (not (and (char-before b) (eq (char-syntax (char-before b)) ?w)))
                         (save-match-data
                           (save-excursion
                             (and (not (nth 8 (syntax-ppss b)))
                                  (not (get-text-property b 'shljs-command))))))))
      (unless found (goto-char (1+ (match-beginning 1)))))
    found))

(defun shljs--imenu-create-index ()
  "The index of js-mode, with the functions of `function$' first."
  (let ((index (js--imenu-create-index))
        (fns nil))
    (save-excursion
      (goto-char (point-min))
      (while (re-search-forward shljs--function-regexp nil t)
        (when (shljs--function-p)
          (push (cons (match-string-no-properties 2) (copy-marker (match-beginning 2))) fns))))
    (append (nreverse fns) index)))

;;; Indentation

(defun shljs--command-line-at-p (pos)
  "Non-nil if POS is in a command line."
  (syntax-propertize (min (point-max) (1+ pos)))
  (get-text-property pos 'shljs-command))

(defun shljs--continued-expression-p (orig)
  "Call ORIG, `js--continued-expression-p', unless a command line is before.
The end of a command line (`-l', `&') is not a JavaScript operator."
  (if (and (derived-mode-p 'shljs-mode)
           (save-excursion
             (back-to-indentation)
             (forward-comment (- (point)))
             (and (> (point) (point-min))
                  (shljs--command-line-at-p (1- (point))))))
      nil
    (funcall orig)))

(advice-add 'js--continued-expression-p :around #'shljs--continued-expression-p)

(defun shljs-indent-line ()
  "Indent the line: a continued command line one level more than its first line."
  (interactive)
  (let ((cont (save-excursion
                (beginning-of-line)
                (and (not (bobp))
                     (eq (char-before (1- (point))) ?\\)
                     (shljs--command-line-at-p (- (point) 2))
                     (progn (goto-char (shljs--command-start (point)))
                            (current-indentation))))))
    (if (not cont)
        (js-indent-line)
      (let ((offset (- (current-column) (current-indentation))))
        (indent-line-to (+ cont js-indent-level))
        (when (> offset 0) (forward-char offset))))))

;;; The mode

;;;###autoload
(define-derived-mode shljs-mode js-mode "ShlJS"
  "Major mode for shljs: JavaScript with command lines (`$ ls -l')."
  (setq-local syntax-propertize-function #'shljs-syntax-propertize)
  (add-hook 'syntax-propertize-extend-region-functions #'shljs--extend-region nil t)
  (setq-local indent-line-function #'shljs-indent-line)
  (setq-local font-lock-multiline t)
  (setq-local imenu-create-index-function #'shljs--imenu-create-index)
  (font-lock-add-keywords nil '((shljs--match-function
                                 (1 font-lock-keyword-face t)
                                 (2 font-lock-function-name-face t))
                                (shljs--match-arrow (1 font-lock-keyword-face t))
                                (shljs--fontify-commands))
                          'append))

;;;###autoload
(add-to-list 'auto-mode-alist '("\\.shljs\\'" . shljs-mode))
;;;###autoload
(add-to-list 'interpreter-mode-alist '("shljs" . shljs-mode))

(provide 'shljs-mode)

;;; shljs-mode.el ends here
