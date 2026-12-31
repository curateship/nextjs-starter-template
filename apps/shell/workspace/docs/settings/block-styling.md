# Block, widget and panel card styling

Admin → Styling → Blocks sets how every page block looks, on every page:
the CRM's left page, Project's pages, Trade's dashboard blocks, anywhere a
page holds "/" blocks drawn as `BlockCard`
(`src/components/shared/notes/block-card.tsx`). Tyler asked for it on
7 Nov 2026: "I want to add blocks styling to styling settings. I want to
adjust to rounded corner, the gray shade bg and this padding."

- **Rounded corners**, 0 to 32px, 16px unless changed. The white tile inside
  is rounded by the same amount less the edge, so the edge stays even all
  round.
- **Grey shade**, 0 to 100%, 50% unless changed: how much of the theme's light
  grey is mixed into the block behind its white tile. 0% is white. It works
  the same in light and dark mode.
- **See-through:** the grey box is drawn at 60% (75% until Tyler's "a bit
  more see through" the same day), so a page's cover shows
  faintly through it, as through the CRM email box's header (Tyler, 8 Nov
  2026: "I like how the email box header as a bit of transparent, can you do
  that to the dashboard block", then "thats too transparent" of a box that
  was the grey alone at the shade set). What shows through is blurred 12px,
  like frosted glass ("how about we make it gassuan blur like a glass
  effect"); over the drawn sky, a smooth gradient, the blur barely shows, and
  over a picture it does. The white tile stays solid. A block that opens a
  side panel is not drawn at 60%: Panel cards → Opacity sets how solid it is,
  heading and tile, and at 100% it is fully solid. On a plain panel the grey
  reads a shade lighter than the setting alone gives.
- **Edge around the tile**, 0 to 16px, 3px unless changed: how much grey shows
  between the block's edge and its white tile, at the sides and the bottom.
- **Body shade**, 0 to 100%, 0% unless changed: how much of the theme's light
  grey is mixed into the tile under the heading, where the block's rows sit.
  0% is the white tile blocks always had. A table's heading and totals rows
  inside the tile follow it, so they never show as white bands. Tyler asked
  for it on 9 Nov 2026: "add a block styling option to change the shade of
  the block body bg".
- **Border**, 0 to 3px, 0 unless changed: a line round the whole block.
- **Border shade**, 0 to 100%, 10% unless changed: how dark that line is, as
  a share of the theme's text colour. It has its own slider because the
  Divider lines colour is too faint to see as a block's edge. It is greyed out
  while Border is 0px.
- **Shadow**, 0 to 100%, 0% unless changed: a soft shade under the block so
  it lifts off the page. At 100% the shade is black at 20%, about a lifted
  card's. Tyler asked for both on 9 Nov 2026: "Add another styling option to
  add a border and shade around the block".
- **Edge to edge**, a switch, off unless changed: advanced blocks, the live
  ones an app draws such as Dashboards, Plans and the CRM's Stages, reach the
  panel's sides instead of sitting inside its 15px of space. Basic blocks
  (Image, Callout, Checklist and the rest) keep the space. Tyler asked for it
  on 9 Nov 2026: "Add another option for blocks that its edge to edge but for
  advanced blocks only". The panel's body says how much space it has as
  `--panel-gutter` (`PANEL_GUTTER` in `src/lib/layout/panel-gutter.ts`), and
  the block's frame takes that much off each side when `--shell-block-bleed`
  is 1. A page outside such a panel has no `--panel-gutter`, so its blocks
  stay put. Rounded corners, Border and Shadow still apply; set the corners to
  0px for a block that meets the panel's sides square.

The values are saved on the site's styling (`blockRadius`, `blockShade`,
`blockInset`, `blockBodyShade`, `blockBorder`, `blockBorderShade`,
`blockShadow`, `blockEdgeToEdge` in
`src/lib/layout/styling-values.ts`), and `ShellLayout` puts them on the page
root as `--shell-block-radius`, `--shell-block-shade`, `--shell-block-inset`,
`--shell-block-body-shade`, `--shell-block-border`,
`--shell-block-border-shade`, `--shell-block-shadow` and
`--shell-block-bleed`. A site that never set them shows the look blocks had
before, because the block card falls back to those numbers. The card in
Settings has a preview drawn from the sliders' own numbers, so it moves with
the thumb; every real block changes live too.

## Widgets

Admin → Styling → Widgets is the same three settings for the widgets on
the Admin dashboard's Overview and the CRM's (`WidgetCard` in
`src/components/shared/widgets/widget-card.tsx`). Tyler split them off on
8 Nov 2026: "Because the widget sits in a shaded background it needs its own
block styling options". Overview has no middle panel, so its widgets sit on
the page's shade, where a block's grey reads differently than inside a white
panel.

- **The settings:** all seven of the blocks', with the blocks' ranges:
  Rounded corners, Grey shade, Edge around the tile, Body shade, Border,
  Border shade and Shadow. Tyler added the last four on 9 Nov 2026: "add the
  same 2 styling feature for widgets".
- **Unset, they follow the blocks' settings**, so the widgets look as they did
  before the card existed until one of its sliders is moved.
- **Stored** as `widgetRadius`, `widgetShade`, `widgetInset`,
  `widgetBodyShade`, `widgetBorder`, `widgetBorderShade` and `widgetShadow`,
  and put on the page root as `--shell-widget-radius`, `--shell-widget-shade`,
  `--shell-widget-inset`, `--shell-widget-body-shade`, `--shell-widget-border`,
  `--shell-widget-border-shade` and `--shell-widget-shadow`.
- **The preview** sits on the page's own shade, as the widgets do.

## Panel cards

Admin → Styling → Panel cards sets how the grey folding cards in a right
panel look, such as a person's Profile and Plan on the Admin dashboard
(`PanelCard` and `PanelBox` in `src/components/shared/panel-card.tsx`, and
the automation step's `InspectorCard`). Tyler asked for it on 8 Nov 2026:
"Add styling options for this card ui ... I want to change border and bg".
On 10 Nov 2026 it took every Blocks setting, in the Blocks' order: "I want
all the same ui styling the same as the blocks styling", then "i told you to
copy all of the same settings from the blocks Ui". So a panel card is drawn
as a block is: its heading on the card's grey, its rows in a tile under it.

- **Rounded corners**, 0 to 32px, 10px unless changed, the corners the cards
  always had.
- **Grey shade**, 0 to 100%, 40% unless changed: how much of the theme's
  light grey the card is around its tile, in light and dark mode. A folded card
  is the panel's own white instead (Tyler, 30 Dec 2026: "when collapsed, the bg is
  white. when uncollapsed, it goes gray").
- **Edge around the tile**, 0 to 16px, 0 unless changed: how much grey shows
  between the card's edge and its tile, at the sides and the bottom.
- **Body shade**, 0 to 100%: the tile's own grey. Unless changed the tile is
  see-through, so the rows sit straight on the card's grey as they always
  did, and the thumb sits at the card's Grey shade. Once set, the tile is
  drawn, and its rows start 12px below its top edge.
- **Border**, 0 to 3px, 1px unless changed; 0 removes it.
- **Border shade**, 0 to 100% of the theme's grey text colour. Unless changed
  the line is the theme's own border colour, and the thumb sits at 18%, about
  where that colour falls.
- **Shadow**, 0 to 100%, none unless changed, the same shadow as a block's.
- **Panel cards reach the panel's edges**, off unless changed: the cards fill
  the side panel's full width, past the 15px at its sides, as edge-to-edge
  blocks do. A card learns how far to reach from `--panel-gutter` on the
  panel body around it, so a panel body with its own padding sets that
  variable to the same amount: the automation step panel's 16px does.
- **Lines around the heading**, off unless changed: a 1px line above and
  below each card's heading, in the Divider lines colour (Styling → Divider
  lines), as every line inside a card is. Tyler asked for it on 9
  Dec 2026: "add a new styling option for panel cards to add a border above
  and below header". A card with its own border already has a line above its
  heading, so only the one below is added; with Border at 0 both are drawn. A
  folded card keeps the line below (Tyler, 30 Dec 2026: "when its collapsed.
  the top and bottom border is missing"), except where the next card's own
  line above is already there, so no line is drawn twice. Under a panel's header
  with no cover photo, an open card's grey goes under the header's line, or that
  see-through line vanished into it. With the lines on, the rows start 12px under the line below. The
  Border shade is not used, so a see-through border still leaves the lines
  showing.
- **The left panel's blocks get the lines too.** Tyler, 9 Dec 2026: "its not
  wired to the left panel". The lines go on every block in a side panel,
  such as the Admin page's Dashboards, Segments and Leads on the left, as
  Opacity reaches the top one. A block's line above is left to its own
  border (Blocks → Border), so it is drawn only while that is 0. The
  block's heading is `[data-fold-heading]` inside `[data-block-card]`, and
  the rule is scoped to `[data-side-panel-body]`, so blocks outside a side
  panel are left alone. A folded block's line below turns see-through where
  another line is already there, and keeps its 1px of space. The title is
  centred between the two lines, so taking the line away moved it half a
  pixel on every fold (Tyler, 30 Dec 2026: "clicking on the dashboard block
  header moves it a bit").
- **One line under the panel's header, never two.** The first card or block
  sits right under the header, so its own top line or border landed against
  the header's (Tyler, 20 Dec 2026: "there's a double border here"). The
  panel's body sits 1 pixel up, so the scrolling area cuts that line off. A
  header over a cover photo has no line of its own, so there the card's line
  stays. One rule in `theme.css` does it for every `[data-side-panel-body]`,
  and it reads the header's `border-b-transparent` class to tell the two
  apart, so a new covered header must hide its line with that class.
- **Line shade**, 0 to 100% of the theme's grey text colour, greyed out
  while the lines are off: how dark the lines around the heading are. Unless
  changed they are the Divider lines colour, and the thumb sits at 18%. It
  is there because a faint Divider lines colour (3% on Tyler's local site on
  9 Dec 2026) leaves the lines barely visible. The heading is `[data-panel-card-heading]` in theme.css.
- **Opacity**, 0 to 100%, 100% unless changed: how solid the first card in
  each side panel is, the block at the top of a left page (such as the Admin
  page's Dashboards block) and the first panel card on the right (such as a
  person's Profile), heading and rows alike, so the panel's cover photo
  shows through it. Tyler asked for it on 11 Nov 2026: "adjust the whole
  card so that the image in the background can see through". 0% is wholly
  clear with no blur at all ("when its 0, its completely see through in that
  theres no blur at all"); the blur grows with it, to 12px at 100%. 100% is
  fully solid. The setting is the whole of a top block's solidity, not a share
  of the 60% every other block's heading is drawn at (Tyler, 14 Nov 2026,
  after 100% still showed the cover through the Dashboards block: "if we
  already have the opacity setting then it makes no sense to have a fixed
  opacity for one block"). A first panel card on the right never had the 60%,
  so it is unchanged. The first card's border and the lines around its heading
  fade with it (Tyler, 31 Dec 2026: "connect the border to the opacity too for
  top block"), so at 0% they are gone. A panel body marks itself `data-side-panel-body`, and
  the rules in theme.css read `--shell-panel-first-opacity` and
  `--shell-panel-first-blur`. Only the first card changes. The cover runs
  160px down from the panel's top, so with the first block folded the second
  one slides up over it, and there the second block's 60% shows the cover
  while the first block at 100% does not.
- **Which cards.** `PanelCard` (heading, then the tile), `PanelBox` (one tile
  all round), the automation step's `InspectorCard`, and the page editor's
  and newsletter editor's `InspectorCard` (`src/components/shared/inspector-card.tsx`,
  since 9 Dec 2026). Both `InspectorCard`s draw a `PanelCard` with the same
  heading and spacing. The tile is `[data-panel-card-tile]` in theme.css, and a
  card's footer of buttons reaches across the tile.
- **Stored** as `panelCardRadius`, `panelCardBackground`, `panelCardInset`,
  `panelCardBodyShade`, `panelCardBorderWidth`, `panelCardBorderColor`,
  `panelCardShadow`, `panelCardEdgeToEdge`, `panelCardHeadingLines`,
  `panelCardHeadingLineShade` and `panelCardOpacity`. The
  two shade sliders save the theme's grey at the strength picked into the
  colour fields the old colour pickers used, so a grey saved before 10 Nov
  shows at its own strength. A fixed colour saved before then keeps showing,
  with "Custom colour" beside the slider, until the slider is moved. They are
  put on the page root as `--shell-panel-card-*` by `getPanelCardStyleVars`.
- **The rule** is `[data-slot="panel-card"]` in theme.css, in the components
  layer, so a class a screen puts on one card still wins.
- **The preview** is a real panel card, so it reads the values the way every
  card does.
