"""Tests for the Emails task's two browser reads (workspace/tasks/Emails/
01-emails-dashboard.md, parts 2 and 9). Run from apps/content:

    python3 -m unittest discover -s docker/browser -p "test_*.py"

No browser is needed: these check how an address and a code are picked out
of what a page shows. No real page has been read through them yet, so the
first real run is the proof.
"""

import os
import sys
import types
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.modules.setdefault("human", types.ModuleType("human"))

from routines import browser  # noqa: E402


class ReadEmailTest(unittest.TestCase):
    def test_the_accounts_own_address_is_taken(self):
        self.assertEqual(browser.email_from_candidates(["Email address", "sam.lee@gmail.com"]), "sam.lee@gmail.com")

    def test_the_networks_own_addresses_are_skipped(self):
        self.assertEqual(
            browser.email_from_candidates(["Write to support@reddit.com", "noreply@redditmail.com", "me@example.org"]),
            "me@example.org",
        )

    def test_a_masked_address_is_not_an_answer(self):
        self.assertIsNone(browser.email_from_candidates(["t***@gmail.com", "s•••@outlook.com"]))

    def test_an_address_inside_a_sentence_is_not_taken(self):
        self.assertIsNone(browser.email_from_candidates(["We sent a link to sam@gmail.com, check your inbox"]))

    def test_trailing_punctuation_is_let_go(self):
        self.assertEqual(browser.email_from_candidates(["(sam@proton.me)."]), "sam@proton.me")

    def test_every_network_has_a_page(self):
        self.assertEqual(set(browser.EMAIL_PAGES), {"reddit", "medium", "x", "linkedin", "youtube"})


class MailboxCodeTest(unittest.TestCase):
    def test_linkedins_code_is_read_beside_its_name(self):
        text = "Inbox\nLinkedIn\nHere's your verification code 482913\n10:42"
        self.assertEqual(browser.code_from_text(text, "linkedin"), "482913")

    def test_a_number_not_called_a_code_is_never_taken(self):
        self.assertIsNone(browser.code_from_text("LinkedIn\nYou appeared in 123456 searches", "linkedin"))

    def test_another_senders_code_is_not_taken(self):
        self.assertIsNone(browser.code_from_text("Bank\nYour code is 555111", "linkedin"))

    def test_a_longer_number_is_not_cut_to_six(self):
        self.assertIsNone(browser.code_from_text("LinkedIn\nverification code 12345678", "linkedin"))

    def test_the_title_names_the_signed_in_mailbox(self):
        self.assertEqual(browser.signed_in_mailbox("Search results - sam.lee@gmail.com - Gmail"), "sam.lee@gmail.com")
        self.assertIsNone(browser.signed_in_mailbox("Gmail"))


class FakeTab:
    """A tab whose page text changes with each look, as an inbox does when mail arrives."""

    def __init__(self, texts, url="https://mail.google.com/mail/u/0/#search"):
        self.texts = list(texts)
        self.url = url
        self.looks = 0

    def goto(self, *args, **kwargs):
        self.looks += 1

    def wait_for_timeout(self, ms):
        pass

    def title(self):
        return "Search results - sam.lee@gmail.com - Gmail"

    def locator(self, selector):
        return types.SimpleNamespace(count=lambda: 0)

    def evaluate(self, script):
        return self.texts.pop(0) if self.texts else ""

    def close(self):
        pass


def fake_page(tab):
    return types.SimpleNamespace(context=types.SimpleNamespace(new_page=lambda: tab))


class MailboxLooksAgainTest(unittest.TestCase):
    def test_a_code_that_lands_late_is_still_read(self):
        tab = FakeTab(["Inbox", "Inbox", "LinkedIn\nYour verification code is 482913"])
        answer = browser.browser_mailbox_code(fake_page(tab), {"inbox": "gmail", "sender": "linkedin"})
        self.assertEqual(answer["code"], "482913")
        self.assertEqual(answer["account"], "sam.lee@gmail.com")
        self.assertEqual(tab.looks, 3)

    def test_it_gives_up_after_its_looks(self):
        tab = FakeTab([])
        answer = browser.browser_mailbox_code(fake_page(tab), {"inbox": "gmail", "sender": "linkedin"})
        self.assertIsNone(answer["code"])
        self.assertEqual(tab.looks, browser.MAILBOX_LOOKS)
        self.assertEqual(answer["reason"], "No code from linkedin in the last hour.")

    def test_a_signed_out_mailbox_is_said_at_once(self):
        tab = FakeTab([], url="https://accounts.google.com/v3/signin/identifier")
        answer = browser.browser_mailbox_code(fake_page(tab), {"inbox": "gmail", "sender": "linkedin"})
        self.assertFalse(answer["signedIn"])
        self.assertEqual(tab.looks, 1)


if __name__ == "__main__":
    unittest.main()
