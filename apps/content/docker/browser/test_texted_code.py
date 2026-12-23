"""Tests for typing a texted code (workspace/tasks/Numbers/01-texted-code-numbers.md,
part 4). Run from apps/content:

    python3 -m unittest discover -s docker/browser -p "test_*.py"

No browser is needed: these check which page counts as asking for a code,
and that a code goes only into a tab that asks for one. No real sign-up page
has been typed into yet, so the first real run is the proof.
"""

import os
import sys
import types
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.modules.setdefault("human", types.ModuleType("human"))

from routines import browser  # noqa: E402


class CodeAskedTest(unittest.TestCase):
    def test_the_networks_code_pages_count(self):
        for words in [
            "Enter confirmation code\nEnter the 6-digit code we sent to +1 415 555 0123",
            "We sent a code to your phone",
            "Enter the code we texted to you",
            "Verify your phone number",
            "Enter verification code",
            "Enter 6-digit code",
        ]:
            self.assertTrue(browser.code_is_asked(words), words)

    def test_other_pages_do_not(self):
        for words in ["Sign up\nEmail\nPassword", "Your feed", "Enter a promo code at checkout", ""]:
            self.assertFalse(browser.code_is_asked(words), words)


class _Field:
    pass


class _Tab:
    def __init__(self, words, has_field=True):
        self.words = words
        self.has_field = has_field
        self.pressed = []
        self.keyboard = types.SimpleNamespace(press=self.pressed.append)

    def is_closed(self):
        return False

    def evaluate(self, script):
        if "innerText" in script and "data-content-code" not in script:
            return self.words
        return "mark" if self.has_field else None

    def locator(self, _selector):
        return types.SimpleNamespace(first=_Field())

    def wait_for_timeout(self, _ms):
        pass


class EnterCodeTest(unittest.TestCase):
    def setUp(self):
        self.typed = []
        human = sys.modules["human"]
        human.click = lambda field: None
        human.type_text = lambda field, text: self.typed.append(text)
        human.pause_before_submit = lambda page: None
        browser.human = human

    def _page(self, *tabs):
        return types.SimpleNamespace(context=types.SimpleNamespace(pages=list(tabs)))

    def test_types_into_the_tab_asking_and_presses_enter(self):
        feed = _Tab("Your feed")
        signup = _Tab("Enter the 6-digit code we sent to your phone")
        result = browser.browser_enter_texted_code(self._page(signup, feed), {"code": "482913"})
        self.assertEqual(result, {"typed": True, "reason": ""})
        self.assertEqual(self.typed, ["482913"])
        self.assertEqual(signup.pressed, ["Enter"])
        self.assertEqual(feed.pressed, [])

    def test_types_nothing_when_no_page_asks(self):
        result = browser.browser_enter_texted_code(self._page(_Tab("Your feed")), {"code": "482913"})
        self.assertFalse(result["typed"])
        self.assertEqual(self.typed, [])

    def test_types_nothing_when_the_page_asks_but_has_no_code_field(self):
        result = browser.browser_enter_texted_code(self._page(_Tab("We sent a code", has_field=False)), {"code": "482913"})
        self.assertFalse(result["typed"])

    def test_refuses_anything_but_four_to_eight_letters_and_digits(self):
        # X emails letters and digits, so they pass; words, marks and long strings never do.
        for code in ("", "12", "48 913", "<b>1", "123456789"):
            result = browser.browser_enter_texted_code(self._page(_Tab("We sent a code")), {"code": code})
            self.assertFalse(result["typed"])
        self.assertEqual(self.typed, [])


if __name__ == "__main__":
    unittest.main()
