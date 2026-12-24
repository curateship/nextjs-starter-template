# Pictures on carousel slides

The shelf belongs to the carousel project, so it is shared by every carousel
in it ([carousel-project-carousels.md](carousel-project-carousels.md)).

The Image panel in the carousel editor takes pictures and clips four ways:
upload them, drop them, pick them from a collection, or find a free photo on
Pexels. A cropped picture can be moved inside its box.

## Uploading and dropping

- **Drop or click:** drop files on the dashed box in the Image panel, or click
  it to pick files. Both upload onto its carousel project's shelf.
- **Dropping on the slide** uploads the files and places them on the picked
  slide. The first is centred where it was dropped, and each next one sits 20
  pixels further down and right. One drop is one undo step.
- **What it takes:** PNG, JPG and WEBP pictures, and MP4, MOV and WEBM clips
  (see [carousel-video-slides.md](carousel-video-slides.md)). Anything else
  is refused before any upload starts, with "Only pictures and clips can go on
  a slide".
- **Room:** a drop that would pass 50 layers on the slide is refused with the
  usual message.
- **While uploading** the slide says "Uploading…".
- **The + says what it takes:** "Upload a picture or clip".
- **An upload that fails** says why in the red toast, and the pictures already
  in the panel stay on screen.
- **More files than fit:** the panel lists 30 at a time and loads the next 30
  as its foot comes into view, saying "30 of 84", as the video editor's Media
  does ([media-panel.md](media-panel.md)).

## Moving a cropped picture

A picture set to Fill or Crop covers its box and loses the parts that do not
fit. Which part shows can be moved.

- **On the slide:** double-click the picture. Its outline turns dashed, and
  dragging moves the picture inside its box. Dragging right shows more of its
  left side. Escape, or a click anywhere else, ends it. The whole drag is one
  undo step.
- **In the inspector:** Crop position, under Fit, has two sliders, Left to
  right and Top to bottom, from 0 to 100. 50 and 50 is the middle, where every
  picture starts.
- **Fit shows the whole picture,** so it has no crop position.
- **Saved as** `focusX` and `focusY` on the layer. Missing means the middle.
- **Align all slides** never copies a crop position, because it belongs to
  the picture, not the box.

## Fill used to stretch in the export

Before 21 Oct 2026 the canvas drew Fill as a crop and the export drew it
stretched, so a photo whose shape differed from its box came out squashed.
Both now crop, and the export places the picture with its real size and the
crop position (`pictureRect` in `src/server/video/carousel-export.ts`).

## Pictures from your collections

The Image panel's header has a magnifier, a funnel and +. The magnifier opens
a menu of what to search (Tyler, 4 Nov 2026): Search media, which opens a box
to search this carousel's files, and Search Pexels, which opens the Pexels
photo search below. Either opens beside the magnifier with the cursor in it.
The + uploads files. The funnel opens a filter menu drawn from Tyler's
picture of 29 Oct 2026 (`MediaFilterMenu` in `studio-media-filter.tsx`). The
video editor's Media panel had the same menu until 5 Dec 2026, when it
became one dropdown of types and collections without saved views
([media-panel.md](media-panel.md)); this one keeps the menu, with these
rows:

- **Type** has only Video and Image, because sound never goes on a slide.
  None on shows both.
- **Collection** starts with This carousel, then each collection, then **+
  New collection**. There is no All media, no Uncollected and no Clear
  filters. Picking This carousel and turning the types off is the reset.
- **The numbers:** This carousel counts this carousel's own files. A
  collection counts its files from your whole library. Both use the ticked
  types and the search.
- **Saved views** come first once one is saved, and Save view is at the
  menu's foot. They are kept under `carousel-media:library` and show in
  every carousel. Right-click a view or a collection for Rename and Delete.

Picking a collection lists its pictures and clips from your whole library,
not only this carousel's uploads. Until 29 Oct 2026 a collection listed
pictures only. A file placed from a collection joins its carousel project's shelf.

The panel shows a loading row until its first list arrives, so nothing says
"empty" before it has looked. A list that fails to load says why, with Try
again. After that:

- **No files of its own:** the dashed "Drop or import media" box is the only
  message. It shows with no search typed and no type picked in the filter.
- **A search or filter that finds nothing:** "Nothing here matches the search
  or filter."
- **An empty collection:** "Nothing in this collection yet."

Files dropped on the canvas still join the shelf.

The collections task (`#archive/features/25-collections-you-can-make.md`)
only ever covered the video editor's Media panel. No reason for leaving
carousels out was written down, so this was scope, not a decision. A
collection's pictures have no delete on their right-click here, because they
belong to the library, not to this carousel.

## Pexels photos

Search Pexels, in the magnifier's menu, searches Pexels' photo library in a
box beside the magnifier, and the photos scroll inside it. Until 4 Nov 2026 it
was a "Free photos" section at the foot of the Image panel; Tyler asked for it
to be named after Pexels and moved into the search menu.

- **The shape:** a 4:5 or story carousel asks for tall photos first, a square
  one for square photos.
- **One press** downloads the photo on the server, keeps it in the library
  and on its carousel project's shelf, and places it on the slide.
- **The credit:** the photo's description is "Photo by Jane Doe on Pexels"
  with the photo's and the photographer's pages. The grid links to Pexels.
- **The key:** set by an admin in Settings → Pexels (`/admin/settings/pexels`).
  A free key comes from pexels.com/api, and pasting it saves it by itself. It
  is kept scrambled in `video_settings.pexels_api_key`, and the browser only
  ever sees its last four characters. Test this key sends one search for one
  photo, which counts against the hour.
- **The hour:** Pexels allows 200 requests an hour and 20,000 a month. The app
  counts every request of the last hour and refuses the 201st itself, rather
  than waiting for Pexels to. The count lives in the web process, so a restart
  forgets it, and Pexels' own refusal (HTTP 429) is the backstop. Either way
  the window shows a sentence that starts with "Pexels".
- **What is fetched:** only Pexels' picture host, `images.pexels.com`, and a
  redirect away from it is refused.
- **The Thumbnail editor's Add → Stock photo** uses the same search and
  keep, with landscape photos for a wide thumbnail and portrait for a tall
  one, kept on the thumbnail's project (`thumbnail-stock.ts`, which calls
  `keepStockPhoto` in `carousel-stock.ts`; [thumbnails.md](thumbnails.md)).
- **Photo search is the only thing that uses Pexels.** The editor's B-roll
  tool, which searched Pexels for video clips, was removed on 5 Nov 2026
  (Tyler: "remove the b-roll with pexels feature").

The code is `searchPexelsPhotos` and `downloadPexelsPhoto` in
`src/server/video/pexels.ts` and `src/server/video/carousel-stock.ts`.

## Stickers

The Text panel's stickers are your own list, the same one the video editor
uses (see [stickers.md](stickers.md)). An emoji lands as a text layer, as the
fixed eight always did, and is drawn as a picture from an open set on the canvas
and in the export (stickers.md, "Emoji inside words"). A picture sticker lands as a picture a third of the
slide wide, in the middle. Adding or removing a sticker in either editor
changes the list in both.
