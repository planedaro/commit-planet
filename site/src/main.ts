import { isName, loadPlanet, Problem, samplePlanet } from './data';
import { THEMES, type LookNames } from './planet/look';
import type { Planet } from './planet/types';
import { createPlanetView, type PlanetView, type Frame, type Pointed } from './planet/view';
import { FILE, links, workflow } from './setup';
import { TEXT, type Lang } from './text';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const KEY = 'commit-planet-try';
const saved = (() => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}');
  } catch {
    return {};
  }
})();
let lang: Lang = saved.lang in TEXT ? saved.lang : navigator.language.startsWith('tr') ? 'tr' : 'en';
const pick = <K extends keyof typeof THEMES>(k: K) =>
  saved.look?.[k] in THEMES[k] ? saved.look[k] : Object.keys(THEMES[k])[0];
let look = {
  cat: pick('cat'),
  collar: pick('collar'),
  eyes: pick('eyes'),
  tail: saved.look?.tail !== false,
} as LookNames;
/** ?user= in the address wins, so a planet can be shared as a link. */
const asked = new URLSearchParams(location.search).get('user') ?? saved.user ?? '';
let user = isName(asked) ? asked : '';
let planet: Planet = samplePlanet('octocat');
/** false while the made-up cat of the first visit is on the stage */
let real = false;
const stage = $('stage'),
  input = $<HTMLInputElement>('user'),
  tip = $('tip');
const t = () => TEXT[lang];
const keep = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ lang, look, user }));
  } catch {
    /* private mode */
  }
};
const el = (tag: string, text = '', props: Record<string, string> = {}) => {
  const e = document.createElement(tag);
  e.textContent = text;
  for (const [k, v] of Object.entries(props)) e.setAttribute(k, v);
  return e;
};

/* ---------- words ---------- */
let problem: Problem['kind'] | '' = '';
function words() {
  document.documentElement.lang = lang;
  document
    .querySelectorAll<HTMLElement>('[data-t]')
    .forEach((e) => (e.textContent = (t() as unknown as Record<string, string>)[e.dataset.t!]));
  document
    .querySelectorAll<HTMLElement>('[data-label]')
    .forEach((e) => e.setAttribute('aria-label', (t() as unknown as Record<string, string>)[e.dataset.label!]));
  document
    .querySelectorAll<HTMLElement>('[data-lang]')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
  document.querySelector('.wait')!.textContent = stage.dataset.state === 'failed' ? t().failed : t().loading;
  $('error').textContent = problem && t()[problem];
  title();
  facts();
  looks();
  setup();
}
function facts() {
  const s = planet.stats,
    n = (x: number) => x.toLocaleString(lang);
  const said = !real
    ? t().sample
    : t().facts(planet.user, n(s.recent!.total), n(s.recent!.activeDays), n(s.longestStreak));
  $('facts').replaceChildren(
    ...said.map((one) => {
      const line = el('span');
      line.append(...one.split('*').map((p, i) => (i % 2 ? el('b', p) : new Text(p))), ' ');
      return line;
    }),
  );
}

/* ---------- the title: it always fills the window, and the letters near the pointer stretch ---------- */
const big = $('big');
let letters: HTMLElement[] = [],
  base: number[] = [],
  near: number[] = [];
const wide = (e: HTMLElement, w: number) => (e.style.fontVariationSettings = `"wdth" ${w.toFixed(1)}`);
function title() {
  if (big.dataset.text === t().brand) return;
  big.dataset.text = t().brand;
  big.setAttribute('aria-label', t().brand);
  const lines = t()
    .brand.split(' ')
    .map((word) => {
      const line = el('span', '', { 'aria-hidden': 'true', class: 'word' });
      line.append(...[...word].map((c) => el('span', c)));
      return line;
    });
  big.replaceChildren(...lines);
  letters = [...big.querySelectorAll<HTMLElement>('.word > span')];
  letters.forEach((l, i) => l.style.setProperty('--i', String(i)));
  fit();
}
/** Every word gets the same width whatever its length: its letters narrow or widen to fill it.
 * On a wide window the tree stands in the gap between the two words. */
function fit() {
  const tall = innerWidth < innerHeight,
    room = tall ? big.clientWidth : big.clientWidth * 0.42;
  let size = tall ? Math.min(innerWidth * 0.24, innerHeight * 0.125) : Math.min(innerHeight * 0.32, innerWidth * 0.17);
  big.style.fontSize = `${size}px`;
  const words = [...big.children] as HTMLElement[];
  const long = (word: HTMLElement, w: number) => {
    ([...word.children] as HTMLElement[]).forEach((l) => wide(l, w));
    return word.getBoundingClientRect().width;
  };
  const most = Math.max(...words.map((w) => long(w, tall ? 58 : 64)));
  if (most > room) {
    size *= room / most;
    big.style.fontSize = `${size}px`;
  }
  base = [];
  for (const word of words) {
    let lo = 50,
      hi = 150;
    for (let i = 0; i < 9; i++) {
      const mid = (lo + hi) / 2;
      if (long(word, mid) > room) hi = mid;
      else lo = mid;
    }
    long(word, lo);
    base.push(...[...word.children].map(() => lo));
  }
  near = [...base];
}
let px = -1,
  py = -1,
  moving = false;
/** The width of a word stays the same: letters near the pointer take it from the others. */
function stretch() {
  let still = true,
    i = 0;
  for (const word of big.children) {
    const own = letters.slice(i, i + word.children.length);
    const pull = own.map((l) => {
      if (px < 0) return 0.2;
      const b = l.getBoundingClientRect(),
        d = Math.hypot(px - (b.left + b.width / 2), (py - (b.top + b.height / 2)) * 0.7) / (innerWidth * 0.09);
      return 0.2 + Math.exp(-d * d);
    });
    const all = pull.reduce((x, y) => x + y, 0),
      spare = (base[i] - 50) * own.length;
    own.forEach((l, k) => {
      const to = Math.min(150, 50 + (spare * pull[k]) / all),
        at = i + k;
      near[at] += (to - near[at]) * 0.14;
      if (Math.abs(to - near[at]) > 0.3) still = false;
      wide(l, near[at]);
    });
    i += own.length;
  }
  moving = !still && at < 1;
  if (moving) requestAnimationFrame(stretch);
}
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (!calm) {
  addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch' || at > 0.5) return;
      px = e.clientX;
      py = e.clientY;
      if (!moving) {
        moving = true;
        requestAnimationFrame(stretch);
      }
    },
    { passive: true },
  );
  document.documentElement.addEventListener('pointerleave', () => {
    px = -1;
    if (!moving) {
      moving = true;
      requestAnimationFrame(stretch);
    }
  });
}
let width = innerWidth;
addEventListener('resize', () => {
  if (innerWidth !== width || innerWidth > innerHeight) {
    width = innerWidth;
    fit();
  }
});
document.fonts.load('900 100px Anybody', 'Ag').then(fit, () => {});
const DOT = {
  cat: (v: { fur_light: string; muzzle: string }) => `linear-gradient(135deg,${v.fur_light} 55%,${v.muzzle} 56%)`,
  collar: (v: { levels: string[] }) => v.levels[4],
  eyes: (v: { iris: string; bright: string }) => `radial-gradient(circle,#0a0c0f 26%,${v.iris} 30%,${v.bright})`,
};
function looks() {
  const focus = document.activeElement?.id;
  const sets = (['cat', 'collar', 'eyes'] as const).map((k) => {
    const f = el('fieldset'),
      sw = el('div', '', { class: 'sw' });
    f.append(el('legend', t()[k]), sw);
    for (const [name, v] of Object.entries(THEMES[k])) {
      const l = el('label', '', { title: t().names[name] }),
        i = el('input', '', {
          type: 'radio',
          name: k,
          id: `${k}-${name}`,
          'aria-label': t().names[name],
        }) as HTMLInputElement;
      i.checked = look[k] === name;
      i.addEventListener('change', () => {
        const b = l.getBoundingClientRect();
        from = [b.left + b.width / 2, b.top + b.height / 2];
        look = { ...look, [k]: name };
        changed();
      });
      const dot = el('i');
      dot.style.setProperty('--c', (DOT[k] as (v: unknown) => string)(v));
      l.append(i, dot);
      sw.append(l);
    }
    return f;
  });
  const f = el('fieldset'),
    l = el('label', '', { class: 'tail' }),
    i = el('input', '', { type: 'checkbox', role: 'switch', id: 'tail', 'aria-label': t().tail }) as HTMLInputElement;
  i.checked = look.tail;
  i.addEventListener('change', () => {
    look = { ...look, tail: i.checked };
    changed();
  });
  l.append(i);
  f.append(el('legend', t().tail), l);
  $('looks').replaceChildren(...sets, f);
  if (focus) $(focus)?.focus();
}
/** The file itself, folded into the second step for people who would rather add it by hand. */
let opened = innerWidth > 760;
const SWATCH = {
  cat: () => DOT.cat(THEMES.cat[look.cat]),
  collar: () => DOT.collar(THEMES.collar[look.collar]),
  eyes: () => DOT.eyes(THEMES.eyes[look.eyes]),
};
function file(yaml: string) {
  const box = el('details', '', { class: 'file' }) as HTMLDetailsElement,
    copy = el('button', t().copy, { id: 'copy', type: 'button' });
  const pre = el('pre', '', { id: 'yaml', tabindex: '0' });
  // two columns: when it runs, and what it does; the colours picked above stand out with their swatch
  const cut = yaml.indexOf('jobs:');
  pre.append(
    ...[yaml.slice(0, cut), yaml.slice(cut)].map((part) => {
      const column = el('code');
      for (const line of part.trimEnd().split('\n')) {
        const [, lead, key, value, note] = /^(\s*(?:- )?)([\w-]+:)?(.*?)( #.*)?$/.exec(line)!;
        const row = el('span', '', { class: 'row' });
        row.append(lead);
        if (/^ {10}\w/.test(line)) {
          const mark = el('mark', `${key}${value}`),
            set = key.slice(0, -1);
          if (set in DOT) {
            const dot = el('i');
            dot.style.background = SWATCH[set as keyof typeof SWATCH]();
            mark.append(dot);
          }
          row.append(mark);
        } else row.append(el('b', key ?? ''), value, el('em', note ?? ''));
        column.append(row, '\n');
      }
      return column;
    }),
  );
  box.open = opened;
  box.addEventListener('toggle', () => {
    opened = box.open;
  });
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(yaml);
      copy.textContent = t().copied;
    } catch {
      box.open = true;
      getSelection()?.selectAllChildren(pre);
      copy.textContent = t().noCopy;
    }
    setTimeout(() => (copy.textContent = t().copy), 2000);
  });
  const body = el('div'),
    bar = el('div', '', { class: 'bar' });
  bar.append(el('span', FILE), copy);
  body.append(bar, pre);
  box.append(el('summary', t().seeFile), body);
  return box;
}
function setup() {
  const yaml = workflow(look, lang),
    to = user ? links(user, yaml) : [];
  $('readme').textContent = `${user || t().you} / README.md`;
  $('steps').replaceChildren(
    ...t().steps.map(([a, b, c], i) => {
      const li = el('li'),
        link = user
          ? el('a', c, { href: to[i], target: '_blank', rel: 'noopener' })
          : el('a', t().needName, { href: '#user' });
      if (!user)
        link.addEventListener('click', (e) => {
          e.preventDefault();
          dock.inert = false;
          scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
          input.focus({ preventScroll: true });
        });
      li.append(el('b', a), el('p', b), link);
      if (i === 1) li.append(file(yaml));
      return li;
    }),
  );
}
function changed() {
  looks();
  setup();
  keep();
  draw();
}

/* ---------- planet ---------- */
let view: PlanetView | null = null,
  canvas: HTMLCanvasElement | null = null,
  job = 0;
let from: [number, number] = [innerWidth / 2, innerHeight];
/** where the page stands between the stops of the camera, 0 to 4 */
let at = 0;
let frame: Frame = { x: 0.5, y: 0.5, size: 0.5 };
const GROUND = { midnight: '#b4b9ff', ginger: '#a5dcff', cream: '#ff7a5c' };
const ground = $('ground');
const paint = () => {
  ground.style.background = GROUND[look.cat];
  document.documentElement.style.setProperty('--ground', GROUND[look.cat]);
};
/** Every look and every user is a new planet on its own canvas; the old one stays until the new one is ready. */
async function draw(fresh = false) {
  const mine = ++job;
  await new Promise((r) => setTimeout(r, 120)); // several quick clicks draw once
  if (mine !== job) return;
  const next = document.createElement('canvas');
  next.setAttribute('role', 'img');
  next.setAttribute('aria-label', t().title);
  stage.append(next);
  let made: PlanetView;
  try {
    made = await createPlanetView({
      canvas: next,
      planet: Promise.resolve(planet),
      base: 'model/',
      look,
      from: fresh || at > 0 ? undefined : view?.camera(),
      at,
      frame,
      intro: fresh && at === 0,
      calm,
      onPoint,
      onLost: fail,
    });
  } catch (e) {
    console.warn(e);
    next.remove();
    if (mine === job && !view) fail();
    return;
  }
  if (mine !== job) {
    made.dispose();
    next.remove();
    return;
  }
  const old = view,
    oldCanvas = canvas;
  view = made;
  canvas = next;
  stage.dataset.state = 'ready';
  made.frame(frame);
  made.go(at);
  next.classList.add('on');
  if (!old) paint();
  else {
    if (!fresh) made.hop();
    await wipe(next, oldCanvas!);
    old.dispose();
    oldCanvas!.remove();
  }
}
/** The new colour opens as a circle from the swatch that was clicked, over the old planet and the old ground. */
async function wipe(next: HTMLElement, old: HTMLElement) {
  const was = ground.cloneNode() as HTMLElement;
  was.removeAttribute('id');
  ground.before(was);
  paint();
  if (calm) {
    was.remove();
    return;
  }
  const b = stage.getBoundingClientRect(),
    x = from[0] - b.left,
    y = from[1] - b.top;
  const far = Math.hypot(Math.max(x, b.width - x), Math.max(y, b.height - y));
  const set = { '--x': `${x}px`, '--y': `${y}px` };
  for (const e of [next, ground, old]) {
    for (const [k, v] of Object.entries(set)) e.style.setProperty(k, v);
    e.classList.add(e === old ? 'closing' : 'opening');
  }
  const run = [next, ground, old].map((e) =>
    e.animate({ '--r': ['0px', `${far + 4}px`] } as PropertyIndexedKeyframes, {
      duration: 900,
      easing: 'cubic-bezier(.6,0,.2,1)',
      fill: 'both',
    }),
  );
  await Promise.all(run.map((a) => a.finished)).catch(() => {});
  run.forEach((a) => a.cancel());
  next.classList.remove('opening');
  ground.classList.remove('opening');
  was.remove();
}
function fail() {
  view = null;
  stage.dataset.state = 'failed';
  document.querySelector('.wait')!.textContent = t().failed;
}
function onPoint(what: Pointed | null) {
  const day = what && 'day' in what ? what.day : null;
  tip.classList.toggle('on', !!day);
  if (!day || !what || !canvas) return;
  tip.textContent = t().day(
    day.count,
    new Date(`${day.date}T00:00Z`).toLocaleDateString(lang, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }),
  );
  const b = canvas.getBoundingClientRect();
  tip.style.translate = `${Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, b.left + what.x - tip.offsetWidth / 2))}px ${b.top + what.y - tip.offsetHeight - 16}px`;
}

/* ---------- controls ---------- */
async function show(name: string) {
  const button = $<HTMLButtonElement>('show');
  problem = '';
  if (!isName(name)) problem = 'badName';
  else {
    button.disabled = true;
    button.textContent = t().busy;
    try {
      planet = await loadPlanet(name);
      real = true;
    } catch (err) {
      problem = err instanceof Problem ? err.kind : 'offline';
    }
    // without the service the setup still works for the name that was typed
    if (problem !== 'notFound') {
      user = input.value = name;
      keep();
      history.replaceState(null, '', `?user=${encodeURIComponent(name)}`);
    }
    button.disabled = false;
  }
  words();
  return !problem;
}
$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = input.value
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '')
    .replace(/^@|\/.*$/g, '');
  if (await show(name)) {
    from = [innerWidth / 2, innerHeight];
    draw(true);
  }
});
document.querySelectorAll<HTMLElement>('[data-lang]').forEach((b) =>
  b.addEventListener('click', () => {
    lang = b.dataset.lang as Lang;
    keep();
    words();
  }),
);
stage.addEventListener('keydown', (e) => {
  const by = { ArrowLeft: -0.35, ArrowRight: 0.35 }[e.key];
  if (by) {
    e.preventDefault();
    view?.turn(by);
  }
});

/* ---------- scrolling: one pinned stage; the page turns scroll into a place between the camera's stops ---------- */
const STEP = 1.15; // window heights from one stop to the next, the same number as --step in the style sheet
const dock = $('dock'),
  card = $('card');
const scenes = [...document.querySelectorAll<HTMLElement>('.scene')];
const hero = [...document.querySelectorAll<HTMLElement>('.facts, .about')];
const ease = (x: number) => {
  const k = Math.min(1, Math.max(0, x));
  return k * k * (3 - 2 * k);
};
/** Rests at every stop for a while and travels in between. */
const rest = (x: number, from = 0.2, to = 0.85) => Math.floor(x) + ease((x - Math.floor(x) - from) / (to - from));
const put = (e: HTMLElement, y: number, seen: number) => {
  e.style.translate = `0 ${y.toFixed(1)}px`;
  e.style.opacity = seen.toFixed(3);
};
function scrolled() {
  onPoint(null);
  const h = stage.offsetHeight,
    x = Math.min(4, Math.max(0, scrollY / (h * STEP)));
  at = x < 1 ? rest(x, 0.04, 0.8) : rest(x);
  if (calm) at = Math.round(at);
  // the bar and the words of the first window leave before the planet arrives where they were
  const out = ease(at / 0.3);
  put(dock, out * (h - dock.offsetTop + 20), 1);
  dock.inert = at > 0.3;
  hero.forEach((e) => put(e, -out * 40, 1 - ease(at / 0.18)));
  put(big, -ease(at / 0.7) * h * 0.75, 1);
  scenes.forEach((e, i) => {
    const d = at - i - 1;
    put(e, -d * h * 0.3, 1 - ease((Math.abs(d) - 0.08) / 0.3));
  });
  const open = ease((at - 3.35) / 0.5);
  card.style.scale = String(0.7 + 0.3 * open);
  card.style.opacity = String(ease((at - 3.35) / 0.25));
  document.body.classList.toggle('dark', at > 2.5);
  view?.go(at);
}
function measure() {
  const w = stage.clientWidth,
    h = stage.clientHeight,
    top = card.firstElementChild!.clientHeight;
  const room = card.offsetHeight - top;
  const [left, right] = hero;
  // the crown of the tree may reach a little into the title
  const from = big.offsetTop + big.offsetHeight * 0.94,
    free = Math.max(120, $('facts').offsetTop - from);
  frame = {
    x: (card.offsetLeft + card.offsetWidth / 2) / w,
    y: (card.offsetTop + top + room / 2) / h,
    size: (Math.min(room, card.offsetWidth) * 0.86) / h,
    home: { y: (from + free / 2) / h, size: free / h },
    between: Math.max(0.42, (2 * Math.min(w / 2 - left.offsetLeft - left.offsetWidth, right.offsetLeft - w / 2)) / h),
  };
  view?.frame(frame);
  scrolled();
}
addEventListener('scroll', scrolled, { passive: true });
input.value = user;
paint();
words();
measure();
const sizes = new ResizeObserver(measure);
for (const e of [stage, big, $('facts')]) sizes.observe(e);
if (user) await show(user);
draw(true);
