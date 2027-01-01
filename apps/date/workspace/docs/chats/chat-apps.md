# Chats outside the dating app

A lead's chat can move from Tinder or Facebook Dating to WhatsApp, Zalo, Viber, text, Instagram or Telegram, and the AI carries it on there. It is the same lead, with the same drafts, Send and automate switch, and the AI knows everything said before the move. Built 24 Dec 2026 from `../../tasks/features/12-chats-outside-the-dating-app.md`, which holds all 60 picks.

**None of it has run on a real phone.** The phone app is not compiled, and the words, links and buttons of all six apps are written from how the apps are known to look. No chat app writes to a lead until its own test has passed on the phone (below).

## Tyler's answers of 24 Dec 2026

They outrank the code.

- **Moved to text:** "Remove and replace it". Move to takes its place everywhere.
- **After a date:** "Nothing should ever goes out to that lead at all after the date until I record how the date went".
- **How soon:** "Ai should never send messages under a minute after it read a reply", then "Minimum wait is 5 min".
- **Which number the AI gives:** "I choose".
- **When the AI may suggest moving:** "Only after they say yes".
- **Reply wait in chat apps:** "5 to 30 minutes".
- **They send a number, or ask for his, before a yes:** "Ask me".
- **He answers from his own phone:** the AI stays quiet "Until the next day".
- **A moved lead writes on Tinder again:** "Where they wrote last".

## Only leads' chats

The rule before every other one here.

- **Date never reads a chat app's list of chats.** It opens a chat by one lead's number, username or saved contact name. When the top of the chat does not show that person, nothing is read and nothing is typed.
- **No picture and no words are kept** of a list, or of a chat that is not a lead's. What the phone sent back during a walk in a chat app is wiped as the walk ends. A walk that fails keeps its reason and no picture. The live screen window still shows the phone and keeps nothing.
- **Family and friends never become leads.** Tinder's walk that reads the match list does not exist for a chat app.

## Chat apps in Settings

The left ⋮, **Settings**, has a **Chat apps** toggle under Dating apps (`chat-apps-toggle.tsx`). An app's row opens everything about it.

- **Move at score**, 80 to start with. Under it, or with no score, the AI never suggests moving.
- **Your order**: the six apps, dragged by the dots before their names. It starts as WhatsApp, Zalo, Viber, Text, Instagram, Telegram. The first one with a number to give is what the AI suggests, and a new number is looked up down the same order.
- **Set up** puts an app on the phone your dating apps run on. With no phone paired it can be set up all the same, and Phone and profile asks for a phone. A chat app can be paused and never deleted.
- **Number to give**, or **Username to give**: the only one the AI may write in a chat. Left empty, it never gives one out for that app. A draft that holds any other number is refused and asked for again, once.
- **Its own rules**: Send by itself (off), Reply after (5 to 30 minutes), Reply pace, Messages an hour (20) and quiet hours (1:00 to 7:00 AM). A chat follows the rules of the app it is in.
- **Under the number**, a line says the Date phone has to be signed in with it. Whether Zalo runs on two phones, and whether a second phone can text from the same number, is not known, so the line says neither.

### Test it

**Test it** sends one message, "Date test 2026-12-24 19:05:12", to your own chat in that app and reads it back. The row then says "Tested 24 Dec".

- **Until it has passed**, the app writes to nobody: Move to, Add a lead and a yes with a number all wait for it. Move to and Add a lead have the same button.
- **It goes to your own number or username**, the one to give unless you type another for the test.
- **After the app updates**, a check that its message box and menu are still there runs before it writes again (`../tinder/stop-screens-and-limits.md`).
- **A button that went missing** can't be clicked on a picture, as Tinder's can, because no picture of a chat app is kept. The dashboard names it, and its new label goes in `src/server/chat-apps/screen-words.ts`.

## Move to

At the foot of the open lead, on a right-click of its row, and in its App and Needs cells. It lists the chat apps you set up, in your order, and asks for a number or username when Date has none. It works before a yes and at any score, because it is your own choice. A chat that is not used now, or on an app where they can't be reached, has the button in place of the reply box; one you blocked or that was unmatched does not. A number with no country, or a username that can't be one, is named under its field when you leave it.

- **The AI drafts the first message there**, "Hey, it's Tyler from Tinder", with something you talked about. It always waits for your Send, because the number could be wrong. After it, the chat follows that app's automate switch.
- **The lead keeps its status**, Chatting or Date set. Its row and header name both apps.
- **A switch above the chat** goes between "Tinder" and "WhatsApp". The one with the newest message opens first, and Send always says where it goes: **Send on WhatsApp**.
- **A grey line** in the chat says where it moved, "Moved to WhatsApp 1:57 PM", with **Back on Tinder**. A message from them in WhatsApp after that opens the chat there again.
- **Move to a second time** picks the chat up again after Back on Tinder. The next message goes there, wherever they wrote last, until something is said there. The AI does not introduce you twice.
- **A number typed wrong** is put right by Move to again: it opens with the number it has, and says what goes with it before you click **Change the number**. The wrong person's name, picture and contact leave the lead. When nobody ever wrote from the wrong number, what was sent there goes too. The first message to the new number waits for your Send again.
- **One number, one lead.** A number or username another lead has in that app is refused with that lead's name, and a yes with such a number opens nothing by itself. That goes for one person's Tinder and Facebook Dating chats too: move one of the two.
- **A lead who was over comes back** to Chatting: ended, unmatched, or moved the old way. Not after **No spark**, until you change how the date went, and not in an app where you blocked them.
- **Not in mass select**, because each lead needs its own number and first message.
- **Leads moved the old way**, "Moved to text" before 24 Dec 2026, stay Over and the AI writes nothing to them. Move to or Back on Tinder brings one back to Chatting. Nothing is brought back by itself. The stored column `moved_to_text_at` stays, and so does every check that keeps the AI away while it is set.

## Where the AI answers

- **In the chat with their newest message.** A lead moved to WhatsApp who writes on Tinder is answered on Tinder. The AI reads every chat of the lead, each message marked with its app.
- **The one exception** is a chat just opened: its first message goes there whatever was said last.
- **The draft remembers its chat**, and shows only in that one. When that chat goes, the draft goes too, and Undo does not bring it back.
- **Something changed while the AI was writing**, such as a new message, a Send or Move to: what it wrote is dropped, and the next one is written for the chat as it is now.

## The AI suggests the move

- **Before a yes** no draft holds a number and none suggests another app. Until 24 Dec 2026 the AI offered his number with the first date suggestion.
- **After a yes, no number, and a score at the line or over**: one draft on the dating app offers your free evenings and the first app in your order with a number to give. With no number to give anywhere, it asks which app they use.
- **After a yes, below the line**: the evenings only.
- **After a yes with no score**: the Chat tab asks you, "Move them over?".
- **After a yes, and they sent a number**: the chat opens in the first app of your order, tested before that yes, and the AI drafts the first message there, evenings and place included. The score does not matter.
- **It suggests once.** Ignored or turned down, it never comes back by itself.

**Before a yes, it asks you.** They send a number or username, or ask for yours: the AI writes no draft, and Needs says "Wants to move". Click **Move to**, or **Stay on Tinder**, which lets the AI answer and keep the chat there. A push to another app in the first few messages is still a scam flag, and comes first.

## A new number

A message from a number nobody saved leaves the phone only while a lead is expected there: you, or the AI, gave them that app's number in the last 14 days, and they have not written there yet.

- **The Chat tab asks** "Is this Noor from Tinder?", with the sender's name and first message, the likeliest lead first: **Yes, it's Noor**, another lead from the list, or **Not a lead**, which asks first.
- **It never joins by itself.** Not a lead deletes the words and leaves a mark, so Date does not ask about that sender again. A question nobody answers goes after 14 days.
- **An app that shows only a name** needs the number typed before Yes.

**The contact.** On a move or a yes the phone saves "Noor (Tinder)", so the app shows a name. A second Noor is "Noor 2 (Tinder)". Date never changes a contact it did not make.

## When they are not on the app

Date tries the next app in your order that is set up and tested, with text last. The words that never went wait there for your Send. It looks up two new numbers an hour at most, so it does not look like spam. With no app left, Needs says "Can't reach them", with what was tried.

## Checks after the move

- **A box on the Chat tab** warns when their number's country is not where their card says they live, or when the app shows another name. It warns and stops nothing. **It's them** closes it for good for what it showed. Another number opens it again, and so does a name or picture Date had not read yet. Date reads their picture there once, so one they change later is not noticed. **Block on WhatsApp** beside it asks first.
- **Their photo in the app** sits beside their card's photos for you to compare. The AI never compares faces. Date only says when it is the same picture.
- **Money, crypto and links** are a scam flag in every chat app, and do stop the AI.
- **Block on WhatsApp**, in red in the lead's ⋮ and beside a scam flag, after a confirm. From the click nothing more goes to them there: what waited says "You clicked Block on WhatsApp, so it was not sent", and **AI drafts replies here** is switched off for that lead, also when the block fails. The lead is Over once the phone has blocked them. Date can't unblock.

## Add a lead

The **+** in the left panel's header, for somebody you met elsewhere: a name, an app, a number or username, and a line about them that only the AI reads. An app that was never tested can be tested right there. There is no card, no score and no dating app. The AI drafts there as for any lead, and Compare apps and the cost of a match leave them out.

## Hearing a message at once

The phone hears the app's notification and tells Date only that this lead wrote, never what. Date then opens that one chat and reads it (`../phone/phone-link.md` has what the phone may tell).

- **Without the permission**, a moved lead's chat is read every 30 minutes, and the phone's Details say why it is slower.
- **A chat app is never opened just to look around.**

## When something may go out

One rule for every automatic send, in every app: `automaticGate` in `src/lib/dating/send-gate.ts`. Your own Send is held by none of it.

- **Never in the first 5 minutes** after Date read their newest message. Each new message starts the 5 minutes again and drops the draft, so one answer covers them all. Reply after takes 5 or more; a lower number saved before counts as 5.
- **Not to a lead whose date has started**, until you say how it went. No draft is written either, and a Send later is held.
- **Not to anybody else** from a date's start until three hours after.
- **Not to a starred lead.** The draft waits for your Send and says why.
- **Not between 10:00 PM and 8:00 AM where they are.** The clock comes from where they said they live, then their card, then their number's country. A country with several clocks uses the phone's. **Their time** in the lead's Details shows it and changes it.
- **Not until 7:00 the next morning** in a chat you answered from your own phone. The Chat tab says so, with **Start now**. A Send from the dashboard does not count, and neither does a message nearly the same as one Date just sent.
- **Twice as long** inside your busy times (`../settings.md`).
- **Best leads first.** When several are due and Messages an hour runs short, a lead with a date set goes first, then the highest score, then the longest wait.
- **At most one message they did not ask for** between two of theirs: the follow-up, one before a date, one about their day, one after a good date, or one about a second. The one tied to a day wins over the follow-up. The draft that confirms a date is outside this.

## Sending

- **Ten seconds to change your mind.** After Send a line says "Sending to Noor in 8" with **Undo**, which puts the words and the photo back in the box, joined to anything typed there since. The next lead opens at once, and each Send keeps a line of its own until its ten seconds are up. The server keeps the ten seconds, so closing the browser tab loses nothing. Send drafts has one Undo for the lot.
- **Send later**, the clock beside Send: In an hour, This evening, Tomorrow morning, or a day and time. The day is filled in with the next one the time can be, and a line says what that is for them, "That is Fri 9:00 AM for Noor.", and that it is a guess when it comes from their card or number. With their clock unknown there is no line. The message waits in the chat with **Send now** and **Cancel**, which gives back its words and its photo. If they write first it is held, and Needs says "Send it anyway?". One whose chat is over by then, unmatched, blocked or on a dating app you deleted, says it was not sent.
- **Before typing, the phone looks for a newer message**, on Tinder and Facebook Dating too. If they wrote, nothing is typed. The AI's draft is dropped and written again. Your own words are kept as not sent, with **Put it back in the box**, so you read theirs first.
- **Take it back**, on a message of ours, after a confirm. The phone deletes it for both. Texts do not have it.
- **A photo**, with the picture button in the reply box, chat apps only. The phone shares it into the chat and deletes its own copy a few minutes later. Only you send photos, never the AI.
- **Up to three short messages** for one draft in a chat app, shown as separate bubbles. The first waits its 5 minutes, and the rest follow 5 to 20 seconds apart. Date looks for a message from them before each, and stops if there is one. Each counts toward Messages an hour. The dating apps stay at one.
- **React with ❤️** when their message needs no answer, with **Write a reply** beside it. The rules above hold it too, up to the moment the phone takes it. Text has no reactions, so it never gets one.

## Seen, and opening the chat here

- **"Seen 9:16 PM"** shows under our last message when the app shows it, on Tinder too. When the app shows nothing, Date says nothing.
- **Open in WhatsApp**, in the lead's ⋮, opens that chat on this computer. Viber, Instagram and Telegram have it too. Zalo's link opens a page with a code to scan, and a text goes from the Date phone's own number, so those two do not.

## Instagram and Telegram

They go by username. Instagram starts from the one on their card when there is one. Its first message can land under Requests, where they may not see it, and the lead says "Waiting for them to accept".

## Forget this person

In red at the foot of the lead's ⋮. The confirm says what goes: photos, number, every chat kept in Date, facts, jokes, the date with its calendar event, and the contact Date made.

- **It does not unmatch or block them**, and the chats on the phone stay.
- **Every card Date knows is theirs goes.** Somebody who came round again on one app has a card for each time (`ai/swiping-and-scoring.md`), and those go together, each with its match, its chats and its photos. So does a card on another app that you joined to one of them. One that only looks like them, with no answer from you, stays. So do two cards that were both read before Date kept that link (0174), and one read as new after Wrong call. Tyler, 25 Dec 2026, asked whether it should forget both: "do it".
- **The confirm shows the other cards first**, each with its photo, age, what came of them that time and when. A pass older than 30 days has no photo any more, and its row says so. Date tells that two cards are one person by the name, the age and the first photo, so it can be wrong. When one is somebody else, click Cancel.
- **They can come round again as somebody new.** With every card gone, nothing says you passed them, so the AI reads them afresh and may like them.
- **A mark stays behind**, a scrambled form of their name and picture that nobody can read, so the next read of Tinder's list does not bring them back.
- **What could not be deleted**, such as a calendar event Google refused, is said in words, to delete by hand. A contact whose delete failed or was called off is said later, in the open phone under What the phone did. One you renamed or deleted yourself is left alone, and nothing is said.

## How it is kept

- **A chat app is a row of `date_accounts`**, as Tinder is, with `app` whatsapp, zalo, viber, text, instagram or telegram. Its pause, stop screen, phone, rules and walks are that row's. `CHAT_APPS` and `DATING_APPS` are two lists, so nothing ever tries to swipe on WhatsApp.
- **A lead's chat in a chat app is a row of `date_chats`.** `date_messages.chat_id` says which chat a message is in. Empty is the dating app's own, so every message from before stays as it was. `date_matches.draft_chat_id` is the chat the draft answers.
- **Order, unread and reading are per chat.** Drafts, facts, the date, the star and the status are the lead's. The newest message of a lead is worked out from times.
- **A new sender** waiting for your answer is a row of `date_strangers`, and a forgotten person's mark a row of `date_forgotten`.
- **Migrations**: `drizzle/0171_date_chats.sql`, `drizzle/0172_date_chat_apps.sql`, and `drizzle/0173_date_its_them.sql` for what It's them answered.

## Where it lives

- **Moves**: `src/server/dating/moves.ts`. Which chat the AI answers in: `places.ts`. What one draft is told: `conversation.ts` and `draft-plan.ts`. What the AI starts by itself: `unasked.ts`.
- **When it may go**: `src/lib/dating/send-gate.ts`, fed by `src/server/dating/gate.ts`. Sending: `src/server/dating/send.ts`.
- **On the phone**: `src/server/chat-apps/walks.ts`, with each app's words and links in `screen-words.ts` beside it and `src/lib/dating/chat-address.ts`. What the phone tells: `src/server/dating/phone-side.ts`.
- **On screen**: `chat-apps-toggle.tsx`, `move-view.tsx`, `lead-questions.tsx`, `lead-chat.tsx`, `lead-actions.tsx`, `forget-view.tsx`, `draft-box.tsx` and `reply-box.tsx` in `src/components/dating/`.
- **Tests**: `src/server/dating/chat-apps.test.ts`, `src/server/dating/what-the-ai-starts.test.ts`, `src/lib/dating/send-gate.test.ts`, `src/server/chat-apps/walks.test.ts`, and `chat-apps.test.tsx`, `twenty-six-fixes.test.tsx` and `dating-workspace.test.tsx` in `src/components/dating/`.
