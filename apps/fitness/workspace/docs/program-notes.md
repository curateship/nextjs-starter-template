# A program's left page and its notes

The left panel of a program is a page, as a trip's is in Travel (Tyler, 1 Jan 2027).

- **The page** starts with two blocks, This week and Notes. "/" adds a heading, a list, a picture or a block that was taken away. Blocks change places, and Lock blocks in the ⋮ stops changes.
- **Each person has their own page** on a program. A coach's page is theirs, so neither sees what the other wrote.
- **The cover** is the program's own, so everybody who can open it sees the same one. It carries on, faintly, behind the right panel's header. An exercise of your own with a picture shows that picture there instead.

## Notes

- New note opens a blank one in the page's place. It saves as you type. Pin keeps it first, and Delete moves it to the program's Bin for 30 days (`the-bin.md`).
- Only the person the program belongs to can read them. A coach sees a line saying so, and the server refuses them.

## Code

`src/components/fitness/program/program-left.tsx` and `program-blocks.tsx`, the server in `src/server/fitness/pages.ts` and `program-notes.ts`.
