# Where Content's settings live

Content's own settings are in the left ⋮ of the dashboard they change. The
Settings page has none of them.

## Tyler's rule

On 1 Jan 2027: "Move the settings to its appropriate dashboard (3 dots
dropdown)". The day before, for every app: "I want as little settings in
settings as possible". He picked the ⋮ of Projects for Behaviour. A new setting
goes in the ⋮ of the dashboard it changes, never on the Settings page.

## Where each one is

Click ⋮ at the top of the left panel, then the tab. The editors' settings have a tab of
their own (Tyler, 1 Jan 2027: "move editors toggle into its own tab").

| Dashboard | Tab, then toggle | Settings |
| --- | --- | --- |
| Projects | Settings, AI | AI writer, AI video, Lip sync, Claude |
| Projects | Editors, no toggle | Captions, Subtitles, Words to avoid, Scripts, Ads, Pexels, Clip preview, Walk editing, Google Maps |
| Projects | Settings, Research | YouTube, Hook types, Storage, Save from phone |
| Projects | Settings, Accounts | Behaviour, Subreddits you never see, Tidying up old posts |
| Anti Detect | Settings, no toggle | Browsers, Proxies, Numbers, Phones, beside Rack program |

- **The AI keys** (Gemini, OpenAI, Anthropic, ElevenLabs) stay at Settings → AI.
  They are the shell's, the same in every app.
- **A project's page** has the same left panel, so it has the same settings.
- **A guest** has no left panel, so sees none, as before.
- **The Reddit account page is gone.** It set where the oldest account runs and
  its voice, which every account's right panel does. "How Reddit sees it" is a
  tab of On Reddit on each Reddit account's right panel
  ([reddit/account-health.md](reddit/account-health.md)).

## How they work

- **A simple setting changes on its own row.** AI writer, Lip sync, Pexels and
  Tidying up old posts drop a small box from the row. The row says what is set,
  such as "Gemini Flash" or "Not set".
- **A setting with many parts opens in the same box** under a back arrow. Long
  ones fold into groups, such as Reader, Waking hours and Pace in Behaviour.
- **A view's buttons are in its grey footer,** never at the foot of what
  scrolls, as Claude's Make a key is (Tyler, 1 Jan 2027: "make sure bottom
  buttons in the 3 dot dropdown are in the footer"). A setting with such
  buttons draws the view itself: `SettingViewRow` hands it the view's name, tip
  and way back when its child is a function, and it passes them to
  `DropdownView` with its `footer`.
- **What a setting does is behind the "i"**, on its name or its view's title.
- **Everything saves by itself**, including what was typed just before the box
  shut. Two boxes wait for a click instead, Add a type in Hook types and Block a
  subreddit, and they keep what was typed.

## Links that open one

- **From the same dashboard,** the ⋮ opens at the setting and the page stays as it
  is. A shut left panel opens first, and a folded toggle opens.
- **From anywhere else** the link goes to `/admin/projects?settings=behaviour` or
  `/admin/anti-detect?settings=proxies`. The address forgets it once it opens, so
  a reload doesn't open the box again.
- **The old addresses work.** `/admin/settings/youtube` and the other 19 open the
  same setting in the ⋮, because notices already sent hold them.
  `/admin/settings/reddit-account` opens Subreddits you never see.
- **Messages name the new place:** "in the ⋮ of Anti Detect, under Numbers". An
  error kept from before still says "Settings → Behaviour", and that name is a
  link to the new place too.
- **Google's sign-in for the YouTube channel** comes back to YouTube in the ⋮ of
  Projects, and says there why it failed. The address registered with Google did
  not change.

## Code

- `src/lib/content-app/app-settings.ts`: the one list of settings, which ⋮, tab and
  toggle each is in, its address, its words, and where the old addresses go.
- `src/app/options.ts`, `settings.moved`: the shell sends the old addresses on.
- `src/components/content-app/app-settings/`: `projects-settings.tsx` and
  `anti-detect-settings.tsx` are the rows, `setting-rows.tsx` what a row is,
  `open-setting.tsx` the links and the address, `api-key.tsx` and `key-rows.tsx`
  a company's key.
- Each setting's own fields stay with the feature, such as
  `src/components/social/behaviour-settings.tsx`.
