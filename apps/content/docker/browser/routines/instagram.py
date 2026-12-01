"""What the browser does on Instagram, for IG Research's reading accounts.

The only file in the app that knows how Instagram's web data is put
together, the way `x.py` is for X. A reading account is a browser profile
signed in to a throwaway Instagram account that only ever reads (Tyler,
30 Nov 2026: "Spare account in a browser"); nothing here posts, likes,
follows or types. The shape of every answer is in
`src/server/content-app/ig-research/calls.ts`, and the rules are in
`workspace/docs/ig-research.md`.

Every routine takes the live Playwright page and returns plain data the
TypeScript side stores:

- `state` and `quick_state`: who the profile is signed in as, and whether
  Instagram put a login, a challenge, a suspended or a "try again later"
  screen in the way. `quick_state` never moves the page.
- `search`: one keyword's posts. A plain word is Instagram's keyword search,
  a hashtag its top posts, a creator their newest posts. Single photos are
  dropped; reels and carousels come back as finds.
- `comments`: one post's most-liked comments.
- `account`: IG Account Tracker's read of one account: its profile when
  asked, then its posts a page at a time, photos included
  (`workspace/docs/ig-account-tracker.md`).

Each read asks Instagram's own web data addresses from inside the signed-in
page, the ones instagram.com itself calls, and counts the posts it put in
front of the account (`viewed`), because Instagram limits how much one
account may look at in a day. `limited` is true when Instagram answered
"Please wait a few minutes" or with HTTP 429.

What has been proved: nothing yet against the live site. Every routine here
was written on 30 Nov 2026 from the shape Instagram's web data is known to
have, with no account to sign in with. The readers that turn that data into
finds are proved by `test_instagram.py`, against answers written by hand in
that shape, not captured from Instagram. The first run with a real
throwaway account is the test of the addresses themselves.
"""

import json
import re
import urllib.parse

NAV_TIMEOUT_MS = 45_000
HOME = "https://www.instagram.com/"
INSTAGRAM_HOSTS = {"instagram.com", "www.instagram.com"}

# The app id instagram.com's own pages send with every data call. Without it
# the web data addresses answer as if to a stranger.
WEB_APP_ID = "936619743392459"

# A caption is cut here; the server keeps no more.
CAPTION_CHARS = 2_200
COMMENT_CHARS = 1_000
# The most a read takes in, whatever is asked: the server's numbers are lower.
POSTS_MAX = 60
COMMENTS_MAX = 50

# Instagram's shortcodes are a post's number written in this alphabet.
SHORTCODE_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"

BLOCK_PATHS = ("/challenge", "/accounts/suspended", "/accounts/disabled", "/accounts/login")
LIMIT_WORDS = ("please wait a few minutes", "try again later")


def _short(error):
    return str(error).splitlines()[0][:300] if str(error) else type(error).__name__


def shortcode_to_pk(code):
    """A post's number from its shortcode, so its comments can be asked for."""
    if not code or len(code) > 20:
        raise ValueError("That is not an Instagram post's code.")
    number = 0
    for letter in code:
        place = SHORTCODE_ALPHABET.find(letter)
        if place < 0:
            raise ValueError("That is not an Instagram post's code.")
        number = number * 64 + place
    return str(number)


def _number(value):
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return int(value)
    return None


def _first_picture(media):
    candidates = (media.get("image_versions2") or {}).get("candidates") or []
    for candidate in candidates:
        url = candidate.get("url") if isinstance(candidate, dict) else None
        if isinstance(url, str) and url.startswith("https://"):
            return url
    return None


def _sound(media):
    """The audio a reel uses: its id, name, who made it, and whether it is the creator's own."""
    clips = media.get("clips_metadata") or {}
    music = (clips.get("music_info") or {}).get("music_asset_info") or {}
    if music:
        sound_id = music.get("audio_cluster_id") or music.get("audio_asset_id") or music.get("id")
        return {
            "soundId": str(sound_id)[:64] if sound_id else None,
            "soundName": (music.get("title") or "")[:300] or None,
            "soundArtist": (music.get("display_artist") or "")[:300] or None,
            "soundOriginal": False,
        }
    original = clips.get("original_sound_info") or {}
    if original:
        sound_id = original.get("audio_asset_id") or original.get("original_media_id")
        artist = (original.get("ig_artist") or {}).get("username") or ""
        return {
            "soundId": str(sound_id)[:64] if sound_id else None,
            "soundName": (original.get("original_audio_title") or "Original audio")[:300],
            "soundArtist": artist[:300] or None,
            "soundOriginal": True,
        }
    return {"soundId": None, "soundName": None, "soundArtist": None, "soundOriginal": False}


def find_from_media(media, position):
    """One post of Instagram's web data as a find, or None for a single photo or a post with no code."""
    if not isinstance(media, dict):
        return None
    code = media.get("code")
    if not isinstance(code, str) or not re.fullmatch(r"[A-Za-z0-9_-]{5,20}", code):
        return None
    media_type = media.get("media_type")
    if media_type == 2:
        kind = "reel"
    elif media_type == 8:
        kind = "carousel"
    else:
        return None
    user = media.get("user") or media.get("owner") or {}
    handle = user.get("username") if isinstance(user.get("username"), str) else ""
    caption = (media.get("caption") or {}).get("text") if isinstance(media.get("caption"), dict) else ""
    hidden = bool(media.get("like_and_view_counts_disabled"))
    plays = None if hidden else _number(media.get("play_count")) or _number(media.get("ig_play_count")) or _number(media.get("view_count"))
    slides = []
    if kind == "carousel":
        for slide in media.get("carousel_media") or []:
            picture = _first_picture(slide) if isinstance(slide, dict) else None
            if picture:
                slides.append(picture)
    duration = media.get("video_duration")
    find = {
        "code": code,
        "kind": kind,
        "position": position,
        "caption": (caption or "")[:CAPTION_CHARS],
        "handle": handle[:40],
        "name": (user.get("full_name") or handle or "")[:200],
        "followers": _number(user.get("follower_count")),
        "plays": plays if kind == "reel" else None,
        "likes": None if hidden else _number(media.get("like_count")),
        "comments": _number(media.get("comment_count")),
        "postedSeconds": _number(media.get("taken_at")),
        "durationSeconds": int(round(duration)) if isinstance(duration, (int, float)) and kind == "reel" else 0,
        "thumbnail": _first_picture(media) or (slides[0] if slides else None),
        "slides": slides[:20],
    }
    find.update(_sound(media) if kind == "reel" else {"soundId": None, "soundName": None, "soundArtist": None, "soundOriginal": False})
    return find


def _medias_in_sections(sections):
    """Every post in a grid of sections, the way search and hashtag pages lay theirs out."""
    out = []
    for section in sections or []:
        content = (section or {}).get("layout_content") or {}
        for item in content.get("medias") or []:
            media = (item or {}).get("media")
            if media:
                out.append(media)
        for item in (content.get("fill_items") or []):
            media = (item or {}).get("media")
            if media:
                out.append(media)
        one = (content.get("one_by_two_item") or {}).get("clips") or {}
        for item in one.get("items") or []:
            media = (item or {}).get("media")
            if media:
                out.append(media)
    return out


def medias_from(kind, answer):
    """The posts in one answer of Instagram's web data, for a word, a hashtag or a creator."""
    if not isinstance(answer, dict):
        return []
    if kind == "word":
        grid = answer.get("media_grid") or {}
        return _medias_in_sections(grid.get("sections"))
    if kind == "hashtag":
        data = answer.get("data") or {}
        return _medias_in_sections((data.get("top") or {}).get("sections")) + _medias_in_sections(
            (data.get("recent") or {}).get("sections")
        )
    if kind == "creator":
        return [item for item in answer.get("items") or [] if isinstance(item, dict)]
    return []


def finds_from(kind, answer, most):
    """The finds in one answer, each post once, at most `most`, and how many posts were shown."""
    medias = medias_from(kind, answer)
    seen = set()
    finds = []
    for media in medias:
        code = media.get("code") if isinstance(media, dict) else None
        if not code or code in seen:
            continue
        seen.add(code)
        find = find_from_media(media, len(finds))
        if find:
            finds.append(find)
        if len(finds) >= most:
            break
    return finds, min(len(seen), len(medias))


def comments_from(answer, most):
    """A post's comments, most-liked first, and whether comments are off."""
    if not isinstance(answer, dict):
        return [], False
    off = bool(answer.get("comments_disabled"))
    comments = []
    for comment in answer.get("comments") or []:
        if not isinstance(comment, dict) or not isinstance(comment.get("text"), str):
            continue
        user = comment.get("user") or {}
        comments.append({
            "id": str(comment.get("pk") or comment.get("id") or "")[:40],
            "handle": (user.get("username") or "")[:40],
            "text": comment["text"][:COMMENT_CHARS],
            "likes": _number(comment.get("comment_like_count")) or 0,
            "postedSeconds": _number(comment.get("created_at")),
        })
    comments.sort(key=lambda one: one["likes"], reverse=True)
    return comments[:most], off


def judge(raw):
    """Who the page says is signed in, and whether Instagram is in the way. Never reads a page off Instagram."""
    host = (raw.get("host") or "").lower()
    if host not in INSTAGRAM_HOSTS:
        return {"checked": False, "handle": None, "blocked": False, "reason": ""}
    path = raw.get("path") or "/"
    text = (raw.get("text") or "").lower()
    if path.startswith("/accounts/login"):
        return {"checked": True, "handle": None, "blocked": False, "reason": ""}
    for block in BLOCK_PATHS[:3]:
        if path.startswith(block):
            words = {
                "/challenge": "Instagram asked to confirm it's you",
                "/accounts/suspended": "Instagram suspended the account",
                "/accounts/disabled": "Instagram disabled the account",
            }[block]
            return {"checked": True, "handle": raw.get("handle") or None, "blocked": True, "reason": words}
    if any(words in text for words in LIMIT_WORDS):
        return {"checked": True, "handle": raw.get("handle") or None, "blocked": True, "reason": "Instagram asked to wait a few minutes"}
    handle = raw.get("handle")
    return {"checked": True, "handle": handle if isinstance(handle, str) and handle else None, "blocked": False, "reason": ""}


# Read in the page itself: where it is, its words, and who the page's own data says is signed in.
_STATE_SCRIPT = """
async (appId) => {
  const out = { host: location.hostname, path: location.pathname, text: (document.body?.innerText || '').slice(0, 2000), handle: null }
  if (!/(^|\\.)instagram\\.com$/.test(location.hostname)) return out
  if (!document.cookie.includes('ds_user_id=')) return out
  try {
    const answer = await fetch('/api/v1/accounts/current_user/?edit=true', {
      credentials: 'include', headers: { 'X-IG-App-ID': appId, 'X-Requested-With': 'XMLHttpRequest' },
    })
    if (answer.ok) out.handle = (await answer.json())?.user?.username ?? null
  } catch (error) {}
  return out
}
"""

_FETCH_SCRIPT = """
async ({ path, appId }) => {
  const answer = await fetch(path, {
    credentials: 'include', headers: { 'X-IG-App-ID': appId, 'X-Requested-With': 'XMLHttpRequest' },
  })
  const text = await answer.text()
  return { status: answer.status, text: text.slice(0, 3000000) }
}
"""


def _on_instagram(page):
    try:
        return urllib.parse.urlparse(page.url).hostname in INSTAGRAM_HOSTS
    except Exception:  # noqa: BLE001 - a page with no address is not on Instagram
        return False


def _home(page):
    if not _on_instagram(page):
        page.goto(HOME, wait_until="domcontentloaded", timeout=NAV_TIMEOUT_MS)
        page.wait_for_timeout(2_000)


def instagram_state(page, _args):
    _home(page)
    return judge(page.evaluate(_STATE_SCRIPT, WEB_APP_ID))


def instagram_state_quick(page, _args):
    if not _on_instagram(page):
        return {"checked": False, "handle": None, "blocked": False, "reason": ""}
    return judge(page.evaluate(_STATE_SCRIPT, WEB_APP_ID))


class Limited(Exception):
    pass


def _api(page, path):
    """One of instagram.com's own data addresses, asked from inside the signed-in page."""
    answer = page.evaluate(_FETCH_SCRIPT, {"path": path, "appId": WEB_APP_ID})
    status = answer.get("status")
    text = answer.get("text") or ""
    if status == 429 or any(words in text[:500].lower() for words in LIMIT_WORDS):
        raise Limited()
    if status in (401, 403):
        raise RuntimeError("Instagram answered as if the reading account were signed out.")
    if status != 200:
        raise RuntimeError(f"Instagram answered {status} to the read.")
    try:
        return json.loads(text)
    except ValueError as error:
        raise RuntimeError("Instagram's answer was not its data, so nothing was read.") from error


def search_path(kind, value):
    quoted = urllib.parse.quote(value, safe="")
    if kind == "word":
        return f"/api/v1/fbsearch/web/top_serp/?enable_metadata=true&query={quoted}"
    if kind == "hashtag":
        return f"/api/v1/tags/web_info/?tag_name={quoted}"
    if kind == "creator":
        return f"/api/v1/feed/user/{quoted}/username/?count=12"
    raise ValueError("A read is a word, a hashtag or a creator.")


def instagram_search(page, args):
    kind = args.get("kind")
    value = str(args.get("value") or "").strip()
    most = max(1, min(int(args.get("max") or 30), POSTS_MAX))
    if kind not in ("word", "hashtag", "creator") or not value:
        raise ValueError("A read needs a word, a hashtag or a creator.")
    if kind == "creator" and not re.fullmatch(r"[A-Za-z0-9._]{1,30}", value):
        raise ValueError("That is not an Instagram handle.")
    _home(page)
    try:
        answer = _api(page, search_path(kind, value))
    except Limited:
        return {"finds": [], "viewed": 0, "limited": True, "missing": False}
    except RuntimeError as error:
        if kind == "creator" and "404" in str(error):
            return {"finds": [], "viewed": 0, "limited": False, "missing": True}
        raise
    finds, viewed = finds_from(kind, answer, most)
    return {"finds": finds, "viewed": viewed, "limited": False, "missing": False}


def instagram_comments(page, args):
    code = str(args.get("code") or "")
    most = max(1, min(int(args.get("max") or 20), COMMENTS_MAX))
    pk = shortcode_to_pk(code)
    _home(page)
    try:
        answer = _api(page, f"/api/v1/media/{pk}/comments/?can_support_threading=true&permalink_enabled=false")
    except Limited:
        return {"comments": [], "off": False, "viewed": 0, "limited": True}
    comments, off = comments_from(answer, most)
    # A post's comments count as one post seen: the account opened one post.
    return {"comments": comments, "off": off, "viewed": 1, "limited": False}


# ---- IG Account Tracker (workspace/docs/ig-account-tracker.md) --------------------------------------------
#
# One account's profile and its posts, page by page, for the tracker's
# tallies. Unlike a search it keeps photos, and it reads further back than
# the newest 12, a page of 12 at a time with Instagram's next-page key.
# Like everything above, written from the shape Instagram's web data is known
# to have; the first read with a real throwaway account is its test.

# The most one account read takes in, whatever is asked: a first read asks for 100.
ACCOUNT_POSTS_MAX = 120
ACCOUNT_PAGE = 12
HANDLE_PATTERN = r"[A-Za-z0-9._]{1,30}"


def _usernames(entries, key=None):
    """The @handles in a list of users, or of {key: user}, each once, in order."""
    out = []
    for entry in entries or []:
        user = entry.get(key) if key and isinstance(entry, dict) else entry
        name = user.get("username") if isinstance(user, dict) else None
        if isinstance(name, str) and re.fullmatch(HANDLE_PATTERN, name) and name.lower() not in out:
            out.append(name.lower())
    return out[:20]


def post_from_media(media):
    """One post of an account as the tracker keeps it: a reel, a carousel or a photo. None for anything else."""
    if not isinstance(media, dict):
        return None
    code = media.get("code")
    if not isinstance(code, str) or not re.fullmatch(r"[A-Za-z0-9_-]{5,20}", code):
        return None
    kind = {1: "photo", 2: "reel", 8: "carousel"}.get(media.get("media_type"))
    if not kind:
        return None
    caption = (media.get("caption") or {}).get("text") if isinstance(media.get("caption"), dict) else ""
    hidden = bool(media.get("like_and_view_counts_disabled"))
    plays = None if hidden else _number(media.get("play_count")) or _number(media.get("ig_play_count")) or _number(media.get("view_count"))
    slides = []
    if kind == "carousel":
        for slide in media.get("carousel_media") or []:
            picture = _first_picture(slide) if isinstance(slide, dict) else None
            if picture:
                slides.append(picture)
    duration = media.get("video_duration")
    post = {
        "code": code,
        "kind": kind,
        "caption": (caption or "")[:CAPTION_CHARS],
        "plays": plays if kind == "reel" else None,
        "likes": None if hidden else _number(media.get("like_count")),
        "comments": _number(media.get("comment_count")),
        "postedSeconds": _number(media.get("taken_at")),
        "durationSeconds": int(round(duration)) if isinstance(duration, (int, float)) and kind == "reel" else 0,
        "thumbnail": _first_picture(media) or (slides[0] if slides else None),
        "slides": slides[:20],
        # Pinned to the top of the profile: Instagram names who pinned it.
        "pinned": bool(media.get("timeline_pinned_user_ids")) or bool(media.get("is_pinned")),
        "paid": bool(media.get("is_paid_partnership")),
        "sponsors": _usernames(media.get("sponsor_tags"), "sponsor"),
        "coauthors": _usernames(media.get("coauthor_producers")),
    }
    post.update(_sound(media) if kind == "reel" else {"soundId": None, "soundName": None, "soundArtist": None, "soundOriginal": False})
    return post


def profile_from(answer):
    """An account's profile from instagram.com's profile data, and the posts' codes it carried. None for no account."""
    user = ((answer or {}).get("data") or {}).get("user") if isinstance(answer, dict) else None
    if not isinstance(user, dict) or not user.get("username"):
        return None, []
    links = [link.get("url") for link in user.get("bio_links") or [] if isinstance(link, dict) and isinstance(link.get("url"), str)]
    media = user.get("edge_owner_to_timeline_media") or {}
    codes = []
    for edge in media.get("edges") or []:
        code = ((edge or {}).get("node") or {}).get("shortcode")
        if isinstance(code, str):
            codes.append(code)
    profile = {
        "userPk": str(user.get("id") or user.get("pk") or "")[:40] or None,
        "handle": str(user.get("username"))[:30].lower(),
        "name": (user.get("full_name") or "")[:200],
        "bio": (user.get("biography") or "")[:2_200],
        "link": (user.get("external_url") or (links[0] if links else "") or "")[:500],
        "category": (user.get("category_name") or user.get("business_category_name") or "")[:200],
        # Only a picture Instagram serves over https, as a post's picture is (`_first_picture`).
        "avatar": next((url for url in (user.get("profile_pic_url_hd"), user.get("profile_pic_url")) if isinstance(url, str) and url.startswith("https://")), None),
        "followers": _number((user.get("edge_followed_by") or {}).get("count")),
        "following": _number((user.get("edge_follow") or {}).get("count")),
        "mediaCount": _number(media.get("count")),
        # Private and not followed by the reading account: its posts can't be read.
        "private": bool(user.get("is_private")) and not bool(user.get("followed_by_viewer")),
    }
    return profile, codes


def feed_path(handle, user_pk, cursor, count=ACCOUNT_PAGE):
    """An account's posts, newest first, a page at a time: by its number once known, else by its handle."""
    if user_pk:
        path = f"/api/v1/feed/user/{urllib.parse.quote(str(user_pk), safe='')}/?count={count}"
    else:
        path = f"/api/v1/feed/user/{urllib.parse.quote(handle, safe='')}/username/?count={count}"
    if cursor:
        path += f"&max_id={urllib.parse.quote(str(cursor), safe='')}"
    return path


def read_feed_pages(fetch, handle, user_pk, mode, most, least, known, cursor):
    """Pages of an account's posts until `most` are in, the account has no more, or, reading the newest, at least
    `least` are in and a page held a post already known (a pinned post does not count: it sits on top whatever its
    age). `fetch(path)` answers Instagram's data. Answers the posts, every code seen, the next page's key, and
    whether there is more.

    A page is never cut short: the next page's key is the one after the whole page, so a post dropped from it would
    never be read. Each page asks for no more than the posts still wanted, and every post a page brings is kept."""
    posts = []
    seen = set()
    known = set(known or [])
    more = True
    while more and len(posts) < most:
        answer = fetch(feed_path(handle, user_pk, cursor, min(ACCOUNT_PAGE, most - len(posts))))
        items = [item for item in (answer or {}).get("items") or [] if isinstance(item, dict)]
        met_known = False
        for item in items:
            code = item.get("code")
            if isinstance(code, str):
                seen.add(code)
            post = post_from_media(item)
            if not post or any(each["code"] == post["code"] for each in posts):
                continue
            if post["code"] in known and not post["pinned"]:
                met_known = True
            posts.append(post)
        more = bool((answer or {}).get("more_available")) and bool((answer or {}).get("next_max_id"))
        cursor = (answer or {}).get("next_max_id") if more else None
        if not items:
            more = False
        if mode == "newest" and met_known and len(posts) >= least:
            break
    return posts, seen, (str(cursor)[:200] if cursor else None), more


def instagram_account(page, args):
    """One account for the tracker: its profile when asked, then its posts, newest first or from a saved page on."""
    handle = str(args.get("handle") or "").strip().lstrip("@").lower()
    if not re.fullmatch(HANDLE_PATTERN, handle):
        raise ValueError("That is not an Instagram handle.")
    mode = args.get("mode") if args.get("mode") in ("newest", "older") else "newest"
    most = max(0, min(int(args.get("max") or 0), ACCOUNT_POSTS_MAX))
    least = max(0, min(int(args.get("min") or 0), most))
    user_pk = str(args.get("userPk") or "") or None
    out = {"profile": None, "posts": [], "cursor": None, "more": False, "viewed": 0, "limited": False, "missing": False, "private": False}
    _home(page)
    seen = set()
    try:
        if args.get("withProfile"):
            try:
                answer = _api(page, f"/api/v1/users/web_profile_info/?username={urllib.parse.quote(handle, safe='')}")
            except RuntimeError as error:
                if "404" in str(error):
                    out["missing"] = True
                    return out
                raise
            profile, codes = profile_from(answer)
            if not profile:
                out["missing"] = True
                return out
            out["profile"] = profile
            seen.update(codes)
            user_pk = profile["userPk"] or user_pk
            if profile["private"]:
                out["private"] = True
                out["viewed"] = len(seen)
                return out
        if most:
            posts, codes, cursor, more = read_feed_pages(
                lambda path: _api(page, path), handle, user_pk, mode, most, least, args.get("known"), args.get("cursor") if mode == "older" else None
            )
            seen.update(codes)
            out.update({"posts": posts, "cursor": cursor, "more": more})
    except Limited:
        return {**out, "posts": [], "profile": None, "viewed": len(seen), "limited": True}
    out["viewed"] = len(seen)
    return out


ROUTINES = {
    "state": instagram_state,
    "quick_state": instagram_state_quick,
    "search": instagram_search,
    "comments": instagram_comments,
    "account": instagram_account,
}
