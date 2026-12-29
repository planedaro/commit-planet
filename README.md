<div align="center">

<img src="docs/planet.svg" alt="A furry cat planet with a tree on its head. The contribution graph is its collar" width="720">

# Commit Planet

Your GitHub contributions as a furry cat planet, on your profile, redrawn every night.

**[Meet your cat](https://planedaro.github.io/commit-planet/)**: type your user name, pick the colours and copy the finished file.

</div>

## Set it up

You need a profile repository: a public repository with the same name as your user name. There is no server, no account and no key.

1. In that repository, create `.github/workflows/commit-planet.yml`:

   ```yaml
   name: Commit planet

   on:
     schedule:
       - cron: "40 3 * * *" # every night, in UTC
     workflow_dispatch:

   permissions:
     contents: write

   jobs:
     planet:
       runs-on: ubuntu-latest
       timeout-minutes: 30
       steps:
         - uses: actions/checkout@v7
         - uses: planedaro/commit-planet@v1
           with:
             cat: midnight
             collar: green
             eyes: mint
   ```

2. In your README, put these two lines where the planet should appear. Without them it goes to the end.

   ```html
   <!-- PLANET:START -->
   <!-- PLANET:END -->
   ```

3. Open the **Actions** tab, choose **Commit planet** and press **Run workflow**. About five minutes later the planet is on your profile.

## What you see

- **The collar** is your contribution graph of the last 53 weeks: one cube per day, taller and brighter on busy days, in GitHub's own levels. Today is the white cube at the front.
- **The tree** grows a leafy twig for every active day of the same 53 weeks. A new account starts with a sapling and a few buds.
- **Butterflies**: one for every streak of five or more days in those weeks, up to eight.
- **Fireflies**: the more you contributed in the last seven days, the more of them.
- **Satellites**: one for each of your top three repositories of the last 12 months.
- **Sleep**: after three full days without a contribution the cat closes its eyes and snores. Your next commit wakes it.

## Make it yours

<img src="docs/looks.webp" alt="Nine cats: midnight, ginger and cream, with green, blue and purple collars and mint, blue and amber eyes" width="100%">

Everything is optional and goes under `with:`.

| Setting | Values | Default |
| --- | --- | --- |
| `cat` | `midnight`, `ginger`, `cream` | `midnight` |
| `collar` | `green`, `blue`, `purple` | `green` |
| `eyes` | `mint`, `blue`, `amber` | `mint` |
| `tail` | `true`, `false` | `true` |
| `language` | `en`, `tr`: the caption and the text for screen readers | `en` |
| `caption` | `true`, `false`: the numbers under the picture | `true` |
| `link` | the address a click on the picture opens | this page |
| `user` | whose contributions to draw | the owner of the repository |
| `readme` | the file to write the picture into | `README.md` |
| `data-file` | where the numbers behind the picture are kept | `commit-planet.json` |
| `image-branch` | a branch for the picture alone, replaced on every run | `planet` |
| `publish` | `false` only draws. The output `image` holds the path of the picture, and nothing is pushed | `true` |
| `github-token` | the token that reads the contributions. It is used for nothing else | the built-in token |

## Good to know

- **It is free** in public repositories. A run takes about five minutes. In a private repository those minutes count towards your plan.
- **Private contributions** are counted if you turned on *Private contributions* in your profile's contribution settings. The names of private repositories are never written anywhere.
- **Each night adds one commit** by `github-actions[bot]` to your repository, with the README and the data file. The picture lives on its own branch, which always has one commit, so your repository does not grow.
- **If the planet stops changing**, open the Actions tab. GitHub switches off scheduled workflows in public repositories after 60 days without activity, and one click there switches them on again.
- **Reduced motion** is respected: for people who ask their system for less motion, the planet stands still.
- To remove it, delete the workflow file, the block in your README, the data file and the `planet` branch.

## How it works

The Action reads your contribution calendar from GitHub's API and models the planet in [Blender](https://www.blender.org/), which runs as a Python package. It renders the planet in layers and packs them into one transparent SVG. All motion is CSS, because GitHub shows SVG files as images: animations run there, scripts do not. Everything is built from code, with no downloaded models, textures or fonts.

Want to try it on your own computer or add a colour? See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[GPL-3.0-or-later](LICENSE), © The Planedaro Authors. The code uses Blender's Python API, which is GPL as well. The license covers this code, not your planet: the pictures it draws for you are yours, and using the Action does not change the license of your repository.

The cat is an original design. This project is not affiliated with or endorsed by GitHub.
