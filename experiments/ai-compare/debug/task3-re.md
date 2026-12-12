- `GET /search?re=PATTERN` searches the same files in the same way for
  the lines that match PATTERN, a POSIX basic regular expression (BRE);
  its case counts. The reply is as for `q`. Give `q` or `re`, not both:
  both give 400, and so does an empty `re`.
