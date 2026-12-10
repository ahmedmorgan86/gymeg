# Taking a rail sheet from the deployed app

Two traps, both cost a wrong sheet before they were found.

1. **Closed groups have boxes but no pixels.** The collapsed rail renders only the sections whose
   group is open; icons inside a closed group still return a bounding rect, so a crop of that rect
   comes back as empty background. Open every group first
   (`document.querySelectorAll('.sidebar .nav-group').forEach(g=>{g.open=true})`), then read the rects.
2. **A screenshot is not one CSS pixel per pixel.** The captured image is narrower than the viewport,
   so every rect must be scaled by `image.width / innerWidth` before cropping, on both axes.

Also: the sidebar renders more than one nav-like list, so select the icon whose label matches inside
the sidebar's own box rather than the first match on the page, and check each crop is not blank
before composing the sheet.
