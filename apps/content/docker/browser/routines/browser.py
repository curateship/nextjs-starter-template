"""What the browser itself gives away, read from inside a page.

This module belongs to no network. Its routines are asked for as
`/browser/identity` and `/browser/site_check`, the same way Reddit's are
asked for as `/reddit/search`, and they run in a tab of their own that is
closed afterwards, so the tab a person may be signing in to is never moved.

- `identity` reads the machine a site believes it is talking to: the
  operating system and browser it claims, the screen, the graphics card, the
  fonts it can draw, the clock and the languages.
- `site_check` reads what a website sees on the network side: the outside
  address and its country, from the same echo service the app's proxy test
  uses, and every address the browser offers for a video call, which is the
  usual way a real address leaks past a proxy. It returns the identity too.

Neither decides anything. The app compares the readings with the proxy.
"""

import json
import re

import human

# ipinfo echoes the address the request came from, its country and its clock
# zone. The app's own proxy test asks the same service, so the two readings
# can be compared like for like.
ECHO_URL = "https://ipinfo.io/json"

NAV_TIMEOUT_MS = 30_000

# Proxy quality, parts 18 to 20 (workspace/docs/browser/proxy-quality.md).
# Each read below is best effort: one that fails returns its error and the
# rest of the site check still answers.
#
# bash.ws's DNS leak test: the page asks for an id, then looks up a handful
# of names under it, and bash.ws lists which DNS servers did the looking up.
DNS_LEAK_ID_URL = "https://bash.ws/id"
DNS_LEAK_RESULT_URL = "https://bash.ws/dnsleak/test/{id}?json"
# Answers over IPv6 only, so reaching it means the browser has IPv6.
IPV6_ECHO_URL = "https://api6.ipify.org?format=json"
# Reads the system the connection itself looks like it came from.
CONNECTION_URL = "https://tcpip.incolumitas.com/classify?by_ip=1"
SHORT_TIMEOUT_MS = 15_000

# Pages a person may open in the profile's own browser (part 22). Only these:
# the app never opens an address it was handed.
OPEN_PAGES = {
    "whoer": "https://whoer.net/",
    "browserleaks": "https://browserleaks.com/ip",
    # Making an email and managing it (workspace/docs/account-emails.md). A
    # person fills these in; nothing here types into them.
    "gmail_sign_up": "https://accounts.google.com/signup",
    "outlook_sign_up": "https://signup.live.com/signup",
    "gmail_inbox": "https://mail.google.com/mail/u/0/#inbox",
    "outlook_inbox": "https://outlook.live.com/mail/0/",
    "gmail_password": "https://myaccount.google.com/signinoptions/password",
    "outlook_password": "https://account.live.com/password/Change",
    "gmail_recovery": "https://myaccount.google.com/security",
    "outlook_recovery": "https://account.live.com/proofs/manage",
    "reddit_sign_up": "https://www.reddit.com/register/",
    "x_sign_up": "https://x.com/i/flow/signup",
    "youtube_sign_up": "https://www.youtube.com/create_channel",
    "medium_sign_up": "https://medium.com/m/signin?operation=register",
    "linkedin_sign_up": "https://www.linkedin.com/signup",
}

# Fonts worth asking about: common on one system and absent on another, so the
# list a page can draw says which machine it believes it is on.
FONT_PROBES = [
    "Arial", "Arial Black", "Bahnschrift", "Calibri", "Cambria", "Candara",
    "Comic Sans MS", "Consolas", "Constantia", "Corbel", "Courier New",
    "Ebrima", "Franklin Gothic Medium", "Gabriola", "Gadugi", "Georgia",
    "Impact", "Ink Free", "Lucida Console", "Lucida Sans Unicode",
    "Malgun Gothic", "Marlett", "Microsoft Sans Serif", "MS Gothic",
    "Palatino Linotype", "Segoe Print", "Segoe Script", "Segoe UI",
    "Segoe UI Emoji", "SimSun", "Sitka Text", "Sylfaen", "Tahoma",
    "Times New Roman", "Trebuchet MS", "Verdana", "Yu Gothic",
    "Helvetica", "Helvetica Neue", "Menlo", "Monaco", "Geneva",
    "Avenir", "Futura", "Gill Sans", "Optima", "Papyrus", "SF Pro",
    "DejaVu Sans", "Liberation Sans", "Noto Sans", "Ubuntu", "Cantarell",
]

IDENTITY_SCRIPT = """
async (fonts) => {
  const gl = document.createElement("canvas").getContext("webgl")
  let gpuVendor = "", gpuRenderer = ""
  if (gl) {
    const info = gl.getExtension("WEBGL_debug_renderer_info")
    gpuVendor = String(info ? gl.getParameter(info.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR))
    gpuRenderer = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))
  }
  await document.fonts.ready
  // A font is there when text drawn in it measures differently from the
  // fallback. document.fonts.check() answers true for anything it is not
  // sure about, so it cannot be used for this.
  const canvas = document.createElement("canvas").getContext("2d")
  const sample = "mmmmmmmmmmlli1WQ@#"
  const width = (family) => { canvas.font = "72px " + family; return canvas.measureText(sample).width }
  const bases = ["monospace", "serif", "sans-serif"]
  const baseWidths = bases.map(width)
  const found = fonts.filter((font) =>
    bases.some((base, i) => width('"' + font + '", ' + base) !== baseWidths[i])
  )
  return {
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    oscpu: navigator.oscpu || "",
    hardwareConcurrency: navigator.hardwareConcurrency,
    screen: { width: screen.width, height: screen.height, colorDepth: screen.colorDepth },
    devicePixelRatio: window.devicePixelRatio,
    gpuVendor,
    gpuRenderer,
    fonts: found,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    languages: Array.from(navigator.languages || []),
  }
}
"""

# Collects every address the browser offers for a peer-to-peer connection. A
# STUN server is asked so the "what is my address from outside" candidate is
# gathered as well as the local ones. Eight seconds is longer than gathering
# takes behind a slow residential proxy.
WEBRTC_SCRIPT = """
async () => {
  const addresses = new Set()
  let pc
  try {
    pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] })
  } catch (error) {
    return { available: false, addresses: [], error: String(error) }
  }
  pc.createDataChannel("check")
  pc.onicecandidate = (event) => {
    const line = event.candidate && event.candidate.candidate
    if (!line) return
    const parts = line.split(" ")
    if (parts.length > 4) addresses.add(parts[4])
  }
  await pc.setLocalDescription(await pc.createOffer())
  await new Promise((resolve) => {
    const done = () => resolve()
    pc.onicegatheringstatechange = () => { if (pc.iceGatheringState === "complete") done() }
    setTimeout(done, 8000)
  })
  pc.close()
  return { available: true, addresses: Array.from(addresses) }
}
"""


def _in_new_tab(page, work):
    """Runs `work` in a tab of its own and always closes it."""
    tab = page.context.new_page()
    try:
        return work(tab)
    finally:
        try:
            tab.close()
        except Exception:  # noqa: BLE001 - the reading is what matters
            pass


def _read_identity(tab):
    if tab.url in ("", "about:blank"):
        tab.goto("about:blank")
    return tab.evaluate(IDENTITY_SCRIPT, FONT_PROBES)


def browser_identity(page, args=None):
    """The machine a site believes it is talking to."""
    return _in_new_tab(page, _read_identity)


def _page_json(tab, url, timeout=SHORT_TIMEOUT_MS):
    """Opens a page that answers JSON and reads it, or raises."""
    tab.goto(url, wait_until="domcontentloaded", timeout=timeout)
    text = tab.evaluate("() => document.body ? document.body.innerText : ''")
    return json.loads(text)


def _dns_servers(tab):
    """Which DNS servers looked up names for this browser (part 18)."""
    try:
        tab.goto(DNS_LEAK_ID_URL, wait_until="domcontentloaded", timeout=SHORT_TIMEOUT_MS)
        test_id = tab.evaluate("() => (document.body ? document.body.innerText : '').trim()")
        if not re.fullmatch(r"[0-9]+", test_id or ""):
            return {"servers": [], "error": "The DNS leak test gave no id."}
        # Each picture's name is looked up by whatever DNS the browser uses;
        # the pictures themselves never load.
        tab.evaluate(
            """async (id) => {
              await Promise.all([1, 2, 3, 4, 5, 6].map((n) => new Promise((done) => {
                const img = new Image()
                img.onload = img.onerror = done
                setTimeout(done, 4000)
                img.src = "https://" + n + "." + id + ".bash.ws"
              })))
            }""",
            test_id,
        )
        rows = _page_json(tab, DNS_LEAK_RESULT_URL.format(id=test_id))
        servers = [
            {
                "address": str(row.get("ip") or ""),
                "country": str(row.get("country") or "").upper()[:2],
                "network": str(row.get("asn") or "")[:120],
            }
            for row in rows
            if isinstance(row, dict) and row.get("type") == "dns"
        ]
        return {"servers": servers[:10]}
    except Exception as error:  # noqa: BLE001 - reported on the line
        return {"servers": [], "error": str(error)[:200]}


def _ipv6(tab):
    """The IPv6 address the browser reaches the internet with, or none (part 19)."""
    try:
        echo = _page_json(tab, IPV6_ECHO_URL)
        return {"available": True, "address": str(echo.get("ip") or "")}
    except Exception:  # noqa: BLE001 - no answer is no IPv6
        return {"available": False, "address": ""}


def _connection(tab):
    """The system the connection looks like it came from (part 20)."""
    try:
        reading = _page_json(tab, CONNECTION_URL)
        scores = reading.get("avgScoreOsClass") or {}
        best = max(scores.items(), key=lambda item: float(item[1] or 0))[0] if isinstance(scores, dict) and scores else ""
        guess = best or str(reading.get("perfectOsMatch") or reading.get("os") or "")
        return {"system": str(guess)[:60]}
    except Exception as error:  # noqa: BLE001 - reported on the line
        return {"system": "", "error": str(error)[:200]}


def browser_site_check(page, args=None):
    """The outside address a site sees, any address a video call offers, and
    the identity, all read in the same tab a moment apart. Then the DNS
    servers, the IPv6 address and the connection's system, each best effort."""

    def work(tab):
        tab.goto(ECHO_URL, wait_until="domcontentloaded", timeout=NAV_TIMEOUT_MS)
        text = tab.evaluate("() => document.body ? document.body.innerText : ''")
        try:
            echo = json.loads(text)
        except ValueError:
            echo = {}
        reading = {
            "address": echo.get("ip") or "",
            "country": echo.get("country") or "",
            "addressTimezone": echo.get("timezone") or "",
            "webrtc": tab.evaluate(WEBRTC_SCRIPT),
            "identity": tab.evaluate(IDENTITY_SCRIPT, FONT_PROBES),
        }
        reading["dns"] = _dns_servers(tab)
        reading["ipv6"] = _ipv6(tab)
        reading["connection"] = _connection(tab)
        return reading

    return _in_new_tab(page, work)


def browser_open_page(page, args=None):
    """Opens one of `OPEN_PAGES` in a new tab of this browser and leaves it
    open for the person watching (part 22)."""
    name = (args or {}).get("page", "")
    url = OPEN_PAGES.get(name)
    if not url:
        return {"opened": False, "reason": "That page is not one the app opens."}
    tab = page.context.new_page()
    try:
        tab.goto(url, wait_until="domcontentloaded", timeout=NAV_TIMEOUT_MS)
    except Exception as error:  # noqa: BLE001 - the tab stays open either way
        return {"opened": True, "reason": str(error)[:200]}
    tab.bring_to_front()
    return {"opened": True, "reason": ""}


# The Emails task (workspace/tasks/Emails/01-emails-dashboard.md). Two reads
# in the account's own profile, each in a tab of its own:
#
# - `read_email` (part 2): the email the account is signed up with, read off
#   the network's own account page. Once a day per account, asked for by the
#   app; it never types, presses or changes anything there.
# - `mailbox_code` (part 9): the newest emailed code from one sender, read in
#   the mailbox's own web page, already signed in inside that profile (Tyler,
#   29 Nov 2026: "In the account's profile"). It never signs in: a mailbox
#   signed out says so, and a person signs in to it once in the profile's
#   browser window.

EMAIL_PAGES = {
    "reddit": "https://www.reddit.com/settings/account",
    "medium": "https://medium.com/me/settings/account",
    "x": "https://x.com/settings/email",
    "linkedin": "https://www.linkedin.com/mypreferences/d/manage-email-addresses",
    "youtube": "https://myaccount.google.com/personal-info",
}

# Pages a network sends a signed-out browser to instead of its settings.
# `myaccount.google.com/intro/…` is where Google sends a signed-out person who asks for an account page.
SIGN_IN_PAGES = re.compile(r"(/login|/signin|/sign-in|/i/flow/login|accounts\.google\.com|myaccount\.google\.com/intro|login\.live\.com|/uas/login|/m/signin)", re.I)

# A whole address: no masking dots or stars, which a page uses to hide one.
EMAIL_SHAPE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")

# Addresses a network shows on its own pages that are never the account's:
# its own help and no-reply addresses.
NOT_THE_ACCOUNT = re.compile(r"@([a-z0-9-]+\.)?(reddit|redditmail|medium|x|twitter|linkedin|google|youtube|gmail-noreply)\.com$", re.I)

# Every address the page holds, in page order: the values of email boxes
# first, then any element whose own text is an address and nothing else.
EMAIL_SCRIPT = """
() => {
  const found = []
  for (const input of document.querySelectorAll("input")) {
    const named = (input.type || "").toLowerCase() === "email" || /mail/i.test(input.name || "") || /mail/i.test(input.id || "")
    if (named && input.value) found.push(input.value)
  }
  const walker = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const text = (walker.currentNode.textContent || "").trim()
    if (text.length > 3 && text.length < 255 && text.includes("@")) found.push(text)
  }
  return found
}
"""


def email_from_candidates(candidates):
    """The first whole address among what a page showed that is not the
    network's own, or None. A masked one (t***@gmail.com) is not an answer."""
    for text in candidates or []:
        value = (text or "").strip().strip(".,;:()<>\"'")
        if EMAIL_SHAPE.fullmatch(value) and not NOT_THE_ACCOUNT.search(value):
            return value
    return None


def browser_read_email(page, args=None):
    """The email the account is signed up with, from its network's own page."""
    network = str((args or {}).get("network") or "")
    url = EMAIL_PAGES.get(network)
    if not url:
        return {"checked": False, "signedIn": False, "email": None, "reason": f"Content does not read emails on {network or 'that network'}."}

    def work(tab):
        tab.goto(url, wait_until="domcontentloaded", timeout=NAV_TIMEOUT_MS)
        try:
            tab.wait_for_load_state("networkidle", timeout=10_000)
        except Exception:  # noqa: BLE001 - a busy page still shows what it has
            pass
        if SIGN_IN_PAGES.search(tab.url or ""):
            return {"checked": True, "signedIn": False, "email": None, "reason": "The page asked to sign in."}
        email = email_from_candidates(tab.evaluate(EMAIL_SCRIPT))
        return {"checked": True, "signedIn": True, "email": email, "reason": "" if email else "The page showed no whole email address."}

    try:
        return _in_new_tab(page, work)
    except Exception as error:  # noqa: BLE001 - reported, never swallowed
        return {"checked": False, "signedIn": False, "email": None, "reason": str(error)[:300]}


INBOX_PAGES = {
    # The newest mail from the sender in the last hour, as Gmail's own search.
    "gmail": "https://mail.google.com/mail/u/0/#search/from%3A{sender}+newer_than%3A1h",
    "outlook": "https://outlook.live.com/mail/0/",
}

# How many times the mailbox is looked at, and the wait between, before the
# read gives up: about a minute and a half in all, inside the app's two-minute
# call.
MAILBOX_LOOKS = 5
MAILBOX_GAP_MS = 8_000

# A code sits right after words naming it: "Your verification code is 482913".
CODE_SHAPE = re.compile(r"(?:code|pin|verification|verify)\D{0,40}?(\d{6})(?!\d)", re.I)


def code_from_text(text, sender):
    """The first six-digit code named as a code on a line that mentions the
    sender, or in the text after it, or None. A number that is not called a
    code (a price, a date, a count) is never taken."""
    body = text or ""
    lines = body.splitlines()
    for index, line in enumerate(lines):
        if sender.lower() in line.lower():
            near = " ".join(lines[index:index + 12])
            match = CODE_SHAPE.search(near)
            if match:
                return match.group(1)
    match = CODE_SHAPE.search(body) if sender.lower() in body.lower() else None
    return match.group(1) if match else None


def signed_in_mailbox(title):
    """The address a mailbox page says it is signed in as, from its title:
    Gmail writes "Search results - name@gmail.com - Gmail"."""
    match = EMAIL_SHAPE.search(title or "")
    return match.group(0) if match else None


def browser_mailbox_code(page, args=None):
    """The newest emailed code from `sender`, read in the mailbox's own page."""
    args = args or {}
    inbox = str(args.get("inbox") or "")
    sender = str(args.get("sender") or "")
    template = INBOX_PAGES.get(inbox)
    if not template or not sender:
        return {"checked": False, "signedIn": False, "account": None, "code": None, "reason": "Content cannot read that mailbox."}

    def look(tab):
        tab.goto(template.format(sender=sender), wait_until="domcontentloaded", timeout=NAV_TIMEOUT_MS)
        tab.wait_for_timeout(6_000)
        if SIGN_IN_PAGES.search(tab.url or ""):
            return None, None, False
        account = signed_in_mailbox(tab.title())
        if inbox == "gmail":
            # Open the newest match, so the code in its body can be read.
            rows = tab.locator("tr.zA")
            if rows.count():
                rows.first.click()
                tab.wait_for_timeout(3_000)
        text = tab.evaluate("() => document.body ? document.body.innerText : ''")
        return account, code_from_text(text, sender), True

    def work(tab):
        # The email often lands a little after the network asks, so the
        # mailbox is looked at again, up to MAILBOX_LOOKS times.
        account, code, signed_in = None, None, True
        for attempt in range(MAILBOX_LOOKS):
            account, code, signed_in = look(tab)
            if code or not signed_in:
                break
            if attempt < MAILBOX_LOOKS - 1:
                tab.wait_for_timeout(MAILBOX_GAP_MS)
        if not signed_in:
            return {"checked": True, "signedIn": False, "account": None, "code": None, "reason": "The mailbox is signed out in this profile."}
        return {"checked": True, "signedIn": True, "account": account, "code": code, "reason": "" if code else f"No code from {sender} in the last hour."}

    try:
        return _in_new_tab(page, work)
    except Exception as error:  # noqa: BLE001 - reported, never swallowed
        return {"checked": False, "signedIn": False, "account": None, "code": None, "reason": str(error)[:300]}


# --- A texted code (Numbers task, part 4) -----------------------------------

# Words a page asking for a texted code shows, in the networks Content buys
# numbers for. A field is typed into only when the page also says one of these.
CODE_ASKED = re.compile(
    r"(confirmation code|security code|verification code|verify (your|this) (phone|number)|"
    r"enter (the )?(\d-digit |six-digit )?code|we (sent|texted) (a |the |you a )?(code|text)|"
    r"code (we|that we) (sent|texted)|sms code|code by sms|text message)",
    re.IGNORECASE,
)

# The field a code goes into: marked for one-time codes, or a short number box.
# Never a password or an email box.
CODE_FIELD_SCRIPT = r"""
() => {
  const seen = (el) => {
    const box = el.getBoundingClientRect()
    const style = getComputedStyle(el)
    return box.width > 0 && box.height > 0 && style.visibility !== 'hidden' && style.display !== 'none' && !el.disabled && !el.readOnly
  }
  const fields = Array.from(document.querySelectorAll('input')).filter(seen)
  const named = (el) => [el.name, el.id, el.getAttribute('aria-label'), el.placeholder].join(' ').toLowerCase()
  const pick = fields.find((el) => el.autocomplete === 'one-time-code')
    || fields.find((el) => ['text', 'tel', 'number', ''].includes(el.type) && /code|otp|verif|pin/.test(named(el)) && !/email|password|user|phone number|promo/.test(named(el)))
    || fields.find((el) => (el.inputMode === 'numeric' || el.type === 'tel' || el.type === 'number') && Number(el.maxLength) > 3 && Number(el.maxLength) <= 8)
  if (!pick) return null
  const mark = 'content-code-' + Math.random().toString(36).slice(2)
  pick.setAttribute('data-content-code', mark)
  return mark
}
"""


def code_is_asked(text):
    """Whether a page's words say it is waiting for a texted code."""
    return bool(CODE_ASKED.search(text or ""))


def _code_field(tab):
    """The field on this tab that takes a texted code, or None."""
    try:
        text = tab.evaluate("() => document.body ? document.body.innerText.slice(0, 20000) : ''")
    except Exception:  # noqa: BLE001 - a tab mid-navigation has no words yet
        return None
    if not code_is_asked(text):
        return None
    mark = tab.evaluate(CODE_FIELD_SCRIPT)
    if not mark:
        return None
    return tab.locator(f'[data-content-code="{mark}"]').first


def browser_enter_texted_code(page, args=None):
    """Types a texted code into the tab asking for it and presses Enter.

    Every open tab of this browser is looked at, newest first, because a
    sign-up often opens in a tab of its own. A field is typed into only when
    its page says it is waiting for a code. Nothing else is typed or pressed,
    and the code never appears in an answer or an error.
    """
    args = args or {}
    code = str(args.get("code") or "").strip()
    # X's emailed code has letters in it; every texted one is digits.
    if not re.fullmatch(r"[A-Za-z0-9]{4,8}", code):
        return {"typed": False, "reason": "The code must be 4 to 8 letters and digits."}
    tabs = [tab for tab in reversed(page.context.pages) if not tab.is_closed()]
    for tab in tabs:
        field = _code_field(tab)
        if field is None:
            continue
        human.click(field)
        human.type_text(field, code)
        human.pause_before_submit(tab)
        tab.keyboard.press("Enter")
        tab.wait_for_timeout(3_000)
        return {"typed": True, "reason": ""}
    return {"typed": False, "reason": "No page in this browser is asking for a code right now."}


ROUTINES = {
    "identity": browser_identity,
    "site_check": browser_site_check,
    "open_page": browser_open_page,
    "read_email": browser_read_email,
    "mailbox_code": browser_mailbox_code,
    "enter_texted_code": browser_enter_texted_code,
}
