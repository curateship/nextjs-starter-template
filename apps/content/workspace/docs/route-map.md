# The route map

A walk's route, drawn from its tour subtitles, shown on Google's map in the
video's Route tab, laid on the video as a map in the corner and a map at the
start, and every walk of a project shown on one map on its Content list.

Tyler picked it on 8 Dec 2026 (task `Features/06-walk-editing-and-route-map.md`,
Parts 22 to 26). The camera, a DJI Osmo Pocket 3, saves no location, so the
route cannot come from the footage. His rule: **"It should use the subtitles
markers to determine its location"**. He picked **Google Maps**, the same as
Directory, with the key in Content's settings, and the corner **"Top right,
whole walk"**.

## Where the places come from

Every subtitle whose first line starts with 📍 is a place, and its start is
when the walk was there (`routeStops` in `src/lib/video/route.ts`). The rest of
the line is the place's name; a full stop or comma at its end is dropped, and
later lines of the same subtitle are left out ("📍 St. Lawrence Market" then
"Built in 1803" is the place St. Lawrence Market). The walking-tour edit
already writes these lines, so a tour edit gives a route for free.

Because the places are the subtitles, the route follows every cut, trim and
Clip preview by itself: the subtitles move with the footage (`close-gaps.md`).
The same name twice is one place, visited twice; names are matched without
caring about capitals or spaces at the ends.

At most 200 places a walk are kept.

## The Route tab

On a video's ⋮, after Languages, on Content, in the Editors block and in the
editor (`draft-panel.md`; Tyler, 20 Dec 2026: "Move the route card into a tab
here"; it was a card after Subtitles until then). It shows only for a video
with at least one 📍 line, and never for a guest, because the key is the
owner's.

- **City:** typed once, so "Union Station" is looked up in Toronto. Saved when
  the box is left. Find places with no city turns the box red and says "Type
  the city first.", even when the 📍 lines name the city, because a bare place
  can be found in another country.
- **The map:** Google's map with the places in time order joined by a red
  line, each pin numbered as the list is. It shows once one place is on it.
  Until Google's map has loaded the box stays empty, with "Loading the map"
  for a screen reader only (no circle or words in a card's body, Tyler, 7 Nov
  2026, `loading-row.tsx`).
- **The list:** each place once, at the first time it comes up, with what is
  known of it: Not looked up, Found, Not found, or **Placed by hand**.
- **Find N places · about 2¢:** looks up each place not looked up yet, at
  half a cent each (Google's price, $5 for 1,000), and says the price on the
  button before it is pressed. A place found, not found or placed by hand is
  never looked up again, so a second press costs nothing. At most 50 a press;
  the button names the number it will look up.
- **Move:** under each place. Press it, then press the map where the place
  really is; Esc or Stop leaves it as it was, and Esc
  leaves the ⋮ open. Dragging a pin does the same. A
  place moved is **Placed by hand** and never looked up again (Part 23). A
  place Google could not find says "Not found, move it by hand".
- **Map in the corner** and **Route map at the start:** two switches, on to
  begin with, saved at once.
- **Put on the video · under 1¢** (editor only): makes the two map pictures
  with Google's static maps, a fifth of a cent each, keeps them in the
  project's Media, and lays them on the timeline. It needs two places on the
  map and one switch on. Pressed again it reads **Put on again**, and
  replaces what it laid before. **Take off the video** removes it. Each is one
  Undo step.

## On the video

The route goes on two lanes of its own, under any Ads lanes and over
everything else (`src/lib/video/route-lanes.ts`):

- **The route map at the start:** the whole route, wide, for 3 seconds where
  the Clip preview ends (at 0:00 with no preview), fading in and out. It lies
  over the footage, which keeps playing and keeps its sound; the video does not
  get longer.
- **The corner map:** a square map of the whole walk in the top right, a
  little over a quarter of the frame's shorter side, from the end of the
  opening map to the end of the video (Tyler: "Top right, whole walk").
- **The dot:** a small filled blue circle over the corner map that moves along
  the route, from place to place in a straight line between their times. It
  is an ordinary circle shape that follows a track (`follow-track.ts`), so
  the editor's preview and the export draw it with nothing new.

The pictures are ordinary picture clips. After a cut, or a place moved, press
Put on again so the dot keeps up: the dot's track is worked out when it is
laid, and is not moved by later cuts.

## All walks on one map

On a project's Content list, a **Map** icon joins Grid and List once one of
its videos has a route with two places on the map (Tyler: "Map in Grid/List",
Part 26). It shows every such walk as its line in its own colour, sixteen
of them before two walks share one, with the names under the map. Pressing a line or a name shows that video on the right,
as pressing its card does, and its line grows thicker. Grid or List puts the
list back. This browser remembers the Map pick. Only the owner sees it.

## The two keys

Two keys in **the ⋮ of Projects, under Google Maps**, each scrambled like the other keys, as
Directory keeps its two:

- **Key for the server** (`video_settings.google_maps_key`): looks
  places up and makes the map pictures. It needs the Geocoding and Maps Static
  APIs and no website limit, and it never leaves the server. **Test this key**
  looks up one place, which costs half a cent. Without it, Find places and Put
  on the video are not offered.
- **Key for the page** (`video_settings.google_maps_browser_key`):
  draws Google's map in the Route tab and on the project's Map. It needs the
  Maps JavaScript API. The owner's browser is sent it, only after the video or
  project is checked as theirs and only with a route to draw, so it should be
  limited to the site's address in Google's console. The server can't try a key
  limited that way, so this key has no Test button; the Route tab's map shows
  whether Google takes it. Without it, the tab lists the places with no map
  and no Move, and the project has no Map icon.

The same key can be pasted in both, at the cost of sending an unlimited key
to the browser.

A refused key says so ("Google Maps refused the key. Check it is right and
allows the Geocoding and Maps Static APIs."). Each place is kept the moment
Google answers, so a refusal part way through keeps the places already paid
for. Find places and Put on the video are each limited to 30 presses an hour.

## Where it is kept

`video_routes`, one row per video (drizzle/0300): the city, each place by its
name (found, placed by hand, or not found), and the two switches. The row is
made by the Route tab and goes when the video is deleted. Only Google's own
address is ever fetched, and no redirect is followed.

## Not checked yet

The local app has no Google key, so Google's own map, the lookups and Google's
map pictures have not been seen with a real key. The tab, the key cards, the
Map icon and the map's pins, line, Move and picking were checked with a
stand-in for Google's script. The corner, dot and opening were seen on the
editor's stage with a library picture standing in for Google's, and are
covered by `src/lib/video/route.test.ts`.
