import type { LookNames } from './planet/look';
import type { Lang } from './text';

export const FILE = '.github/workflows/commit-planet.yml';
export const workflow = (look: LookNames, lang: Lang) => `name: Commit planet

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
          cat: ${look.cat}
          collar: ${look.collar}
          eyes: ${look.eyes}
${look.tail ? '' : '          tail: false\n'}${lang === 'en' ? '' : `          language: ${lang}\n`}`;

/** GitHub fills these pages in from the address. */
export const links = (user: string, yaml: string) => [
  `https://github.com/new?name=${user}&visibility=public`,
  `https://github.com/${user}/${user}/new/main?filename=${encodeURIComponent(FILE)}&value=${encodeURIComponent(yaml)}`,
  `https://github.com/${user}/${user}/actions/workflows/commit-planet.yml`,
];
