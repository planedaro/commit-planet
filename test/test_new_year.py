"""The tree and the collar look at the same 53 weeks, so nothing falls off on 1 January."""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1] / "render"))
import shape


def planet(today, years):
    return {"today": today, "years": [{"year": y, "days": days} for y, days in years.items()]}


class NewYear(unittest.TestCase):
    def test_the_tree_keeps_its_twigs_on_new_year_day(self):
        december = [[0, 0]] * 335 + [[4, 2]] * 30
        days = shape.active_days(planet("2027-01-01", {2026: december, 2027: [[0, 0]]}))
        self.assertEqual(len(days), 30)
        self.assertEqual((str(days[0][0]), str(days[-1][0])), ("2026-12-02", "2026-12-31"))

    def test_tree_and_collar_show_the_same_days(self):
        for today, n in (("2027-01-01", 1), ("2027-01-02", 2), ("2027-01-03", 3), ("2027-07-14", 195)):
            p = planet(today, {2025: [[1, 1]] * 365, 2026: [[1, 1]] * 365, 2027: [[1, 1]] * n})
            collar = [d for d in shape.recent_days(p) if d[2] > 0]
            self.assertEqual(len(shape.active_days(p)), len(collar), today)


if __name__ == "__main__":
    unittest.main()
