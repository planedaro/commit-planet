// Every colour comes from the Action's own render/themes.json, so the page and the drawn picture agree.
import themes from '../../../render/themes.json';

export type Cat = keyof typeof themes.cat;
export type Collar = keyof typeof themes.collar;
export type Eyes = keyof typeof themes.eyes;
export interface LookNames {
  cat: Cat;
  collar: Collar;
  eyes: Eyes;
  tail: boolean;
}
export const THEMES = themes;
export const lookOf = (n: LookNames) => ({
  cat: themes.cat[n.cat],
  collar: { ...themes.collar[n.collar], rim: themes.collar[n.collar].rim as [number, number, number] },
  eyes: themes.eyes[n.eyes],
});
export type Look = ReturnType<typeof lookOf>;
export type CollarLook = Look['collar'];
