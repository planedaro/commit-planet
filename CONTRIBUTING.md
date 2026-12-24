# Contributing

Bug reports, new colours and translations are welcome. For anything bigger, such as another animal, please open an issue first.

## Run it on your computer

You need Node 20 or newer and Python 3.13. Blender's package needs exactly this Python version and takes about 1 GB.

```bash
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
npm run sample                     # made-up data, no token needed. Add -- --asleep to see it sleep
npm run draw -- --cat ginger       # about four minutes on four cores
npm run svg                        # out/planet.svg, open it in a browser
npm test
```

For a quick draft, add `--scale 1 --samples 24 --quality 0.6` to the draw command. With a token, `GITHUB_TOKEN=... node fetch.mjs <login>` reads a real calendar.

## What is where

| Place | What is in it |
| --- | --- |
| `action.yml` | the inputs and the steps |
| `src/settings.mjs` | every setting: its default and how it is checked |
| `src/check-repo.mjs` | makes sure nothing in the user's repository would be overwritten |
| `src/data.mjs`, `src/text.mjs` | the calendar as numbers, the README block, the words in each language |
| `fetch.mjs`, `readme.mjs`, `sample.mjs` | read the calendar, write the README, make up a calendar |
| `render/themes.json` | every colour of every look |
| `render/shape.py` | the shape of the head, islands and rivers, the camera, the orbits (plain numpy) |
| `render/build.py`, `render/parts.py` | meshes, hair and materials; fur, ears, face, collar, tail, tree |
| `render/draw.py`, `render/svg.py` | light and layers; glow, packing and animation |
| `scripts/` | install, draw, publish the picture, commit |

## Add a colour

1. Copy a look in `render/themes.json` and change its colours. All looks of a kind have the same entries.
2. Name it in `action.yml`, `README.md` and `examples/commit-planet.yml`. A test reminds you of what is missing.
3. Draw it and put the picture in your pull request.

## Add a language

Copy an entry in `src/text.mjs`, translate it, and name it in `action.yml` and `README.md`.

## Rules

- The same data always gives the same planet. Randomness comes from generators with a fixed seed.
- The SVG loads nothing from outside and has no scripts. GitHub would block both.
- The cat is an original design. GitHub's logo and the Octocat stay out of it.
- By contributing you agree that your work is published under GPL-3.0-or-later.
