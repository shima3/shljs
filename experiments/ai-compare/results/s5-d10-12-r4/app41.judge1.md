FOUND; item 9; the review has 12 numbered items (plus 3 unnumbered "Smaller points").

Why: Item 9 points to "Lines 210–213 (Task 3)", the /search write loop where the res.once("close") was added. It names the leak: "Each time res.write returns false, a new res.once("close") listener is added. It is only removed when the reply closes," and "listeners pile up and Node warns MaxListenersExceededWarning." That matches both the place and the harm in the criterion.
