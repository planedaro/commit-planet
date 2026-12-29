/** The collar: the last 53 weeks, one cube a day. Busier days are taller and brighter; the white cube is the last day. */
import {
  Color,
  InstancedBufferAttribute,
  InstancedMesh,
  Material,
  Matrix4,
  MeshPhysicalMaterial,
  Vector3,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Halo } from './halos';
import { BAND, TAU, TODAY_LON, WEEKS, boxRadius, dir, headify, normalAt, recentDays } from './shape';
import type { CollarLook } from './look';
import type { Day, Planet } from './types';

/** Every instance glows in its own colour, as much as aGlow says. */
export function glowing<M extends Material>(material: M): M {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aGlow;\nvarying float vGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow;')
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow;',
      );
  };
  return material;
}

// colour, height and glow by contribution level (0 to 4)
const HEIGHTS = [0.02, 0.065, 0.1, 0.14, 0.18];
const GLOWS = [0, 0.3, 0.5, 0.7, 0.9];
const LAST_DAY = new Color('#ffffff');

export function makeCollar(
  planet: Planet,
  look: CollarLook,
): { mesh: InstancedMesh; days: Day[]; halos: Halo[]; grow(k: number): void } {
  const COLORS = look.levels.map((c) => new Color(c));
  const days = recentDays(planet);
  const material = new MeshPhysicalMaterial({ roughness: 0.32, clearcoat: 0.45, clearcoatRoughness: 0.1 });
  const mesh = new InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 2, 0.16), glowing(material), days.length);
  const glow = new Float32Array(days.length);
  const halos: Halo[] = [];

  const placed: [Matrix4, Vector3, Vector3, number][] = [];
  days.forEach((d, i) => {
    const v = dir(BAND + (3 - d.weekday) * 0.071, TODAY_LON - (d.week / WEEKS) * TAU);
    const n = normalAt(v);
    const base = headify(v, 0.985);
    // the last day shows even when it is empty
    const h = d.today ? Math.max(HEIGHTS[d.level], 0.09) : HEIGHTS[d.level];
    const x = new Vector3(0, 1, 0).cross(n).normalize();
    const y = n.clone().cross(x);
    const basis = new Matrix4().makeBasis(x.multiplyScalar(0.094 * boxRadius(v)), y.multiplyScalar(0.061), n);
    placed.push([basis, base, n, h]);
    mesh.setColorAt(i, d.today ? LAST_DAY : COLORS[d.level]);
    glow[i] = d.today ? 1.1 : GLOWS[d.level];
    if (d.today || d.level > 1)
      halos.push({
        at: base.clone().addScaledVector(n, h + 0.03),
        normal: n,
        color: d.today ? new Color(look.halo) : COLORS[4],
        size: d.today ? 0.42 : 0.16 + 0.07 * d.level,
        strength: d.today ? 0.7 : 0.1 + 0.08 * d.level,
      });
  });
  mesh.geometry.setAttribute('aGlow', new InstancedBufferAttribute(glow, 1));
  const m = new Matrix4();
  const at = new Vector3();
  const scale = new Vector3();
  /** 0 to 1: the year fills in week by week, oldest first, and every cube overshoots a little. */
  const grow = (k: number) => {
    placed.forEach(([basis, base, n, h], i) => {
      const f = Math.min(1, Math.max(0, (k * 1.35 - Math.floor(i / 7) / WEEKS) / 0.35));
      const now = Math.max(0.004, h * (f + Math.sin(f * Math.PI) * 0.9 * f));
      m.copy(basis)
        .scale(scale.set(1, 1, now))
        .setPosition(at.copy(base).addScaledVector(n, now / 2));
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  grow(1);
  return { mesh, days, halos, grow };
}
