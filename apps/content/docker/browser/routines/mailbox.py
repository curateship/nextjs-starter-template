"""A Gmail or Outlook mailbox, read in its own profile's browser.

Nothing here signs in to a mailbox. A signed-out one is said, and a person
signs in to it in the profile's window. Reading goes on in a tab of its own
that closes afterwards, and the tab that was in front comes back to the front.

Three rules hold in this file, whatever it is asked for:

- It never opens an address it was handed. A confirm link is asked for by its
  message, found on the page here, and opened only when it is https and on one
  of the domains named.
- It types only where the cursor already is, in the tab in front. Camoufox
  tells every page it is visible and focused, so a page cannot say which tab a
  person is in; the X screen's focused window can, by its title.
- What it types never appears in an answer or an error.
"""

import re
import subprocess
import urllib.parse

import human

from .browser import EMAIL_SHAPE, NAV_TIMEOUT_MS, SIGN_IN_PAGES, signed_in_mailbox

INBOX = {
    "gmail": "https://mail.google.com/mail/u/0/#inbox",
    "outlook": "https://outlook.live.com/mail/0/",
}
SEARCH = {
    "gmail": "https://mail.google.com/mail/u/0/#search/{query}",
    "outlook": "https://outlook.live.com/mail/0/",
}
RECOVERY = {
    "gmail": "https://myaccount.google.com/security",
    "outlook": "https://account.live.com/proofs/manage",
}

MOST_ROWS = 50
MOST_TEXT = 40_000

# Both mailboxes, read by one script so a sample page can stand in for either.
# A Gmail row is one conversation: its last message's id is the one that
# changes when something new comes in it. An Outlook row has only the
# conversation's, so its time goes into the key. Times are read by the page's
# own clock and handed on as UTC.
ROWS_SCRIPT = r"""
(inbox) => {
  const clean = (text) => (text || '').replace(/[\u200b-\u200f\u034f\u00ad\ufeff]/g, '').replace(/\s+/g, ' ').trim()
  // The browser speaks its proxy's language, so a time may read "Di., 22. Dez.
  // 2026, 14:03" or "2026年12月22日 14:03". The page's own language says its month
  // names and whether the day or the month comes first.
  const lang = document.documentElement.lang || navigator.language || 'en'
  const parts = (options) => { try { return new Intl.DateTimeFormat(lang, options) } catch { return new Intl.DateTimeFormat('en', options) } }
  const plain = (text) => text.toLowerCase().replace(/\./g, '')
  const months = Array.from({ length: 12 }, (_, month) => ['long', 'short'].flatMap((style) => [{ month: style }, { month: style, day: 'numeric' }].map((options) =>
    plain((parts(options).formatToParts(new Date(2026, month, 15)).find((part) => part.type === 'month') || { value: '' }).value))))
  const weekdays = Array.from({ length: 7 }, (_, day) => ['long', 'short'].map((weekday) => plain(parts({ weekday }).format(new Date(2026, 0, 4 + day))))).flat()
  const order = parts({ year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date(2026, 0, 2)).map((part) => part.type).filter((type) => ['year', 'month', 'day'].includes(type))
  const inItsLanguage = (text) => {
    const time = /(\d{1,2})[:.](\d{2})(?::\d{2})?\s*([ap])?\.?\s?m?\b/i.exec(text)
    if (!time) return null
    const day = (text.slice(0, time.index) + ' ' + text.slice(time.index + time[0].length))
    const numbers = (day.match(/\d+/g) || []).map(Number)
    const words = plain(day).split(/[^\p{L}\p{M}]+/u).filter(Boolean)
    const monthOf = (word) => months.findIndex((names) => names.some((name) => /\p{L}{2}/u.test(name) && name === word))
    const found = words.filter((word) => monthOf(word) >= 0)
    // Spanish "mar" is Tuesday and March: a word that is also a weekday counts only when no other month is there.
    const word = found.find((one) => !weekdays.includes(one)) || found[0]
    const named = word ? monthOf(word) : -1
    const at = {}
    if (named >= 0) {
      at.month = named + 1
      at.year = numbers.find((number) => number > 31)
      at.day = numbers.find((number) => number <= 31)
    } else if (numbers.length === 3) {
      order.forEach((type, index) => { at[type] = numbers[index] })
    }
    if (!at.year || !at.month || !at.day || at.month > 12 || at.day > 31) return null
    let hour = Number(time[1])
    if (time[3]) hour = (hour % 12) + (time[3].toLowerCase() === 'p' ? 12 : 0)
    return new Date(at.year < 100 ? 2000 + at.year : at.year, at.month - 1, at.day, hour, Number(time[2]))
  }
  const when = (text) => {
    const at = inItsLanguage(clean(text).replace(/\u202f/g, ' ')) || new Date(clean(text).replace(/\u202f/g, ' ').replace(' at ', ' '))
    return Number.isNaN(at.getTime()) ? null : at.toISOString()
  }
  const firstTime = (row) => {
    for (const el of row.querySelectorAll('[title]')) {
      const title = el.getAttribute('title') || ''
      if (/\d[:.]\d\d/.test(title)) {
        const at = when(title)
        if (at) return at
      }
    }
    return null
  }
  if (inbox === 'gmail') {
    return Array.from(document.querySelectorAll('tr.zA')).map((row) => {
      const id = row.querySelector('[data-legacy-thread-id]')
      const sender = row.querySelector('[email]')
      if (!id) return null
      return {
        key: id.getAttribute('data-legacy-thread-id') + '.' + (id.getAttribute('data-legacy-last-message-id') || ''),
        senderName: clean(sender ? sender.getAttribute('name') || sender.textContent : ''),
        senderAddress: clean(sender ? sender.getAttribute('email') : ''),
        subject: clean((row.querySelector('.bog') || {}).textContent),
        preview: clean((row.querySelector('.y2') || {}).textContent).replace(/^[-\u2013\u2014]\s*/, ''),
        unread: row.classList.contains('zE'),
        receivedAt: firstTime(row),
      }
    }).filter(Boolean)
  }
  return Array.from(document.querySelectorAll('[role="option"][data-convid]')).map((row) => {
    const at = firstTime(row)
    const sender = Array.from(row.querySelectorAll('[title]')).find((el) => (el.getAttribute('title') || '').includes('@'))
    const lines = Array.from(row.querySelectorAll('span')).filter((el) => !el.children.length).map((el) => clean(el.textContent)).filter(Boolean)
    const name = clean(sender ? sender.textContent : lines[0])
    const rest = lines.filter((line) => line !== name && !/^\d{1,2}:\d\d|^\w{3} \d|^\d+\/\d+/.test(line))
    return {
      key: row.getAttribute('data-convid') + '|' + (at || ''),
      senderName: name,
      senderAddress: clean(sender ? sender.getAttribute('title') : ''),
      subject: rest[0] || '',
      preview: rest.slice(1).join(' '),
      unread: /^unread/i.test(row.getAttribute('aria-label') || ''),
      receivedAt: at,
    }
  })
}
"""

# The newest message of the conversation that is open: who, when, its words, and where its links go.
MESSAGE_SCRIPT = r"""
(inbox) => {
  const clean = (text) => (text || '').replace(/[\u200b-\u200f\u034f\u00ad\ufeff]/g, '')
  const last = (all) => all[all.length - 1] || null
  const bodies = inbox === 'gmail'
    ? document.querySelectorAll('div.a3s')
    : document.querySelectorAll('[aria-label="Message body"], [role="document"]')
  const body = last(Array.from(bodies).filter((el) => el.innerText.trim()))
  if (!body) return null
  const from = inbox === 'gmail'
    ? last(document.querySelectorAll('span.gD[email]'))
    : last(Array.from(document.querySelectorAll('[role="main"] span, [role="main"] button')).filter((el) => /<[^\s<>]+@[^\s<>]+>/.test(el.textContent)))
  const whole = from ? from.textContent : ''
  const address = inbox === 'gmail' ? (from ? from.getAttribute('email') : '') : ((whole.match(/<([^\s<>]+@[^\s<>]+)>/) || [])[1] || '')
  const subject = document.querySelector(inbox === 'gmail' ? 'h2.hP' : '[role="main"] [role="heading"]')
  return {
    senderName: clean(whole.replace(/<[^>]*>/, '')).trim(),
    senderAddress: address || '',
    subject: clean(subject ? subject.textContent : '').trim(),
    text: clean(body.innerText).replace(/\n{3,}/g, '\n\n').trim(),
    links: Array.from(body.querySelectorAll('a[href]')).map((a) => ({ href: a.href, label: clean(a.innerText).replace(/\s+/g, ' ').trim() })),
  }
}
"""

# The box the cursor is in, through any frames. Marked, so it can be typed into as itself.
FOCUSED_SCRIPT = r"""
() => {
  const el = document.activeElement
  if (!el || el === document.body) return null
  if (el.tagName === 'IFRAME') return { frame: true }
  const types = ['text', 'password', 'tel', 'number', 'email', 'search', '']
  const box = el.tagName === 'INPUT' ? types.includes((el.getAttribute('type') || '').toLowerCase()) : el.tagName === 'TEXTAREA' || el.isContentEditable
  return { frame: false, box: box && !el.disabled && !el.readOnly }
}
"""

CLICK_FIRST = "Click in the box on the page first, then click the button again."


def on_domain(host, domains):
    """Whether `host` is one of `domains`, or a name under one. `evil-reddit.com` is not under `reddit.com`."""
    host = (host or "").lower().rstrip(".")
    return any(host == domain or host.endswith("." + domain) for domain in domains if domain)


def unwrapped(url):
    """Where a link in a mailbox really goes: Gmail and Outlook both wrap some
    links in an address of their own that carries the real one."""
    for _ in range(3):
        parts = urllib.parse.urlsplit(url or "")
        host = (parts.hostname or "").lower()
        query = urllib.parse.parse_qs(parts.query)
        inner = None
        if host in ("www.google.com", "google.com") and parts.path == "/url":
            inner = (query.get("q") or query.get("url") or [None])[0]
        elif on_domain(host, ["safelinks.protection.outlook.com"]):
            inner = (query.get("url") or [None])[0]
        if not inner:
            return url
        url = inner
    return url


CONFIRM_WORDS = re.compile(r"\b(confirm|verify|validate|activate)\b", re.I)
# A link that ends an account or a subscription can say "confirm" too. It is never opened.
ENDING_WORDS = re.compile(r"\b(delet\w+|deactivat\w+|clos(e|ing|ure)|remov\w+|cancel\w*|unsubscribe\w*)\b", re.I)


def confirm_link(links, domains):
    """The message's confirm link on one of `domains`, as (url, None), or
    (None, the site it goes to instead). The link's own words must say confirm,
    or its address must, and neither may be about ending something."""
    elsewhere = None
    for link in links or []:
        url = unwrapped(link.get("href"))
        try:
            parts = urllib.parse.urlsplit(url or "")
        except ValueError:
            continue
        host = (parts.hostname or "").lower()
        if parts.scheme != "https" or not host:
            continue
        says = "%s %s" % (link.get("label") or "", re.sub(r"[-_/=]", " ", parts.path))
        if not CONFIRM_WORDS.search(says) or ENDING_WORDS.search(says):
            continue
        if parts.username or parts.password:
            continue
        if on_domain(host, domains):
            return url, None
        elsewhere = elsewhere or host
    return None, elsewhere


def _xdotool(*words):
    try:
        return subprocess.run(["xdotool", *words], capture_output=True, text=True, timeout=5).stdout.strip()
    except Exception:  # noqa: BLE001 - no answer is an answer: nobody knows which tab
        return ""


def _screen_title():
    """The title of the window a person is typing into, or ''.

    Every tab is a window of its own here. With none focused, X hands keys to
    the one on top, and its list of visible windows ends with that one."""
    focused = _xdotool("getwindowfocus", "getwindowname")
    if focused:
        return focused
    names = _xdotool("search", "--onlyvisible", "--name", ".", "getwindowname", "%@").splitlines()
    return names[-1].strip() if names else ""


def _same_title(window, page):
    window = re.sub(r"\s+", " ", window or "").strip()
    page = re.sub(r"\s+", " ", page or "").strip()
    return bool(page) and re.sub(r"\s+[\u2014-]\s+(Camoufox|Mozilla Firefox)$", "", window) == page


def front_tab(page):
    """The tab a person has in front, or None when nothing says which."""
    window = _screen_title()
    if not window:
        return None
    match = []
    for tab in reversed(page.context.pages):
        try:
            if not tab.is_closed() and _same_title(window, tab.title()):
                match.append(tab)
        except Exception:  # noqa: BLE001 - a tab mid-navigation has no title yet
            continue
    if len(match) < 2:
        return match[0] if match else None
    # Two tabs with one title: the one with the cursor in a box, if only one has.
    boxed = [tab for tab in match if _focused_box(tab)]
    return boxed[0] if len(boxed) == 1 else None


def _focused_box(tab):
    """(frame) holding the box the cursor is in, or None."""
    frame = tab.main_frame
    for _ in range(5):
        try:
            found = frame.evaluate(FOCUSED_SCRIPT)
            if not found:
                return None
            if not found.get("frame"):
                return frame if found.get("box") else None
            inside = frame.evaluate_handle("() => document.activeElement").as_element()
            frame = inside.content_frame() if inside else None
        except Exception:  # noqa: BLE001 - a frame that went away holds no box
            return None
        if frame is None:
            return None
    return None


def type_here(page, args=None):
    """Types `text` into the box the cursor is in, one key at a time.

    `domains`, when given, are the only sites it types on: a password goes to
    its own provider's page and nowhere else. Enter is never pressed.
    """
    args = args or {}
    text = str(args.get("text") or "")
    domains = [str(domain).lower() for domain in args.get("domains") or []]
    if not text:
        return {"typed": False, "reason": "There was nothing to type."}
    tab = front_tab(page)
    frame = _focused_box(tab) if tab else None
    if frame is None:
        return {"typed": False, "reason": CLICK_FIRST}
    if domains and not on_domain(urllib.parse.urlsplit(frame.url or "").hostname, domains):
        return {"typed": False, "reason": "That page is not the mailbox provider's, so the password was not typed there."}
    try:
        human.type_text(frame.locator(":focus").first, text)
    except Exception:  # noqa: BLE001 - its own words could carry what was typed
        return {"typed": False, "reason": "The page changed while it was typing. Clear the box and click the button again."}
    return {"typed": True, "reason": ""}


def _quiet_tab(page, work):
    """Runs `work` in a tab of its own, then puts the tab a person was in back in front."""
    front = front_tab(page)
    tab = page.context.new_page()
    try:
        return work(tab)
    finally:
        # In front before the tab closes: closed first, the X screen's keyboard
        # is left with no window at all, and typing goes nowhere.
        try:
            if front and not front.is_closed():
                front.bring_to_front()
                front.wait_for_timeout(300)
        except Exception:  # noqa: BLE001 - the read is done; focus is a courtesy
            pass
        tab.close()


# Who the mailbox page says is signed in, where the title does not.
ACCOUNT_SCRIPT = r"""
() => Array.from(document.querySelectorAll('a[aria-label*="@"], button[aria-label*="@"], #mectrl_currentAccount_secondary, [data-testid="mectrl_currentAccount_secondary"]'))
  .map((el) => (el.getAttribute('aria-label') || '') + ' ' + (el.textContent || ''))
"""


def _account(tab, inbox):
    named = signed_in_mailbox(tab.title())
    if named:
        return named
    for look in range(2):
        for text in tab.evaluate(ACCOUNT_SCRIPT) or []:
            match = EMAIL_SHAPE.search(text)
            if match:
                return match.group(0)
        if inbox != "outlook" or look:
            break
        # Outlook names its mailbox only inside its account menu.
        button = tab.locator("#O365_MainLink_Me, #mectrl_main_trigger").first
        if not button.count():
            break
        human.click(button)
        tab.wait_for_timeout(2_500)
    return None


def same_mailbox(one, other):
    """Gmail ignores dots and anything after a +, so both spellings are one mailbox."""

    def plain(address):
        name, _, domain = (address or "").strip().lower().partition("@")
        if domain in ("gmail.com", "googlemail.com"):
            return name.split("+")[0].replace(".", "") + "@gmail.com"
        return name + "@" + domain

    return plain(one) == plain(other)


def _open_mailbox(tab, inbox, query=""):
    """Opens the inbox, or the provider's own search. False when it is signed out."""
    if query and inbox == "gmail":
        address = SEARCH["gmail"].format(query=urllib.parse.quote(query, safe=""))
    else:
        address = INBOX[inbox]
    tab.goto(address, wait_until="domcontentloaded", timeout=NAV_TIMEOUT_MS)
    tab.wait_for_timeout(6_000)
    host = urllib.parse.urlsplit(tab.url or "").hostname or ""
    # A signed-out mailbox goes to a sign-in page, or to the provider's own page about it.
    if SIGN_IN_PAGES.search(tab.url or "") or not on_domain(host, ["mail.google.com", "outlook.live.com", "outlook.office.com"]):
        return False
    if query and inbox == "outlook":
        box = tab.locator("#topSearchInput, input[aria-label*='Search']").first
        human.click(box)
        human.type_text(box, query)
        tab.keyboard.press("Enter")
        tab.wait_for_timeout(5_000)
    return True


def _rows(tab, inbox):
    rows, seen = [], set()
    # Outlook draws only the rows in view, so its list is scrolled until it has fifty or stops growing.
    for _ in range(1 if inbox == "gmail" else 8):
        before = len(rows)
        for row in tab.evaluate(ROWS_SCRIPT, inbox) or []:
            if row["key"] not in seen and len(rows) < MOST_ROWS:
                seen.add(row["key"])
                rows.append(row)
        if inbox == "gmail" or len(rows) >= MOST_ROWS or len(rows) == before:
            break
        tab.locator('[role="option"][data-convid]').last.scroll_into_view_if_needed()
        tab.wait_for_timeout(900)
    return rows


SIGNED_OUT = {"checked": True, "signedIn": False, "account": None}


def _mailbox(args):
    inbox = str((args or {}).get("inbox") or "")
    if inbox not in INBOX:
        raise ValueError("Content cannot read that mailbox.")
    return inbox


def read(page, args=None):
    """The mailbox's newest 50 messages, or what its own search finds. Nothing is opened, so nothing turns read."""
    inbox = _mailbox(args)
    query = str(args.get("query") or "").strip()[:200]

    def work(tab):
        if not _open_mailbox(tab, inbox, query):
            return {**SIGNED_OUT, "rows": []}
        rows = _rows(tab, inbox)
        # Behind a slow proxy the list can come late, and an unfinished page is not an empty mailbox.
        for _ in range(6):
            if rows or tab.locator('[role="main"]').count():
                break
            tab.wait_for_timeout(2_500)
            rows = _rows(tab, inbox)
        drawn = bool(rows) or tab.locator('[role="main"]').count() > 0
        return {"checked": True, "signedIn": True, "account": _account(tab, inbox), "rows": rows, "drawn": drawn}

    return _quiet_tab(page, work)


def _no_pictures(route):
    if route.request.resource_type == "image":
        route.abort()
    else:
        route.fallback()


def _open_message(tab, inbox, key, query):
    """Opens one message by its key. Returns "signed out", "gone" or what it says."""
    # A picture in an email can tell its sender it was opened, so none is loaded.
    tab.route("**/*", _no_pictures)
    if not _open_mailbox(tab, inbox, query if inbox == "outlook" else ""):
        return "signed out"
    if inbox == "gmail":
        thread = key.split(".")[0]
        if not re.fullmatch(r"[0-9a-f]{8,32}", thread):
            return "gone"
        tab.goto("https://mail.google.com/mail/u/0/#all/" + thread, wait_until="domcontentloaded", timeout=NAV_TIMEOUT_MS)
    else:
        row = tab.locator('[role="option"][data-convid="%s"]' % key.split("|")[0].replace("\\", "").replace('"', "")).first
        if not row.count():
            return "gone"
        human.click(row)
    for _ in range(6):
        tab.wait_for_timeout(1_500)
        found = tab.evaluate(MESSAGE_SCRIPT, inbox)
        if found:
            return found
    return "gone"


def message(page, args=None):
    """One message, as text. Its pictures are never asked for and its links are only counted."""
    inbox = _mailbox(args)
    key = str(args.get("key") or "")

    def work(tab):
        found = _open_message(tab, inbox, key, str(args.get("query") or ""))
        if found == "signed out":
            return {**SIGNED_OUT, "message": None}
        account = _account(tab, inbox)
        if found == "gone":
            return {"checked": True, "signedIn": True, "account": account, "message": None}
        found["text"] = found["text"][:MOST_TEXT]
        found["links"] = len(found["links"])
        return {"checked": True, "signedIn": True, "account": account, "message": found}

    return _quiet_tab(page, work)


def open_link(page, args=None):
    """Opens a message's confirm link in this profile, when it goes to one of `domains`."""
    inbox = _mailbox(args)
    key = str(args.get("key") or "")
    domains = [str(domain).lower() for domain in args.get("domains") or [] if domain]
    expected = str(args.get("mailbox") or "")

    def answer(opened, reason, signed_in=True, account=None):
        return {"checked": True, "signedIn": signed_in, "account": account, "opened": opened, "reason": reason}

    def work(tab):
        found = _open_message(tab, inbox, key, "")
        if found == "signed out":
            return answer(False, "The mailbox is signed out in this profile.", signed_in=False)
        account = _account(tab, inbox)
        # Checked here, before the click: afterwards would be too late.
        if expected and account and not same_mailbox(account, expected):
            return answer(False, "Another mailbox is signed in there.", account=account)
        if found == "gone":
            return answer(False, "That email is not in the mailbox any more.", account=account)
        url, elsewhere = confirm_link(found["links"], domains)
        if not url:
            return answer(
                False,
                "Its link goes to %s, not to the sender's own site, so it was not opened." % elsewhere if elsewhere else "No confirm link was found in it.",
                account=account,
            )
        tab.unroute("**/*", _no_pictures)
        tab.goto(url, wait_until="domcontentloaded", timeout=NAV_TIMEOUT_MS)
        tab.wait_for_timeout(6_000)
        return answer(True, "", account=account)

    return _quiet_tab(page, work)


def address(page, args=None):
    """The address of the mailbox signed in here, for a sign-up just finished."""
    inbox = _mailbox(args)

    def work(tab):
        if not _open_mailbox(tab, inbox):
            return {**SIGNED_OUT}
        return {"checked": True, "signedIn": True, "account": _account(tab, inbox)}

    return _quiet_tab(page, work)


PHONE_SHAPE = re.compile(r"\+?\(?\d[\d ().-]{6,18}\d")
# Google and Microsoft may show only part of it: "sa***@gmail.com", "*** *** **21".
HIDDEN = re.compile(r"[*\u2022]{2,}")


def recovery_from_text(text, provider, own=""):
    """The recovery email and phone a provider's page shows, and whether it hides part of either."""
    lines = [line.strip() for line in (text or "").splitlines() if line.strip()]
    email, phone, hidden = "", "", False

    def look(line):
        nonlocal email, phone, hidden
        if HIDDEN.search(line):
            hidden = True
            return
        mail = EMAIL_SHAPE.search(line)
        if mail and not email and mail.group(0).lower() != own.lower():
            email = mail.group(0)
        number = PHONE_SHAPE.fullmatch(line)
        if number and not phone:
            phone = number.group(0)

    if provider == "gmail":
        for index, line in enumerate(lines):
            if re.match(r"recovery (email|phone)", line, re.I):
                for near in lines[index:index + 3]:
                    look(re.sub(r"^recovery (email|phone)( address| number)?:?\s*", "", near, flags=re.I))
    else:
        for line in lines:
            look(line)
    return {"email": email, "phone": phone, "hidden": hidden}


def recovery(page, args=None):
    """What the provider's own page says the recovery email and phone are."""
    inbox = _mailbox(args)

    def work(tab):
        tab.goto(RECOVERY[inbox], wait_until="domcontentloaded", timeout=NAV_TIMEOUT_MS)
        tab.wait_for_timeout(5_000)
        if SIGN_IN_PAGES.search(tab.url or ""):
            return {"checked": True, "signedIn": False, "email": "", "phone": "", "hidden": False}
        text = tab.evaluate("() => document.body ? document.body.innerText : ''")
        return {"checked": True, "signedIn": True, **recovery_from_text(text, inbox, str(args.get("own") or ""))}

    return _quiet_tab(page, work)


ROUTINES = {
    "read": read,
    "message": message,
    "link": open_link,
    "address": address,
    "recovery": recovery,
    "type_here": type_here,
}
