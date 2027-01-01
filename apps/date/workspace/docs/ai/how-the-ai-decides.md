# How the AI decides

Date's AI is Claude Opus 5.5, with Claude Sonnet 5.5 taking the first look at each card, both named once in `src/server/dating/model.ts` and called through the shell's usage meter. Every call is checked against the monthly spend cap first (`spend.md`). Sample cards and chats are never sent to it.

## Reading a card

- **A score out of 100** for fit with what the member wrote they want, three lines in plain words, and red flags. Sonnet scores first and Opus again when Sonnet is within 10 of the like line; the AI is also shown the member's last 10 overruled cards (`swiping-and-scoring.md`).
- **Someone on the People I know list, or outside the member's ages,** is passed without an AI call (`swiping-and-scoring.md`).
- **Someone already swiped on the same app** is swiped the same way again, also without one (`swiping-and-scoring.md`).
- **It sees the photos**, shrunk to 768 pixels on their long side, and every line read off the card. On Facebook Dating it also sees the Instagram pictures the card shows, after the photos, and is told which are which, plus the mutual friends and shared groups (part 12 of `../../tasks/facebook/01-facebook-dating.md`). More pictures per card cost more per card, which the AI spend shows.
- **Flags the card shows by itself**: no bio, one photo, outside the ages, and on Facebook Dating 3 or more mutual friends and someone the member passed on another app. **Flags only the AI can see**: photos that look generated, photos heavily filtered, further than the member wants (only when the member names a distance), and each dealbreaker it hits.
- **It never invents a fact** that is not on the card.
- **A card the AI will not read** scores 0 with "The AI would not read this card", and is passed.

## The swipe rule

No AI call. A score at or above the member's number is a like, below it a pass, and a card that hits a dealbreaker, is on the People I know list, was passed here before or is outside the member's ages is always a pass. Somebody liked here before is liked again. A like scoring 95 or more is a Super Like, at most one a day, on Tinder only.

Facebook Dating adds three rules, Tyler's of 22 Oct 2026:

- **3 or more mutual friends means pass** ("Pass at 3 or more"), the same as People I know. 1 or 2 show on the card and the opener may use them as common ground.
- **Someone met on another of the member's apps** is found by name and the look of their first photo (part 15). Date asks the member whether they are the same person and never joins them by itself (`../profiles.md`). Passed there means pass here. Matched or chatted there means the member decides: the loop waits on that card, and the lead list says **Your call**. Liked there, with no match, is the AI's call as usual.
- **A like 10 or more over the line carries a comment** ("High scores only", part 10). Before the like goes, the AI writes one short comment, under 150 characters, on one photo or answer, from the opener prompt and under the same never-rules, and says which answer it is about. The phone taps the heart beside that answer and types the comment. A refusal or an answer that is not a comment leaves the like plain, and the AI is not asked again for that card. Other likes go without one.

## Drafting a reply

Tyler's rules, 17 Oct 2026, in his words where he gave them:

- "AI can craft messages and I will send it, but that should be an option if I want it automated later."
- **It never makes up facts about Tyler.** It uses only About me. A reply that needs a fact becomes a question on the dashboard; the answer is added to About me and it drafts again.
- **It never agrees a firm time or place without him.** After a yes it may offer his free evenings and usual place, and on the day it may confirm the date he set. Both wait for his Send (`../chats/dates-and-calendar.md`).
- **It never says it is an AI and never denies it.** Asked outright, it flags the chat and stops drafting there until he lets it again.
- **Nothing sexual.** A chat that turned sexual is flagged the same way.
- **The aim is a date.** Once both sides have sent 4 messages and it is going well, it suggests a drink or a coffee; at 6 each, it does it now. It offers his number only after a yes (Tyler, 24 Dec 2026: "Only after they say yes"; `../chats/chat-apps.md`). Until then the number went out with the first suggestion. Since 24 Dec 2026 both numbers are rows in each app's settings, **Suggest a date at** and **Ask now at**.
- **His voice**: his example messages set the base, the style dial nudges it. Under 200 characters, asked again once if longer. No emoji unless his examples use them. Never a word on his list of words the AI never uses.
- **In their language, near their length, with fewer questions**, and with a line saying why it wrote this (`../chats/chats-and-replies.md`, How the AI writes).
- **Regenerate** writes it again, told not to repeat the draft it replaces. Show 3, Shorter, Funnier, Warmer and Tidy are in `../chats/chats-and-replies.md`.
- **A first message and one follow-up.** A new match whose card Date read gets a first message; a chat whose newest message is ours, unanswered for 3 days, gets one follow-up and never a second. Tyler's choices, 18 Oct 2026.
- **A scam is flagged, and a chat that is over is left alone.** Money, gift cards, crypto, a quick push to another app or a link flags the chat with no draft. Their saying no, that they are seeing someone, or goodbye marks the chat over with no draft; unmatching stays his.
- **It knows what they told you**, on either app for a joined person, and the member's note about that chat, and learns his voice from his own last 10 sends and the last 5 drafts he changed, as well as his examples (`../chats/chats-and-replies.md`).
- **On Facebook Dating it knows what was said with the likes.** A first message to someone who liked the member with a comment answers that comment (part 16). A first message after a like that carried the member's comment does not say it again. The prompts name the app, "Tinder" or "Facebook Dating".

## Automate

Off by default: **Send by itself** in each app's settings. On, a draft goes out by itself 10 to 90 minutes after their message, or 5 to 30 in a chat app, marked "AI" in the chat. It never goes in the first 5 minutes after Date read their newest message, at night where they are, to a starred lead, or after a date until he says how it went. The whole list is in `../chats/chat-apps.md`, When something may go out. The wait was always drawn at random until 24 Dec 2026, when **Reply pace** gained a second choice, about as long as they take (`../chats/chats-and-replies.md`). Switching it off stops new sends and clears the send times of waiting drafts; a send already on the phone's list still goes.

## The Start/Stop loop

`src/server/dating/worker.ts`, one job on the shell's 15-second pass. Each app has its own loop; two apps on one phone take turns in their own hours (`../profiles.md`). While an app runs:

1. Every ten minutes it reads the chat list, then each changed conversation.
2. With no card waiting it reads the card in front. On Facebook Dating it reads Likes you first, one person at a time, while anyone is on it, and looks again 15 minutes after it was last empty (part 9, "Like back over the line"). A Likes you person is liked back by the same rule as any card, and a like back is a match.
3. It waits for the AI's score, then likes or passes. A Facebook like 10 or more over the line waits for its comment first.

**Start swiping needs Looking for** (Tyler, 24 Dec 2026: "Looking for blocks"). With it empty a dropdown says so, and its button opens Looking for in the left ⋮, and the schedule starts nothing, which the Swiping card says. With About me empty it says the AI will ask for each fact it needs, with **Fill it in** and **Start anyway**.

It ends at Stop, a hit daily or hourly limit, the likes a day the member set, a stop screen, the spend cap, the phone away for two minutes, a walk that failed, or the app having nobody new. When Facebook Dating has nobody more to suggest, the loop ends until after midnight on the phone's clock instead (part 5), with no stop screen, and the swiping schedule starts it again the next day. Quiet hours pause it. With a swiping schedule, the schedule starts it and stops it, and out of likes ends by itself (`swiping-and-scoring.md`). While an app is not swiping its chats are still read (`../chats/chats-and-replies.md`). A new version of the app on the phone is checked before that app swipes again (`../tinder/stop-screens-and-limits.md`).

Facebook's weekly surprise match is already a match: it is never swiped, and gets a first message like any new match (part 21).

Once a day the pass also deletes the photos of passes older than 30 days, and when a setting or Resume asks for it, it puts the walk that sets Tinder's own distance and ages on the phone's list.

Every pass, whether or not the loop runs, the AI also works through the member's matches in this order: new cards scored; chats with new messages from them read for notes (what they told you, and a yes to a date); on the morning of a date, its brief again and the draft that confirms it; answers where their message is newest; first messages for new matches; the one message to a chat quiet since ours, a follow-up or one tied to a day; and the brief for each newly agreed date. The chat apps have their turn in the same pass, for the leads who moved there, whether or not a dating app is paused or stopped. Pause everything stops them too. A chat that is over, moved to text the old way, taken over by the member, flagged or a sample gets none of it.

Slow work is started and not waited for, and each card or chat is claimed first, so two passes never pay for the same thing twice. The worker is proved with `src/server/dating/worker.test.ts`, never on the dev server's worker, which keeps old code running after edits.
