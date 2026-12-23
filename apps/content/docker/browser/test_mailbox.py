"""The mailbox routines against sample pages (Emails task 02, parts 12 to 25).

The two scripts that read a page are run over the samples by node and jsdom,
which the app already has for its own tests. Real Gmail and Outlook pages are
the only proof that the samples are still drawn the way theirs are.
"""

import glob
import json
import os
import shutil
import subprocess
import sys
import tempfile
import types
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
sys.modules.setdefault("human", types.ModuleType("human"))

from routines import browser, mailbox  # noqa: E402

# The workspace keeps jsdom in its own store, where node does not look by itself.
STORE = glob.glob(os.path.join(APP, "..", "..", "node_modules", ".pnpm", "jsdom@*", "node_modules"))
NODE_ENV = {**os.environ, "TZ": "America/New_York", "NODE_PATH": os.pathsep.join(STORE)}

RUN = """
const { JSDOM } = require('jsdom')
const [file, inbox] = process.argv.slice(1)
const dom = new JSDOM(require('fs').readFileSync(file, 'utf8'), { runScripts: 'outside-only' })
const out = dom.window.eval('(' + require('fs').readFileSync(0, 'utf8') + ')')(inbox)
process.stdout.write(JSON.stringify(out))
"""


def read_sample(name, inbox):
    answer = subprocess.run(
        ["node", "-e", RUN, os.path.join(HERE, "samples", name), inbox],
        input=mailbox.ROWS_SCRIPT, capture_output=True, text=True, cwd=APP, timeout=60, env=NODE_ENV,
    )
    if answer.returncode:
        raise AssertionError(answer.stderr)
    return json.loads(answer.stdout)


def has_jsdom():
    return bool(shutil.which("node")) and subprocess.run(["node", "-e", "require.resolve('jsdom')"], capture_output=True, cwd=APP, env=NODE_ENV).returncode == 0


@unittest.skipUnless(has_jsdom(), "needs node and jsdom")
class RowsTest(unittest.TestCase):
    def test_a_gmail_page(self):
        rows = read_sample("gmail-inbox.html", "gmail")
        self.assertEqual(len(rows), 3)
        self.assertEqual(rows[0], {
            "key": "18c0a1b2c3d4e5f6.18c0a1b2c3d4e5f7",
            "senderName": "Reddit",
            "senderAddress": "noreply@reddit.com",
            "subject": "Your Reddit verification code",
            "preview": "Your verification code is 482913. It works for ten minutes.",
            "unread": True,
            "receivedAt": "2026-12-22T20:45:00.000Z",
        })
        self.assertEqual([row["unread"] for row in rows], [True, True, False])

    def test_times_in_the_page_s_own_language(self):
        # The browser speaks its proxy's language, so these are what a mailbox shows there.
        page = """<html lang="%s"><body><table><tr class="zA"><td><span data-legacy-thread-id="18c0a1b2c3d4e5f6"></span>
            <span email="noreply@reddit.com" name="Reddit"></span></td><td><span title="%s"></span></td></tr></table></body></html>"""
        shown = {
            "de": "Di., 22. Dez. 2026, 15:45",
            "fr": "mar. 22 d\u00e9c. 2026, 15:45",
            "es": "mar, 22 dic 2026, 15:45",
            "pt-BR": "ter., 22 de dez. de 2026, 15:45",
            "pl": "wt., 22 gru 2026, 15:45",
            "ja": "2026\u5e7412\u670822\u65e5(\u706b) 15:45",
            "en-GB": "22/12/2026, 15:45",
            "en-US": "12/22/2026, 3:45 PM",
            "en": "Tue, Dec 22, 2026, 3:45\u202fPM",
        }

        for lang, title in shown.items():
            with tempfile.NamedTemporaryFile("w", suffix=".html", encoding="utf-8") as file:
                file.write(page % (lang, title))
                file.flush()
                self.assertEqual(read_sample(file.name, "gmail")[0]["receivedAt"], "2026-12-22T20:45:00.000Z", lang)
        with tempfile.NamedTemporaryFile("w", suffix=".html", encoding="utf-8") as file:
            file.write(page % ("es", "mar, 3 mar 2026, 15:45"))
            file.flush()
            self.assertEqual(read_sample(file.name, "gmail")[0]["receivedAt"], "2026-03-03T20:45:00.000Z")

    def test_an_outlook_page(self):
        rows = read_sample("outlook-inbox.html", "outlook")
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0]["senderAddress"], "security-noreply@linkedin.com")
        self.assertEqual(rows[0]["senderName"], "LinkedIn")
        self.assertEqual(rows[0]["subject"], "Here's your verification code 771204")
        self.assertEqual(rows[0]["preview"], "Use this code to sign in.")
        self.assertEqual(rows[0]["receivedAt"], "2026-12-22T17:10:00.000Z")
        self.assertEqual([row["unread"] for row in rows], [True, False])


class SameMailboxTest(unittest.TestCase):
    def test_gmail_dots_and_tags_are_one_mailbox(self):
        self.assertTrue(mailbox.same_mailbox("Sam.Lee+x@gmail.com", "samlee@googlemail.com"))
        self.assertFalse(mailbox.same_mailbox("sam.lee@outlook.com", "samlee@outlook.com"))


class LinkTest(unittest.TestCase):
    REDDIT = ["reddit.com", "redditmail.com"]

    def link(self, href, label="Verify email"):
        return mailbox.confirm_link([{"href": href, "label": label}], self.REDDIT)

    def test_a_wrapped_link_is_read_for_where_it_goes(self):
        self.assertEqual(self.link("https://www.google.com/url?q=https://www.reddit.com/verification/a&sa=D")[0], "https://www.reddit.com/verification/a")
        self.assertEqual(
            self.link("https://nam12.safelinks.protection.outlook.com/?url=https%3A%2F%2Fwww.reddit.com%2Fverify%2Fa&data=1")[0], "https://www.reddit.com/verify/a"
        )

    def test_a_link_off_the_domain_is_never_opened(self):
        for host in ("evil-reddit.com", "reddit.com.evil.example", "reddit.com@evil.example"):
            url, elsewhere = self.link("https://%s/verify" % host)
            self.assertIsNone(url, host)
        self.assertEqual(self.link("https://evil-reddit.com/verify")[1], "evil-reddit.com")

    def test_a_link_that_ends_an_account_is_never_the_confirm_link(self):
        self.assertEqual(self.link("https://www.reddit.com/account/delete/confirm"), (None, None))
        self.assertEqual(self.link("https://www.reddit.com/x", "Confirm deactivation"), (None, None))
        links = [{"href": "https://www.reddit.com/a", "label": "Verify and unsubscribe"}, {"href": "https://www.reddit.com/b", "label": "Verify email"}]
        self.assertEqual(mailbox.confirm_link(links, self.REDDIT)[0], "https://www.reddit.com/b")

    def test_only_https_and_only_a_confirm_link(self):
        self.assertEqual(self.link("http://www.reddit.com/verify"), (None, None))
        self.assertEqual(self.link("https://www.reddit.com/settings", "Settings"), (None, None))
        self.assertEqual(self.link("javascript:alert(1)"), (None, None))
        self.assertEqual(self.link("https://user:pass@www.reddit.com/verify"), (None, None))


class RecoveryTest(unittest.TestCase):
    def test_googles_page(self):
        text = "Security\nRecovery phone\n+1 415-555-0100\nRecovery email\nspare@example.com\nYour devices\n3 sessions"
        self.assertEqual(mailbox.recovery_from_text(text, "gmail"), {"email": "spare@example.com", "phone": "+1 415-555-0100", "hidden": False})

    def test_microsofts_page_leaves_out_the_mailbox_itself(self):
        text = "Ways to prove who you are\nsam@outlook.com\nspare@example.com\n+1 415 555 0100"
        self.assertEqual(mailbox.recovery_from_text(text, "outlook", "sam@outlook.com")["email"], "spare@example.com")

    def test_half_hidden_values_are_not_taken(self):
        found = mailbox.recovery_from_text("Email\nsp***@example.com\nText\n********21", "outlook")
        self.assertEqual(found, {"email": "", "phone": "", "hidden": True})


class Frame:
    def __init__(self, url, found):
        self.url, self.found = url, found

    def evaluate(self, script):
        return self.found

    def locator(self, selector):
        return types.SimpleNamespace(first="field")


class Tab:
    def __init__(self, title, url="https://accounts.google.com/x", found=None):
        self.words, self.url = title, url
        self.main_frame = Frame(url, found)

    def is_closed(self):
        return False

    def title(self):
        return self.words


BOX = {"frame": False, "box": True}


class TypeHereTest(unittest.TestCase):
    def setUp(self):
        self.typed = []
        self.was = (mailbox._screen_title, mailbox.human)
        mailbox.human = types.SimpleNamespace(type_text=lambda field, text: self.typed.append(text))

    def tearDown(self):
        mailbox._screen_title, mailbox.human = self.was

    def press(self, window, tabs, **args):
        mailbox._screen_title = lambda: window
        return mailbox.type_here(types.SimpleNamespace(context=types.SimpleNamespace(pages=tabs)), {"text": "s3cret", **args})

    def test_it_types_in_the_tab_in_front_only(self):
        other = Tab("Other", found=BOX)
        self.assertTrue(self.press("Sign up \u2014 Camoufox", [Tab("Sign up", found=BOX), other])["typed"])
        self.assertEqual(self.typed, ["s3cret"])
        self.assertEqual(self.press("Somewhere else \u2014 Camoufox", [other])["reason"], mailbox.CLICK_FIRST)
        self.assertEqual(self.press("", [other])["reason"], mailbox.CLICK_FIRST)
        self.assertEqual(len(self.typed), 1)

    def test_nothing_is_typed_with_no_box_picked(self):
        self.assertFalse(self.press("Sign up \u2014 Camoufox", [Tab("Sign up")])["typed"])
        self.assertFalse(self.press("Sign up \u2014 Camoufox", [Tab("Sign up", found={"frame": False, "box": False})])["typed"])

    def test_two_tabs_with_one_title_and_two_boxes_type_nothing(self):
        self.assertFalse(self.press("Sign up \u2014 Camoufox", [Tab("Sign up", found=BOX), Tab("Sign up", found=BOX)])["typed"])

    def test_a_password_goes_to_its_own_provider_only(self):
        tab = Tab("Sign up", url="https://google.com.evil.example/", found=BOX)
        answer = self.press("Sign up \u2014 Camoufox", [tab], domains=["google.com"])
        self.assertFalse(answer["typed"])
        self.assertTrue(self.press("Sign up \u2014 Camoufox", [Tab("Sign up", found=BOX)], domains=["google.com"])["typed"])

    def test_what_was_typed_never_comes_back_in_an_error(self):
        def broke(field, text):
            raise RuntimeError("could not type " + text)

        mailbox.human = types.SimpleNamespace(type_text=broke)
        self.assertNotIn("s3cret", json.dumps(self.press("Sign up \u2014 Camoufox", [Tab("Sign up", found=BOX)])))


class PagesTest(unittest.TestCase):
    def test_every_page_the_app_asks_for_is_https(self):
        for name, url in browser.OPEN_PAGES.items():
            self.assertTrue(url.startswith("https://"), name)


class SignedOutPages(unittest.TestCase):
    def test_knows_googles_signed_out_account_page_from_the_signed_in_one(self):
        # Read off the real site, signed out, on 22 Dec 2026.
        self.assertTrue(mailbox.SIGN_IN_PAGES.search("https://myaccount.google.com/intro/security"))
        self.assertFalse(mailbox.SIGN_IN_PAGES.search("https://myaccount.google.com/security"))


if __name__ == "__main__":
    unittest.main()
