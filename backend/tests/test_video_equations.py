import unittest

from app.video_workbench.utils import extract_mentions


class VideoEquationsTest(unittest.TestCase):
    def test_real_mentions_are_preserved_around_math(self):
        body = (r"@student check ⁅\matrix(a&b @alice&d)⁆ and ⁅⁅\eqarray(x=y @bob=z)⁆⁆ "
                r"\(\text{@carol}\) \[\text{@dave}\] @teacher")
        self.assertEqual(extract_mentions(body), ["student", "teacher"])
        self.assertEqual(extract_mentions("price $10 @bob, ⁅unfinished @alice"), ["bob", "alice"])
