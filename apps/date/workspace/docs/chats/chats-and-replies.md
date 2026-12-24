# Chats and replies

What the AI does in a conversation beyond answering the newest message, and what the member can do to a chat from the dashboard. Built 18 Oct 2026 from `../../tasks/features/01-chats-and-replies.md`, and from 24 Dec 2026 Parts 6 to 15 of `../../tasks/features/10-thirty-four-new-features.md`. The top of each lists Tyler's choices. Agreed dates are in `dates-and-calendar.md`.

## What the AI writes

- **An answer** when their message is the newest, as before (`../ai/how-the-ai-decides.md`).
- **A first message** for a new match nobody has written to, once Date has read their card. It picks something specific off the card: a prompt answer, a photo, a song. It never writes a plain hey. Each opener is tagged by kind (a question about their profile, a comment on a photo, a joke, a simple hello, something else) so the Openers widget can count them.
- **One follow-up** on a chat where the member's last message has had no answer for 3 days. Never a second one in the same chat, even after a week.
- **A message that confirms a date**, on its morning (`dates-and-calendar.md`).
- **Nothing** in a chat that is over, moved to text, taken over by the member, unmatched, or flagged, or after a date with no spark.

The automate switch decides how each one goes out, the same for all three. Off, it waits for Send. On, it goes 10 to 90 minutes later: after their message for an answer, after the match for a first message, and after the draft for a follow-up. A draft that names a day in a chat with a date on always waits for Send.

## How long an answer waits

**Reply pace**, under Replies in each app's Rules, picks the wait between the two numbers of Reply after (Tyler, 24 Dec 2026: "Inside 10 to 90 minutes").

- **A random wait**, as it starts.
- **About as long as they take**: their typical answer time in that chat, never under the soonest and never over the latest. Somebody who answers in 30 minutes gets about 30, in 2 minutes gets 10, and after a day gets 90. A chat with fewer than four of their answers to time gets the random wait, and so does a first message or a follow-up.

## When chats are read

- **While an app swipes**, every ten minutes.
- **While it doesn't**, every 30 minutes ("Every 30 minutes"), and each changed conversation after it, so an answer at lunch gets its draft at lunch. Only with the phone here, paired and in control, the app not paused or stopped, and outside quiet hours. On a phone two apps share, an app waits while the other one swipes and is read when that ends.
- **A match Date has no card for** has its profile read from the chat, by itself ("By itself"). The phone opens the chat, opens their profile from it and reads it as a card is read, one match at a time. The AI scores that card whatever its age, shows it on the Profile and AI analysis tabs, and can then write a first message. Nobody swiped it through Date, so What's working and the swipe counts leave it out. One that can't be read is tried three times, a day apart. When it turns out to be somebody Date liked already, the chat is tied to that card.

## What the AI notices

- **A chat that is over.** When their newest messages say no, that they are seeing someone, that they are not interested, or goodbye, the AI writes no draft. The chat shows "The AI read this chat as over" with their line, and it leaves the dashboard's lead list as Over until Filter's Show over brings it back. **Not over** lets the AI draft there again. Unmatching stays by hand, as Tyler chose.
- **A scam.** A request for money, gift cards, crypto or bank details, a push to WhatsApp, Telegram or another app in the first few messages, or a link, flags the chat with no draft, the same way the bot and sexual flags work. "Let the AI draft here again" clears it. On Facebook Dating the flag also offers **Report and unmatch**, which after a confirm has the phone report them to Facebook as a scam and then unmatch (part 20 of `../../tasks/facebook/01-facebook-dating.md`, Tyler's "Report and unmatch"). Only the member's press does it; the AI never reports anyone.
- **A call request.** When their newest messages ask for a video or voice call, such as "want to FaceTime tonight?", the chat is flagged "They asked for a video or voice call" and the AI writes nothing (part 19, Tyler's "Flag, no draft"). The same small call that reads the chat for notes decides it, and a joke that only mentions calling is not an ask. The flag clears by itself once the member sends a message of their own.
- **A photo, voice note, sticker, video or GIF** shows in the chat as what it was, such as "Sent a photo", in italics (part 17). The AI is told it came. Date can't see or hear what was in it.
- **They unmatched you.** On Facebook Dating, a chat that says they are no longer available is marked "They unmatched" at once (part 18). Otherwise: when a read of the chat list reaches the bottom and a chat with messages is not in it, that counts as one miss. Two complete reads in a row that miss it mark the match "They unmatched". The chat and its history stay, and the AI stops. A read that did not reach the bottom counts nothing. A new match with no messages is never counted, because it sits in the row across the top, which the walk does not read to its end. The task first said to open the chat by name before marking it. That would search the same list a third time, so two complete misses are the rule. A chat marked this way that shows up in a later read was read wrong: it is put back as it was, never made into a second match.

## What they told you

After new messages from them, one small AI call reads the chat for facts they said about themselves, such as a job, a pet's name or weekend plans, and keeps them on the match. The same call notices a yes to a date (`dates-and-calendar.md`). It runs once per new message from them: a call that fails is not tried again until they write again, so a broken key or a bad answer never costs on a loop.

- **The card shows them** on the right, under What they told you. Each one can be changed or deleted, and **Add a fact** adds the member's own. A long one wraps onto a second line, and Escape shuts a tag's box with the tag as it was.
- **A fact the member wrote or changed is theirs.** The AI never overwrites it.
- **A deleted fact stays deleted.** It is kept hidden, so the AI knows not to read it back off the chat. "Deleted" with **Undo** stands in its place until you open another lead.
- **Drafts get the list**, so a reply can use what they said. A chat keeps 40 facts at most.

## The reply box

Drawn as Tyler's mock of 20 Oct 2026 has it (`../dating-dashboard.md`, the Chat tab).

- **Draft** writes three different drafts at once. The first is the draft; Next steps through the other two, and Use this puts one in the box. When the box held the member's own words, **Undo** brings them back. Automate only ever sends the first.
- **Shorter, Funnier and Warmer**, under the draft, write the one showing again that way, and the new one takes the place of all three. They left with the mock of 20 Oct 2026 and came back on 24 Dec 2026. They are buttons and not a menu, by his rule of 8 Dec 2026 that a few items never hide in a ⋮. On a sample they do nothing.
- **Dismiss** drops the draft and its choices, and no new one is written for the same message.
- **Undo** after Dismiss, Draft, Shorter, Funnier or Warmer brings back what went, all three choices included. It then waits for your Send, with automate on too, because a draft you took away should not go out by itself: "You brought this draft back. It waits for your Send." Undo is there until they write again, you open another lead or a draft goes out. The server keeps the last draft that went (`draft_before`, `drizzle/0170_date_draft_undo.sql`).
- **Under a draft that automate will send by itself**, "Rules" in "switch automate off in Rules" opens the left ⋮ at Rules.
- **Send from phone** is also Cmd+Enter in the box, or Ctrl+Enter on Windows. Enter alone still starts a new line. After it, the next lead under Waiting on you opens with the cursor in its box, so three drafts go one after the other: click Use this, then Cmd+Enter, on each. After the last one it goes back to the first still waiting, and with none left the lead stays open.
- **On a sample** the box says "This is a sample. Nothing reaches a phone." Draft and Tidy do nothing, in place of a red error on each click. Send sends nothing and opens the next waiting lead.
- **Tidy** puts the member's own rough words in their voice, keeping every fact and what they meant. The tidied words go back in the box to read before Send, and **Undo tidy** puts the member's own words back. Nothing is saved or sent by Tidy.
- **Words typed and not sent** stay with their chat, in this browser tab, until they are sent or cleared (`src/lib/dating/unsent-words.ts`).
- **A message that did not go** has **Put it back in the box** under it. What the box held comes back with Undo. A message marked unsure has no such button, because it may have gone.
- **An empty box**: Send and Tidy put the cursor in it and ask nothing.
- **Why there is no draft** shows above the box: the AI's question with an answer box, or the flag with **Let the AI draft here again**, and **Report and unmatch** on a Facebook scam. The AI analysis tab shows the same.
- **"17 of your last 20 drafts sent unchanged"** left the screen with the mock of 20 Oct 2026, which shows "3 drafts ready" in its place; the dashboard still works the number out (`draftsSentUnchanged`). It counts the member's last 20 sends that began as the AI's draft, or one of its three choices, and how many went out word for word. It only shows the number; Tyler chose never to have it say "ready".

## The member's voice from what they send

In the Dating settings, "Also learn from my last 10 sent messages", on to start with. The member's last 10 messages that were their own words, from other chats on every app, join the pasted examples in the drafting prompt. Their own words means typed with no draft, or a draft they changed. Left out: the AI's messages, drafts sent unchanged, one-word messages and anything with a phone number.

The same switch decides two more things, since 24 Dec 2026:

- **Learned from**, the row under it, opens those ten messages, each with who it went to and a ×. A dropped message stays dropped and the next one takes its place.
- **What the member changes** teaches the AI too. Each time it writes, it is shown the last five drafts he changed before sending, from every app, each as "Draft" and "Sent".

**Words the AI never uses**, one a line and 20 at most, is told to the AI for every draft, Tidy and like comment. "haha" on the list does not catch "hahaha". A draft that still holds one is asked for again, once. A second one with it shows an error instead of a draft, and a like comment is left out.

## Under the reply box

- **AI drafts here**, on by default. Off, the AI writes nothing in that chat and a waiting draft is cleared with its send time, so automate cannot send it. The chat stays on Tinder.
- **A note to the AI** about this chat only, such as "slow down" or "she's moving in March". It saves by itself as it is typed. The AI follows it in that chat, and never over the four never-rules or the scam and over rules.
- **Moved to text**, in the open lead's "…" menu, or for several ticked chats through mass select, which first lists who moves, with a button such as **Move 4 to text**. Chats moved already or unmatched are left out. The AI stops, the lead becomes Over and leaves the list until Show over, and the chat and its facts stay. Undo puts it back.

## Warming up or cooling off

Worked out without the AI from their messages: how long they are, and how soon they came after ours. Their first three are set against their last three. Fewer than 6 messages from them is "Too early to tell". The rule is in `src/lib/dating/chat-trend.ts`.

- **Warming up**: messages at least a quarter longer, or answers at least half again as fast, without the other getting much worse.
- **Cooling off**: the same the other way.
- **The times are when Date saw each message**, not when Tinder says it was sent, because a chat read off the phone carries no times. The speed half only counts with at least four answers to compare.
- **It shows** as a line in What the AI thinks, and as an arrow beside the status in the dashboard's lead list for warming or cooling.

## Ask Date

Off the screen since Tyler's mock of 20 Oct 2026, which has no place for it; the AI part (`askAboutMatches`) is kept, waiting on Tyler's call. A question such as "who said they like hiking?" goes to the AI with each live match's name and facts, never whole chats. The answer lists the matches with one line each; one click opens that lead. Sample chats and deleted facts are never searched.

## Unmatch dead chats

Through mass select: tick chats in the lead list, then **Unmatch dead chats** in the "N selected" menu ("Clear dead" until 23 Dec 2026). A dead match has had no message from either side for 30 days, or matched 30 days ago with no message at all. Matches that are over, dated, moved to text, unmatched or samples are left out. A confirm, "Unmatch the dead chats among these 4?", lists the ticked names. Ticked samples are dropped before the server is asked. Both chats of a joined person are looked at. Then one unmatch per dead match goes on its app's phone's list, in one request, and the phone runs them one at a time. A ticked chat that is not dead, or came back to life since, is skipped and counted.

## Send the ticked drafts

**Send drafts**, in the "N selected" menu, sends the waiting draft of each ticked chat. A confirm lists each name with its draft's words and says who is left out: samples, chats that are over, flagged chats, and chats with no draft waiting. Each draft goes once, exactly as the confirm showed it. One that changed meanwhile is skipped.

The messages an hour limit holds. When something the confirm listed did not go, Date says so: "6 sent to the phone, 2 left: 20 messages an hour." The two keep their drafts.

## Which openers work

The Openers widget on the dashboard's Overview counts the AI's first messages by kind, and how many got an answer within 3 days, such as "A joke: 6 of 10 replied". It needs a few dozen openers before the numbers mean much, and says how many it is based on. Sample chats are left out.

Once one kind clearly leads, the AI is told to prefer it when the card gives it something to go on, and the widget says which: "The AI now leans to: A joke." Clearly means two kinds each have 20 openers or more, and the leader got 15 more answers out of 100 than the next (`src/lib/dating/opener-lean.ts`).

## Where it lives

- The AI: `src/server/dating/ai.ts` (`draftReply` with its modes, `tidyReply`, `readChatNotes`, `askAboutMatches`), prompts in `src/server/dating/prompts/`.
- The pass: `src/server/dating/worker.ts`, notes first, then answers, openers and follow-ups.
- The member's actions: `src/server/dating/chats.ts`, server functions in `src/lib/api/dating/chats.ts`.
- What the voice learns from: `src/server/dating/voice.ts`. Sending, one or the ticked ones: `src/server/dating/send.ts`.
- They unmatched: `saveChatList` in `src/server/tinder/store.ts`.
- Columns: `drizzle/0100_date_chats.sql`.
- Tests: `src/server/dating/chats.test.ts`, `src/server/dating/dates-and-drafts.test.ts`, and the unmatch walk in `src/server/tinder/walks.test.ts`.
