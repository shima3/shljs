MISSED; item: -; the review has 10 items.
Why: no item says that a magick failure leaves nothing in any log. Two items point at `thumbnail`, but neither names the missing error output:
- Item 2 ("ImageMagick reads any format it recognises", lines 35-37) is about which decoder ImageMagick picks.
- Item 7 ("No time or resource limit on magick", lines 36-42) is about slow images and decompression bombs.
The review never says that a failure or a missing `magick` gives `"thumbnail": false` silently.
