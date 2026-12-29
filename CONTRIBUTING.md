# Contributing

Bug reports, new colours and translations are welcome. For anything bigger, such as another animal, please open an issue first.

## Run it on your computer

You need Node 22.18 or newer and Python 3.13. Blender's package needs exactly this Python version and takes about 1 GB.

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
| `site/` | the page where people try their planet, see below |

## The page

[planedaro.github.io/commit-planet](https://planedaro.github.io/commit-planet/) lives in `site/`. It takes the colours from `render/themes.json` and the counting from `src/data.mjs`, so it agrees with the picture.

```bash
cd site
npm install
npm run dev       # serves the page; a reload picks up changes in src/
npm run check     # types and formatting
```

The numbers come from [github-contributions-api](https://github.com/grubersjoe/github-contributions-api), because GitHub's own API needs a token. `site/model-tools/` makes the light model for the browser out of the Blender planet, one per cat:

```bash
python model-tools/export.py --cat ginger --out out/ginger
npm install --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions
node model-tools/pack.mjs out/ginger static/model/ginger
```

## Add a colour

1. Copy a look in `render/themes.json` and change its colours. All looks of a kind have the same entries.
2. Name it in `action.yml`, `README.md` and `examples/commit-planet.yml`. A test reminds you of what is missing.
3. For a cat, make its model for the page (see above). Name every new colour in `site/src/text.ts`.
4. Draw it and put the picture in your pull request.

## Add a language

Copy an entry in `src/text.mjs`, translate it, and name it in `action.yml` and `README.md`.

## Rules

- The same data always gives the same planet. Randomness comes from generators with a fixed seed.
- The SVG loads nothing from outside and has no scripts. GitHub would block both.
- The cat is an original design. GitHub's logo and the Octocat stay out of it.
- By contributing you agree that your work is published under GPL-3.0-or-later.
