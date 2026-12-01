"""Tests for IG Research's readers in routines/instagram.py. Run from apps/content:

    python3 -m unittest discover -s docker/browser -p "test_*.py"

No browser is needed. The answers below were written by hand on 30 Nov 2026
in the shape Instagram's web data is known to have, cut down to the fields
read. None was captured from Instagram: a real signed-in throwaway account
on the real site is the only proof the addresses answer this way. These
prove the reading and the refusals around it.
"""

import os
import sys
import types
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.modules.setdefault("human", types.ModuleType("human"))

from routines import instagram  # noqa: E402


def reel(code, **extra):
    media = {
        "code": code,
        "pk": "1",
        "media_type": 2,
        "product_type": "clips",
        "taken_at": 1_764_000_000,
        "play_count": 120_000,
        "like_count": 4_000,
        "comment_count": 90,
        "video_duration": 14.6,
        "caption": {"text": "Desk stretch you need\n#deskstretch #office"},
        "user": {"username": "deskfit", "full_name": "Desk Fit", "follower_count": 48_000},
        "image_versions2": {"candidates": [{"url": "https://scontent.cdninstagram.com/a.jpg"}]},
        "clips_metadata": {
            "music_info": {"music_asset_info": {"audio_cluster_id": "555", "title": "Calm Loop", "display_artist": "Lo Fi Co"}}
        },
    }
    media.update(extra)
    return media


def carousel(code):
    return {
        "code": code,
        "media_type": 8,
        "like_count": 900,
        "comment_count": 12,
        "caption": {"text": "5 posture fixes"},
        "user": {"username": "posturelab"},
        "carousel_media": [
            {"image_versions2": {"candidates": [{"url": "https://scontent.cdninstagram.com/1.jpg"}]}},
            {"image_versions2": {"candidates": [{"url": "https://scontent.cdninstagram.com/2.jpg"}]}},
        ],
    }


def photo(code):
    return {"code": code, "media_type": 1, "user": {"username": "someone"}}


def grid(*medias):
    return {"layout_content": {"medias": [{"media": media} for media in medias]}}


class FindTests(unittest.TestCase):
    def test_a_reel_becomes_a_find_with_its_sound(self):
        find = instagram.find_from_media(reel("Cabc12345"), 0)
        self.assertEqual(find["kind"], "reel")
        self.assertEqual(find["plays"], 120_000)
        self.assertEqual(find["durationSeconds"], 15)
        self.assertEqual(find["handle"], "deskfit")
        self.assertEqual(find["soundId"], "555")
        self.assertEqual(find["soundName"], "Calm Loop")
        self.assertFalse(find["soundOriginal"])

    def test_a_creators_own_audio_is_marked_original(self):
        media = reel("Cabc12345", clips_metadata={"original_sound_info": {"audio_asset_id": "77", "ig_artist": {"username": "deskfit"}}})
        find = instagram.find_from_media(media, 0)
        self.assertTrue(find["soundOriginal"])
        self.assertEqual(find["soundArtist"], "deskfit")

    def test_a_carousel_keeps_its_slides_and_has_no_plays(self):
        find = instagram.find_from_media(carousel("Cxyz12345"), 3)
        self.assertEqual(find["kind"], "carousel")
        self.assertEqual(find["slides"], ["https://scontent.cdninstagram.com/1.jpg", "https://scontent.cdninstagram.com/2.jpg"])
        self.assertIsNone(find["plays"])
        self.assertEqual(find["thumbnail"], "https://scontent.cdninstagram.com/1.jpg")
        self.assertEqual(find["position"], 3)

    def test_a_single_photo_is_skipped(self):
        self.assertIsNone(instagram.find_from_media(photo("Cpho12345"), 0))

    def test_hidden_counts_read_as_none_never_zero(self):
        find = instagram.find_from_media(reel("Cabc12345", like_and_view_counts_disabled=True), 0)
        self.assertIsNone(find["plays"])
        self.assertIsNone(find["likes"])

    def test_an_odd_code_is_refused(self):
        self.assertIsNone(instagram.find_from_media(reel("../../x"), 0))


class AnswerTests(unittest.TestCase):
    def test_a_keyword_search_reads_the_grid_and_counts_what_was_shown(self):
        answer = {"media_grid": {"sections": [grid(reel("Caaa11111"), photo("Cbbb11111")), grid(carousel("Cccc11111"))]}}
        finds, viewed = instagram.finds_from("word", answer, 30)
        self.assertEqual([find["code"] for find in finds], ["Caaa11111", "Cccc11111"])
        self.assertEqual(viewed, 3)

    def test_a_hashtag_reads_top_then_recent_each_post_once(self):
        answer = {"data": {"top": {"sections": [grid(reel("Caaa11111"))]}, "recent": {"sections": [grid(reel("Caaa11111"), reel("Cddd11111"))]}}}
        finds, viewed = instagram.finds_from("hashtag", answer, 30)
        self.assertEqual([find["code"] for find in finds], ["Caaa11111", "Cddd11111"])
        self.assertEqual(viewed, 2)

    def test_a_creator_reads_their_feed_up_to_the_most_asked(self):
        answer = {"items": [reel(f"Cfee1111{n}") for n in range(5)]}
        finds, _ = instagram.finds_from("creator", answer, 3)
        self.assertEqual(len(finds), 3)
        self.assertEqual([find["position"] for find in finds], [0, 1, 2])

    def test_comments_come_most_liked_first(self):
        answer = {
            "comments": [
                {"pk": 1, "text": "nice", "comment_like_count": 2, "user": {"username": "a"}},
                {"pk": 2, "text": "saved this", "comment_like_count": 40, "user": {"username": "b"}},
            ]
        }
        comments, off = instagram.comments_from(answer, 20)
        self.assertEqual([one["handle"] for one in comments], ["b", "a"])
        self.assertFalse(off)

    def test_comments_switched_off_say_so(self):
        comments, off = instagram.comments_from({"comments": [], "comments_disabled": True}, 20)
        self.assertEqual(comments, [])
        self.assertTrue(off)


class ShortcodeTests(unittest.TestCase):
    def test_a_shortcode_is_the_posts_number(self):
        # "B" is 1 and "BA" is 64 in Instagram's alphabet.
        self.assertEqual(instagram.shortcode_to_pk("B"), "1")
        self.assertEqual(instagram.shortcode_to_pk("BA"), "64")

    def test_a_code_outside_the_alphabet_is_refused(self):
        with self.assertRaises(ValueError):
            instagram.shortcode_to_pk("ab/c")


class StateTests(unittest.TestCase):
    def raw(self, **overrides):
        raw = {"host": "www.instagram.com", "path": "/", "text": "", "handle": "spare.reader"}
        raw.update(overrides)
        return instagram.judge(raw)

    def test_a_page_off_instagram_is_never_read_as_signed_out(self):
        self.assertFalse(self.raw(host="www.facebook.com", handle=None)["checked"])

    def test_signed_in(self):
        out = self.raw()
        self.assertEqual(out["handle"], "spare.reader")
        self.assertFalse(out["blocked"])

    def test_the_login_page_is_signed_out(self):
        out = self.raw(path="/accounts/login/", handle=None)
        self.assertTrue(out["checked"])
        self.assertIsNone(out["handle"])

    def test_a_challenge_stops_it(self):
        out = self.raw(path="/challenge/123/")
        self.assertTrue(out["blocked"])
        self.assertIn("confirm", out["reason"])

    def test_please_wait_stops_it(self):
        self.assertTrue(self.raw(text="Please wait a few minutes before you try again.")["blocked"])


class PathTests(unittest.TestCase):
    def test_each_kind_has_its_address_with_the_value_quoted(self):
        self.assertIn("query=meal%20prep", instagram.search_path("word", "meal prep"))
        self.assertIn("tag_name=mealprep", instagram.search_path("hashtag", "mealprep"))
        self.assertIn("/feed/user/deskfit/username/", instagram.search_path("creator", "deskfit"))


if __name__ == "__main__":
    unittest.main()
