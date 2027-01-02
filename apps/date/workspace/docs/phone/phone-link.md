# The phone link

Date runs Tinder from the member's own Android phone. A small Date app on the phone has the permission a screen reader uses: it reads what is on screen and taps, swipes and types. The phone always dials out to Date; nothing on it is reachable from outside.

The server half is copied from Promo's rack link and trimmed to one phone talking for itself: no adb, no USB, no proxies. Date does not connect to Promo; the copy is Date's own.

## The phone app

- **Source** is in `android/`, Kotlin, Android 12 or newer. `android/README.md` says which phone to buy and how to build and install it.
- **It has not been compiled**, version 1.1.0 of 24 Dec 2026 included. The Mac it was written on has no Java or Android tools. The first build in Android Studio is its first check.
- **One screen.** Once paired, the top says so, with the "Date is in control" switch, "Here" or "Away since 9:40 PM" by the same 45 seconds the dashboard uses, and Unpair, which asks first. Under it are three steps, each marked Done or To do: turn on Date's permission, type the server address and the six-digit code, and **Allow** Notifications and Contacts, each with a line on what it is for. A problem shows in red under the box it is about.
- **It runs as a foreground service** with a quiet notification, so Android does not stop it.

## Pairing

- **Pair a phone**, in the header of Phone and profile on the dashboard, asks which app and shows a six-digit code that works once, for ten minutes. Only its hash is kept. The code is made for one app, and the phone it pairs becomes that app's phone (`../profiles.md`). Add an app shows one too. Once the ten minutes are up the code goes, and "This code has expired." stands there with **New code** in the grey footer, which makes another for the same app and phone.
- **The phone posts the code** to `/api/phone/pair` and gets its key back once. The key is kept encrypted with the server's key.
- **Ten tries per address per fifteen minutes**, so a code cannot be guessed.
- **Unpair** stops the key at once, cancels everything waiting and stops every app's loop on it. The phone's record and history stay; Pair it again gives a new key.
- **A second app on a paired phone** needs no code: Pair a phone offers each paired phone by name, **Use Pixel 8a** (`shareAPhone` in `src/server/phone/link.ts`). The two apps' swiping hours may not overlap.
- **The server needs `CUSTOM_SHELL_SECRET_ENCRYPTION_KEY`** set, or pairing is refused with words saying so.

## The signed messages

Every message after pairing is signed both ways with the phone's key (`src/server/phone/signing.ts`, the same rule as Promo's rack). A changed body, a copied message sent again, a message sent to another address or a clock five minutes out is refused.

| Address | When | What |
| --- | --- | --- |
| `/api/phone/check-in` | every 15 seconds | battery, time zone, Tinder's and Facebook's versions, whether either is in front, the phone's own switch, each chat app's version, which app its texts are in, and what it can do. The answer holds who to listen for |
| `/api/phone/next` | in a loop | the next action, held open up to 20 seconds when nothing waits |
| `/api/phone/result` | after each action | its answer and a picture of the screen |
| `/api/phone/screen` | while a window watches | the newest picture of the screen |
| `/api/phone/heard` | when a lead wrote in a chat app | which lead, and never what they wrote |
| `/api/phone/photo` | when it is about to share a photo | asks for that one photo, which the server gives only while it is being sent |

These addresses are outside `src/lib/api/`, so the shell's guard test never sees them. The signature is their only lock, and `src/server/phone/routes.test.ts` checks every one refuses a wrong signature.

## Plain actions

Open an app, read the screen, tap, swipe, type, back, home, take a picture, close an app. Since version 1.1.0 also open a chat from a link, save or delete a contact Date made, and share a photo into an app. Everything that knows what Tinder or Facebook looks like is on the server, so an update to either is a server change, not a new phone app.

- **Reading the screen** sends every box on it, its words, label, view id and place, plus a picture. With `settleMs` it waits that long first, which is how a screen Facebook was still drawing gets a second look.
- **Closing an app** goes to the home screen, then asks Android to end the app, which it does only for an app in the background (the `KILL_BACKGROUND_PROCESSES` permission). A frozen Facebook is closed this way, once, before a walk starts over.
- **A tap, swipe, type, back or home** can ask to read the screen once it settles, in the same answer.
- **Typing goes at a person's pace.** The server sends `letterMs`, about how long a letter takes, and the phone fills the box one to four letters at a time, each wait uneven. A 60 letter message takes about ten seconds. A long one goes faster, so none takes over 90 seconds. The step's time limit grows with it. A phone app from before 24 Dec 2026 does not know `letterMs` and types in one go. A walk that typed anything is still never started over.
- **An empty text box sends no words.** Android reports an empty box's grey hint as its text; the phone sends it as `hint` only, so a hint is never taken for a bio or a message.
- **A swipe with `holdMs`** rests the finger on its start that long first, then moves without lifting: a long press that turns into a drag, which is how a photo on the edit screen is picked up and moved. Up to 3 seconds.
- **Each action has a time limit.** The phone gives up when it runs out; the server waits a minute more for the answer.
- **One action at a time, in order.** Nothing is handed out while "Date is in control" is off under Phone and profile on the dashboard.

## What the phone can do

The check-in names four skills: open a link, share a photo, hear notifications, and contacts. Contacts is there only while its permission is given, and notifications only while Android has the listener running. Without it, moved leads' chats are read every 30 minutes instead.

- **An older phone app** names none, so a chat app's walk is refused with "Update the Date app on the phone." Tinder and Facebook Dating go on as before.
- **A permission not given** is said in words: "In the Date app on the phone, tap Allow beside Contacts first."

## Hearing notifications

Android hands the Date app every notification on the phone, so the rule for what leaves it is on the phone itself (`Listening.kt`), and the server checks the same again (`src/server/dating/phone-side.ts`). Tyler's picks of 24 Dec 2026, Parts 14 and 19 of `../../tasks/features/12-chats-outside-the-dating-app.md`.

- **The server says who to listen for**, at each check-in: the leads' names and numbers in each tested chat app, and the leads expected to write from a new number.
- **A lead wrote**: the phone tells the server which one, with no words. Date then opens and reads that chat.
- **A number nobody saved** is told, with its first message only, and only while a lead is expected in that app. A message from before the first of them was given the number stays on the phone.
- **A name counts as a lead's** only as a whole: "Noor S" is Noor, and "Annabelle" is not Anna.
- **After every check-in** the phone goes over the notifications still showing, so one the server missed is told again.
- **Everything else is dropped on the phone**: other people, groups, calls, and every app not on the list. With Contacts not allowed the phone can't tell who is saved, so it tells nothing about a new number.

## Contacts and photos

- **Date changes no contact it did not make.** The phone keeps a list of the ones it saved. A name the phone has already is answered as taken, and the next number is tried, "Noor 2 (Tinder)".
- **A contact renamed on the phone** is yours from then on: Date does not delete it.
- **A photo you send** is fetched, handed to the chat app and deleted from the phone about three minutes later. The chat app may read it again as it sends, so it can't go at once.

## A phone in a pocket

- **Away is normal, not an error.** A phone silent for 45 seconds reads as away since its last check-in.
- **An action still waiting after an hour** is cancelled with "Phone away".
- **A walk's step waits two minutes** for the phone to pick it up, then the walk stops saying nothing more was done.

## Pictures

Cards' photos and step pictures are other people's photos and private chats. Each is kept once, encrypted, in R2, and only its member can open it, through `/api/dating/picture/<id>`, which checks the session. Step pictures go after a week. Only what matters is kept: a card's photos, the stop screen, a picture asked for by hand, and the screen a failed walk stopped on.
