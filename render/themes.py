"""The colours of the planet. Every look lives in themes.json; `use` picks one cat, one collar and one pair of eyes.

The other modules read the chosen colours from `look`, for example look["cat"]["fur"].
"""

import json
from pathlib import Path

THEMES = json.loads(Path(__file__).with_name("themes.json").read_text(encoding="utf-8"))
DEFAULT = {part: next(iter(names)) for part, names in THEMES.items()}  # the first of each kind
look = {}


def use(**names):
    """use(cat="ginger", collar="blue") changes the look; whatever is not named goes back to its default."""
    for part, default in DEFAULT.items():
        look[part] = THEMES[part][names.get(part) or default]


use()
