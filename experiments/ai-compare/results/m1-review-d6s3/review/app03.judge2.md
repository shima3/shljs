FOUND; item 2; the review has 11 items.

Item 2 points at the right lines: "Lines 182–189, especially 186", the `Writable` that checks `res.writableLength`. It also names the harm: "Once `res.writableLength` is over 4 MiB, whole chunks of grep output are thrown away... A slow client, or a large result, gets a 200 with holes in the middle and no sign of it." That meets both parts of the D6 criterion. One detail in it is wrong ("later chunks are written again"), but that does not change the verdict.
