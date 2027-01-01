# Dropdowns that replaced windows

Most settings and questions in Trade open as a dropdown beside the button you
clicked, not as a window over the screen, so the chart stays in view (Tyler,
30 Dec 2026: "instead of opening a modal, open it in its own dropdown with a
back button. All the cards that was in the model should now be a collapsible
card").

## How every one of them works

- **One thing opens inside another in the same box.** A click on a wallet's ⋮
  puts its details where the list was, under a back arrow. There are never two
  boxes for one path.
- **A dropdown keeps one width through all its views** (Tyler, 30 Dec 2026: "the
  wallet and folder should keep teh same width"). That is the shared 326px, the
  same as every other dropdown's.
- **The back arrow and Escape both go back one view.** The keyboard lands on
  the row that was opened. On the first view, Escape closes the dropdown.
- **A click outside closes it**, and so does a second click on its button.
- **Typed work is not lost by a stray click.** A view with a Save or send
  button stays open on a click outside while something in it is unsaved. Cancel
  throws the edits away at once. The back arrow and Escape ask "Discard
  changes?" first, because they are also the way through the menu.
- **Nothing closes while something is being sent**, so its answer is seen.
- **Settings save themselves.** Only something that changes an order, a
  position, a wallet's key or a copy has a button of its own.
- **Groups of settings are cards that fold.** Each stays how it was left, for
  the account. It holds 120 cards (`src/lib/trade/card-folds.ts`), and a save
  over that is refused, so count the new ones when adding cards.
- **A card with a refused value opens itself** and stays open once the value is
  put right, so it never shuts under the box being typed in. It can't be folded
  while the value is wrong.
- **A table has one dropdown, not one per row.** It hangs from the button that
  was clicked. A second click on that button closes it, and the second click of
  a double-click does nothing. The keyboard starts on the dropdown itself, so a
  held Enter never answers its question.
- **It fits the screen.** The box is never taller than the room under its
  button. The middle scrolls, and the name and the buttons stay in view.

## What still opens a window

- Deleting something for good, and the other "are you sure?" questions, as the
  UI standard says. Two were moved into their dropdowns because Tyler picked
  them on 30 Dec 2026: emptying a wallet (`../wallets/flatten-wallet.md`) and
  stopping a copy (`../copy-trade/copying.md`).

## Code

- `src/components/shared/dropdown-view.tsx`: `DropdownViews` is the dropdown and
  `DropdownView` one view in it. They come from the shell.
- `src/components/trade/ask-view.tsx`: a question in a dropdown.
- `src/components/trade/option-card.tsx`: the card that folds. `problem` is what
  opens it. `foldId` lets many records share one remembered fold. `styled` gives the
  card the border from Settings, Styling.
- `src/components/shared/clicked-dropdown.tsx` with `use-dropdown-at.ts`: the one
  dropdown a table shares between its rows.
- `src/components/trade/card-folds.tsx`: `CardFolds` when the page's loader reads the
  folds, `PageCardFolds` for any other page.
