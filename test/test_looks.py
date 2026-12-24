"""Every look: complete colours, and the choice reaches both the drawing and the SVG around it."""

import json
import re
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np
from PIL import Image

sys.path[:0] = [str(Path(__file__).parents[1] / "render"), str(Path(__file__).parent)]
import draw
import svg
import themes
from test_svg import ART, LAYOUT

PLANET = {
    "today": "2026-01-05",
    "stats": {"asleep": False, "streaks5": 1, "last7": 9},
    "repos": [{}],
    "years": [{"year": 2026, "days": [[5, 2]] * 5}],
}


def render(*options):
    with tempfile.TemporaryDirectory() as d:
        Path(d, "p.json").write_text(json.dumps(PLANET))
        small = ["--scale", "0.5", "--samples", "2", "--quality", "0.05", "--only", "base,tree,tail"]
        draw.main(["--data", f"{d}/p.json", "--out", d, *small, *options])
        pictures = {f.stem: np.asarray(Image.open(f).convert("RGBA")).astype(int) for f in Path(d).glob("*.png")}
        return pictures, json.loads(Path(d, "layout.json").read_text())


class Themes(unittest.TestCase):
    def tearDown(self):
        themes.use()

    def test_every_look_has_every_colour(self):
        for names in themes.THEMES.values():
            shapes = [{k: len(v) if isinstance(v, list) else 1 for k, v in look.items()} for look in names.values()]
            self.assertTrue(all(s == shapes[0] for s in shapes))
            for value in (v for look in names.values() for v in look.values()):
                for colour in [value] if isinstance(value, str) else value:
                    if isinstance(colour, str):
                        self.assertRegex(colour, r"^#[0-9a-f]{6}$")
                    else:
                        self.assertTrue(0 <= colour <= 1)

    def test_what_is_not_named_goes_back_to_the_default(self):
        themes.use(cat="cream", collar="blue")
        themes.use(eyes="amber")
        self.assertIs(themes.look["cat"], themes.THEMES["cat"]["midnight"])
        self.assertIs(themes.look["collar"], themes.THEMES["collar"]["green"])


class Drawing(unittest.TestCase):
    def tearDown(self):
        themes.use()

    def test_the_colours_change_and_nothing_else_does(self):
        plain, lay = render()
        dressed, lay2 = render("--cat", "ginger", "--collar", "purple")
        self.assertEqual(lay2.pop("look"), {"cat": "ginger", "collar": "purple", "eyes": "mint"})
        lay.pop("look")
        self.assertEqual(lay, lay2)
        head = (slice(125, 160), slice(190, 260))  # the forehead, at half size
        red, _, blue = dressed["base"][head][..., :3].mean((0, 1))
        self.assertGreater(red, blue * 1.5)
        red, _, blue = plain["base"][head][..., :3].mean((0, 1))
        self.assertLess(red, blue)

    def test_without_a_tail_the_rest_stays(self):
        with_tail, _ = render()
        without, lay = render("--tail", "false")
        self.assertIsNone(lay["tail"])
        self.assertEqual(set(without), {"base", "tree"})
        np.testing.assert_array_equal(with_tail["tree"][..., 3], without["tree"][..., 3])


class Svg(unittest.TestCase):
    def tearDown(self):
        themes.use()

    def build(self, asleep=False, **changes):
        planet = {**PLANET, "stats": {**PLANET["stats"], "asleep": asleep}}
        return svg.build(planet, {**LAYOUT, **changes}, ART)

    def test_the_glow_around_the_planet_follows_the_collar(self):
        for name, collar in themes.THEMES["collar"].items():
            for asleep in (False, True):
                text = self.build(asleep, look={"collar": name})
                shown = [*collar["air"], collar["halo"], collar["wing"], *([collar["snore"]] if asleep else [])]
                for colour in shown:
                    self.assertIn(colour, text)
                others = {c for n, o in themes.THEMES["collar"].items() if n != name for c in o["air"]}
                self.assertFalse(others & set(re.findall(r"#[0-9a-f]{6}", text)))

    def test_no_tail_leaves_no_trace(self):
        self.assertIn('class="tail"', self.build())
        self.assertNotIn("tail", self.build(tail=None))


if __name__ == "__main__":
    unittest.main()
