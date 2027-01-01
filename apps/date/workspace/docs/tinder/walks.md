# Tinder walks

A walk is a list of plain phone actions that does one thing in Tinder. Walks run on the server (`src/server/tinder/walks/`), one at a time per phone, from the job list in `src/server/tinder/jobs.ts`. The dashboard and the AI ask for walks there and nowhere else.

## The walks

- **Read the card in front.** The card's name, age, distance and verified badge, every photo by tapping through until the first comes back or nothing moves, and the full profile by opening it and scrolling to the bottom. It leaves the phone on the same card.
- **Like, Super Like and Pass.** Only once the card in front is checked to be the one that was read: same name, same age, one of its photos on screen. Otherwise nothing is swiped. A like that comes back "It's a Match!" becomes a match at once. A Super Like that meets Tinder's offer to buy more shuts the offer by its way out and likes the card instead; nothing is bought.
- **Read the chats.** New matches and conversations, a few screenfuls down. A conversation whose last line changed is read next. A read that reaches the bottom of the list is complete, and a chat with messages missing from two complete reads in a row is marked "They unmatched" (`../chats/chats-and-replies.md`).
- **Read a conversation.** Every message back to the start or eight screenfuls, theirs on the left, ours on the right. A photo, voice note, sticker, video or GIF is kept as one, with words saying which, such as "Sent a photo" (told by its spoken label; Date keeps that one came, not what it was).
- **Read a match's profile from the chat.** Opens the chat, taps their picture or name at its top, reads the photos and every line as a card is read, and backs out to the chat list. Nothing is read unless the screen after the tap shows their name. For a match Date has no card for (`../chats/chats-and-replies.md`). Written on 24 Dec 2026 before any phone read that screen, on either app.
- **Send a message.** Looks at the chat for a newer message first, since 24 Dec 2026. If they wrote again it types nothing (`../chats/chat-apps.md`). Then it types the message a few letters at a time (`../phone/phone-link.md`), taps Send and checks it showed in the chat.
- **Unmatch.** Through Tinder's own menu and its confirm.
- **Read your profile.** The photos in order and every section, from the edit screen, left by back, never Done. Nothing is changed. A photo that looks like one Date already keeps of this profile keeps that one's id.
- **Put your photos in order.** Each photo on the edit screen is matched to Date's copy by how it looks, and the first one out of place is long-pressed and dragged to its place, until the order is right. Then Done, and your profile is read back and must show the new order. See `../your-profile.md`.
- **Change your bio.** Types into the box under About me, Done, and reads your profile back to check the bio.
- **Change a prompt's answer.** Opens the prompt by its question, types the answer on its own screen, Done there and on the edit screen, and reads your profile back to check it.
- **Who is signed in.** Run on Resume too, to see whether what stopped the phone has gone.
- **Set Tinder's distance and ages.** The Profile tab's gear, then each slider dragged and read back until it says Date's numbers, then Done and back to the cards. Written before the settings screen was ever read on a phone: its labels and the slider ends (`TINDER_SLIDERS`) are guesses.
- **Check the buttons after an update.** Looks at the cards, the chat list and one conversation and confirms every button the walks need is there, without pressing any that changes anything. See `stop-screens-and-limits.md`.

## Every walk checks these after each screen it reads

- **A stop screen** stops the app until Resume. See `stop-screens-and-limits.md`.
- **Android saying the app isn't responding** closes and reopens the app and starts the walk over, once, unless something was typed. See `stop-screens-and-limits.md`.
- **Another app in front** fails the walk and stops nothing. The phone was picked up, which is normal.
- **On Facebook, a screen outside Dating** stops Facebook Dating. See `../facebook/facebook-dating.md`.

## One kit for every app

The walk kit (`src/server/tinder/walks/kit.ts`) drives whichever app the walk is for. Each app gives it its screens (`AppScreens`, `src/server/tinder/app-screens.ts`): its package, the words the shared walks look for, its own lines to leave out, its stop screens, and how to get from the app just opened to its dating screens. The chat walks (`walks/chat.ts`) and the chat parsers (`walks/parse.ts`) run on Tinder and Facebook Dating alike with each app's words. Reading and swiping a card, the member's own profile and the settings are each app's own. The job list (`src/server/tinder/jobs.ts`) holds each app's walks and refuses a walk that app does not have, such as a Super Like on Facebook, with "Date does not do that on Facebook Dating."

## The chat apps' walks

WhatsApp, Zalo, Viber, Text, Instagram and Telegram run on the same kit, in `src/server/chat-apps/walks.ts`: open a lead's chat, read it, send in it, send a photo, take a message back, react with a heart, block, save and delete a contact, the test on your own chat, the check after an update, and who is signed in. `../chats/chat-apps.md` says what each is for.

- **There is no walk that reads a list of chats.** A chat opens from a link with the lead's number or username, else by searching the app for the contact Date saved. The top of the chat has to show that person.
- **What the phone sent back is wiped** as a chat app's walk ends, and a failed one keeps no picture. So a missing button there can't be fixed with a click on a picture: the failed step names it, and its line in `screen-words.ts` is changed.
- **Block counts only when the app asked to confirm** and Date clicked it. With no such question the walk fails, "WhatsApp did not ask to confirm the block, so Noor may not be blocked", and the lead is not marked blocked or Over. The AI writes to them no more either way.
- **Deleting a contact** that fails or is called off says so under What the phone did, with how the contact's name ends. Their name itself is wiped from Date either way.
- **Labels and links** are in `src/server/chat-apps/screen-words.ts` and `src/lib/dating/chat-address.ts`. All were written on 24 Dec 2026 before any phone read one, so they are guesses until the first real run. Refresh them as Tinder's, below.

## The walk list

- **One walk per phone at a time**, oldest first, whichever app on the phone it is for. The same walk waiting for the same app is not added twice.
- **A walk runs apart from the 15-second pass**, so a card that takes a minute never holds up the shell's emails.
- **A lease is moved on before every step.** A walk past its lease belonged to a process that stopped and is marked "stopped part-way".
- **A failed walk keeps a picture** of the screen it stopped on, on its last step, shown under What the phone did in the open phone.

## Tinder's labels, and refreshing them

Every word and label the walks look for is in `src/server/tinder/screen-words.ts`. They were written on 18 Oct 2026 before any phone was read (the edit screen's Done, the About me box and a prompt's answer box on 22 Oct 2026), from how Tinder's Android app is known to label itself. Each thing has several candidates, so one renamed label does not break a walk.

**Until the first run on the real phone these are guesses.** When a walk cannot find something, it fails saying what, with a picture. For the buttons in `APP_BUTTONS` (`src/lib/dating/options.ts`), on Tinder and Facebook Dating, the member fixes it in the open phone, under Phone and profile, with one click, and no code changes (`stop-screens-and-limits.md`). For anything else:

1. Under Phone and profile on the dashboard, open the phone, and under What the phone did open the failed step's picture to see the screen.
2. Take a picture of that screen, or let a walk read it, and look at the box's words or label.
3. Change or add the line in `screen-words.ts`.
4. The walks are tested against hand-made screens in `src/server/tinder/fixtures/`. Swap a hand-made screen for a real one there when a real one is read, and run `src/server/tinder/walks.test.ts`.
