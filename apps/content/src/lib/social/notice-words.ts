/**
 * The kinds of Promo's own bell notices, and the words each one's heading
 * starts with. The server writes them (`src/server/social/notices.ts`) and
 * the bell reads them back to pick the icon (`notices.ts` beside this), so
 * they live apart from any icon and the server never loads one.
 */

export type PromoNoticeKind =
  | "reply"
  | "removed"
  | "suspended"
  | "failed"
  | "proxy_renewal"
  | "phone_offline"
  | "phone_hot"
  | "phone_signal"
  | "phone_storage"
  | "rack_silent"
  | "ban_screen"
  | "action_broken"
  | "app_update"
  | "phone_address"
  | "rack_wda"
  | "shadowbanned"
  | "new_message"
  | "new_comment"
  | "medium_reply"
  | "medium_gone"
  | "medium_pulled"
  | "x_watched"
  | "x_reply"
  | "x_gone"
  | "x_searcher"
  | "x_hidden"
  | "linkedin_watched"
  | "linkedin_reply"
  | "linkedin_gone"
  | "linkedin_searcher"
  | "linkedin_hidden"
  | "linkedin_code"
  | "ig_reader"
  | "ig_outlier"
  | "tiktok_outlier"
  | "yt_outlier"
  | "app_brake"
  | "appeal_waiting"
  | "ban_unknown"
  | "looks_back"
  | "archive_arrived"
  | "named_you"
  | "post_comment"
  | "email_ban"
  | "mailbox_disabled"
  | "proxy_quality"
  | "proxy_address"
  | "proxy_block"
  | "ipqs_lookups"
  | "site_leak"
  | "texted_code"
  | "number_balance"
  | "emailed_code"
  | "ban_email"
  | "mailbox_warning"

/** Each heading starts with words no other kind's does, because the bell tells them apart by these. */
export const NOTICE_HEADINGS: Record<PromoNoticeKind, string> = {
  reply: "New reply to your comment",
  removed: "Your comment was removed",
  suspended: "Reddit suspended",
  failed: "Did not go out:",
  proxy_renewal: "Renews soon:",
  phone_offline: "Phone offline:",
  phone_hot: "Phone running hot:",
  phone_signal: "Phone has no signal:",
  phone_storage: "Phone storage nearly full:",
  rack_silent: "Rack not checking in:",
  ban_screen: "Ban screen:",
  action_broken: "Self-test failed:",
  app_update: "App update out:",
  phone_address: "Wrong address showing:",
  rack_wda: "WebDriverAgent on the rack",
  shadowbanned: "Shadowbanned:",
  new_message: "New message for",
  new_comment: "New comment on a post by",
  medium_reply: "New response to you on Medium",
  medium_gone: "Gone from Medium:",
  medium_pulled: "Pulled from a publication:",
  x_watched: "New post from a watched account:",
  x_reply: "New reply to you on X",
  x_gone: "Gone from X:",
  x_searcher: "X search account stopped:",
  x_hidden: "X may be hiding",
  linkedin_watched: "New LinkedIn post from someone you watch:",
  linkedin_reply: "New reply to you on LinkedIn",
  linkedin_gone: "Gone from LinkedIn:",
  linkedin_searcher: "LinkedIn search account stopped:",
  linkedin_hidden: "LinkedIn may be hiding",
  linkedin_code: "LinkedIn wants its emailed code:",
  // IG Research's reading accounts (workspace/docs/ig-research.md).
  ig_reader: "Instagram reading account stopped:",
  // IG Account Tracker's Bell on a new outlier (workspace/docs/ig-account-tracker.md).
  ig_outlier: "New outlier from @",
  // TikTok Account Tracker's, the same bell (workspace/docs/tiktok-account-tracker.md).
  tiktok_outlier: "New TikTok outlier from @",
  // Bells rung before 26 Dec 2026; YT Channel Tracker rings none for an outlier now (workspace/docs/tools.md).
  yt_outlier: "New YouTube outlier from ",
  // The Bans task (workspace/tasks/Bans/01-ban-features.md).
  // Tyler's words, "Two Instagram bans in a day. Every Instagram account is
  // paused.", start with the only heading that begins "Two ".
  app_brake: "Two ",
  appeal_waiting: "No answer to ",
  ban_unknown: "Content doesn't know this screen.",
  // Bells rung before 16 Dec 2026; an export no longer rings one as it lands on its card.
  archive_arrived: "Ready to post:",
  looks_back: "Looks back:",
  // Part 5 of workspace/tasks/New features/new-features-18-nov.md.
  named_you: "Someone named you:",
  post_comment: "New comment on your Reddit post:",
  // The Emails task (workspace/tasks/Emails/01-emails-dashboard.md).
  email_ban: "Shared email banned:",
  mailbox_disabled: "Mailbox disabled:",
  proxy_quality: "Proxy quality dropped:",
  proxy_address: "Fixed proxy changed address:",
  proxy_block: "Same address block:",
  ipqs_lookups: "Blacklist lookups nearly used:",
  site_leak: "Leak found:",
  // The Numbers task (workspace/tasks/Numbers/01-texted-code-numbers.md): a code came, and a balance ran low.
  texted_code: "Code for",
  number_balance: "Low balance:",
  // Mailboxes read in their own profiles (workspace/docs/mailbox-inbox.md).
  emailed_code: "Emailed code for",
  ban_email: "Is it a ban?",
  mailbox_warning: "Mailbox warning:",
}
