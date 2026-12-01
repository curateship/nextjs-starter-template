# The link with Viral

**In Content** there is no Settings → Viral and no key to make: the link to Research sets itself up, and every call stays inside the app (`content-app.md`, "The links between Video, Promo and Viral"). The rest of this page holds as written.

Promo works for the Viral app in two ways. It keeps the posts Viral writes as
drafts, and it tells Viral when a post made from a Viral idea goes up, and how
many views it has. It read X, LinkedIn and Reddit for Viral too, until
Research read Instagram alone on 30 Nov 2026 (`ig-research.md`): those reads,
their job kinds and `promo_viral_reads` went
(`drizzle/0270_content_research_other_socials_removed.sql`). Viral's side is `apps/viral/workspace/docs/promo-connection.md`. The
code is in `src/server/viral-link/`, and the tables come from
`drizzle/0228_promo_viral_link.sql`.

## The key

- **Making it.** Settings → Viral makes one key per Promo admin. It starts
  with `pvr_`. Making a new one ends the old one at once, so it asks first.
- **Pasting it.** The key goes into Viral's Settings → Promo connection with
  this Promo's address. Pressing Test there tells Promo where Viral is.
- **Calling back.** Promo only ever calls the Viral address that pressed Test,
  with the same key as `Authorization: Bearer <key>`. On the live server that
  address must be on the public internet: Test refuses one inside the
  server's own network, and every call checks again. The rule is the
  Archive's ([The Archive](archive.md#how-a-send-from-video-arrives)).
- **Limits.** 600 posts an hour, and 6,000 "how is it going"
  questions, per key.

## Posts from Viral

Nothing Viral sends is posted. A person still presses Post in Promo.

- **X.** A post or a thread becomes a draft on the project's X Posts tab, with
  no account picked yet.
- **LinkedIn.** A post becomes a draft on the project's LinkedIn Posts tab.
- **Reddit.** Reddit posts have no drafts, so Promo keeps the title and body,
  and the project page's `?network=reddit&newPost=<id>` opens New post with
  them filled in. The subreddit and the account are picked there.
- **Where it came from.** Each X and LinkedIn draft's source is
  `viral:<idea id>`. New post opened from a Viral post sends that post's id
  back with Post, and the server gives the Reddit post the same source
  (`promo_posts.source`, `drizzle/0232_promo_reddit_post_source.sql`). It is
  worked out from the person's own Viral post for that project, never taken
  from the browser. Try again on a failed one keeps it.
- **The same send twice.** It answers the draft the first one made.
- **Refusals.** Promo's own rules still apply, such as LinkedIn's 3,000
  characters, and the refusal goes back to Viral in Promo's words.

## Telling Viral about posts

Every ten minutes the `promo-viral` tick looks for posts that came from a
Viral idea (`src/server/viral-link/reports.ts`).

- **What counts.** A posted X, LinkedIn or Reddit post whose source is
  `viral:<idea id>`. Also any posted X, LinkedIn, TikTok or Instagram post
  made from an Archive item that Video sent with a Viral idea's id. Video
  sends that id when its draft came from Viral's Send to Video, and the item
  keeps it as `viral_idea_id`.
- **The first report.** Says the post is up, with its link and numbers, and
  Viral turns the idea Posted.
- **Later reports.** Fresh views, sent when they moved, at most once a day.
  They are the numbers Promo's own checks read on its posts.
- **Viral down.** The reports wait for the next pass.
- **Reddit.** A Reddit post is reported once, with its link and when it went
  up, and its upvotes, comments and views sent empty. Promo never reads a
  Reddit post's numbers after it lands, so there is nothing to send later.

## Not proven

Tested with Viral and the browser stubbed. No read or post has gone between
the two running apps yet.
