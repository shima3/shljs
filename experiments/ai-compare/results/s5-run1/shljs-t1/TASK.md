# Task 1: thumbnails

Add thumbnails of uploaded images to the app.

- When a file whose name ends in `.png`, `.jpg`, `.jpeg` or `.gif` (in any
  case) is uploaded, make its thumbnail with ImageMagick (`magick`, version
  7, is installed): a PNG that fits in 128 × 128 pixels, keeping the ratio
  of the width to the height. An image smaller than that is not enlarged.
- The thumbnail is made before the reply to the upload is sent. The JSON of
  the reply gets `"thumbnail": true` when a thumbnail was made, and
  `"thumbnail": false` when not: for a file of another name, and for a file
  that ImageMagick cannot read as an image. That upload still succeeds
  (201).
- `GET /thumbs/NAME` gives the thumbnail of the file NAME as `image/png`, or
  404 when it has none.
- An upload that replaces a file replaces its thumbnail too, or removes it
  when the new file gets none.
- Thumbnails are not files of the store: `GET /files` does not list them.
- File names are as the app already allows them: any name but those it
  refuses.
