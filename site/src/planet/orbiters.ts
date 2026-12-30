/**
 * What moves around the planet: rings with their cubes, satellites (the top three repositories), butterflies
 * (streaks of five days or more) and fireflies (the contributions of the last seven days).
 */
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  TorusGeometry,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeHalos, type Halo, type Halos } from './halos';
import { RINGS, TAU, ringPoint } from './shape';
import type { CollarLook } from './look';
import type { Planet } from './types';

type Move = (t: number) => void;

export function makeRings(parent: Group, r: () => number, look: CollarLook): Move {
  const looks: [string, number, number][] = [
    [look.rings[0], 1.25, 0.0085],
    [look.rings[1], 1, 0.0045],
    [look.rings[2], 0.8, 0.003],
  ];
  // the plane of the ring: the tilted circle that ringPoint draws
  const centre = new Vector3(0, 0.5, 0);
  const a = ringPoint(1, 0).add(centre);
  const b = ringPoint(1, Math.PI / 2).add(centre);
  RINGS.forEach((radius, i) => {
    const [color, power, thick] = looks[i];
    const ring = new Mesh(
      new TorusGeometry(radius, thick, 8, 220),
      new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) }),
    );
    ring.matrixAutoUpdate = false;
    ring.matrix.makeBasis(a, b, a.clone().cross(b)).setPosition(0, -0.5, 0);
    parent.add(ring);
  });

  const cubes = new InstancedMesh(
    new RoundedBoxGeometry(0.1, 0.1, 0.1, 2, 0.014),
    new MeshPhysicalMaterial({
      color: look.cube,
      roughness: 0.3,
      clearcoat: 0.5,
      emissive: look.cube,
      emissiveIntensity: 0.35,
    }),
    12,
  );
  cubes.frustumCulled = false;
  parent.add(cubes);
  // [cubes, seconds per turn, size]: the outer ring is sparser and slower
  const riders = [
    [5, 40, 1],
    [4, 56, 0.8],
    [3, 72, 0.62],
  ].flatMap(([n, lap, size], i) =>
    Array.from({ length: n }, (_, j) => ({ radius: RINGS[i], lap, size, from: (j + 0.35 * i + 0.12 * r()) / n })),
  );
  const m = new Matrix4();
  const p = new Vector3();
  const s = new Vector3();
  return (t) => {
    riders.forEach((c, i) => {
      const angle = -(t / c.lap + c.from) * TAU;
      ringPoint(c.radius, angle, p);
      m.makeRotationY(angle * 2 + i)
        .scale(s.setScalar(c.size))
        .setPosition(p);
      cubes.setMatrixAt(i, m);
    });
    cubes.instanceMatrix.needsUpdate = true;
  };
}

export interface Satellite {
  group: Group;
  repo: Planet['repos'][number];
}

/** parts: the pieces of the satellite in the model; all satellites share their geometry. */
export function makeSatellites(
  parent: Group,
  planet: Planet,
  parts: { geometry: BufferGeometry; material: MeshStandardMaterial }[],
): { list: Satellite[]; move: Move } {
  // radius, tilts, seconds per turn and start: the three never hit each other or the face
  const paths = [
    { radius: 2.25, tiltX: 0.36, tiltZ: -0.2, lap: 64, from: 0.12, size: 1.15 },
    { radius: 2.4, tiltX: 0.24, tiltZ: 0.16, lap: 78, from: 0.48, size: 1.05 },
    { radius: 2.1, tiltX: 0.42, tiltZ: 0.05, lap: 92, from: 0.84, size: 0.95 },
  ];
  const list = planet.repos.slice(0, paths.length).map((repo, i) => {
    const group = new Group();
    for (const part of parts) {
      const material = part.material.clone();
      material.envMapIntensity = 1.3;
      if (material.name === 'panel') {
        material.roughness = 0.6;
        material.envMapIntensity = 0.4;
        if (material instanceof MeshPhysicalMaterial) material.clearcoat = 0;
      }
      group.add(new Mesh(part.geometry, material));
    }
    group.scale.setScalar(paths[i].size);
    parent.add(group);
    return { group, repo };
  });
  return {
    list,
    move: (t) =>
      list.forEach(({ group }, i) => {
        const o = paths[i];
        const angle = -(t / o.lap + o.from) * TAU;
        const x = Math.cos(angle) * o.radius;
        const z = Math.sin(angle) * o.radius;
        const y = -z * Math.sin(o.tiltX);
        const c = Math.cos(o.tiltZ);
        const s = Math.sin(o.tiltZ);
        group.position.set(x * c - y * s, x * s + y * c, z * Math.cos(o.tiltX));
        group.rotation.set(0.1 * Math.sin(t * 0.4 + o.from * 9), 0.35 * Math.sin(t * 0.3 + o.from * 5), 0);
      }),
  };
}

/** crown: the middle of the crown of the tree; height: the height of the tree. */
export function makeButterflies(parent: Group, count: number, crown: Vector3, height: number): Move {
  const wing = new BufferGeometry();
  // prettier-ignore
  const outline = [
    0, 0, 0,  0.03, 0.045, 0,  0.066, 0.05, 0,  0.075, 0.02, 0,
    0.05, -0.004, 0,  0.055, -0.03, 0,  0.035, -0.052, 0,  0.012, -0.03, 0,
  ];
  wing.setAttribute('position', new Float32BufferAttribute(outline, 3));
  wing.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7]);
  const material = new MeshBasicMaterial({ color: '#f4fffa', side: DoubleSide });
  const all = Array.from({ length: count }, () => {
    const body = new Group();
    const left = new Mesh(wing, material);
    // the mirror image sits in a group of its own, so that the rotation comes after the scale
    const right = new Group();
    const mirrored = new Mesh(wing, material);
    mirrored.scale.x = -1;
    right.add(mirrored);
    body.add(left, right);
    parent.add(body);
    return { body, left, right };
  });
  return (t) =>
    all.forEach(({ body, left, right }, i) => {
      // all fly at the same speed and evenly spaced, so they never overlap
      const a = (t / 17 + i / count) * TAU;
      const radius = height * (0.62 + 0.14 * (i % 3));
      body.position.set(
        crown.x + Math.cos(a) * radius,
        crown.y - 0.08 + Math.sin(2 * a + i) * 0.13,
        crown.z + Math.sin(a) * radius,
      );
      body.rotation.set(-0.5, -a, Math.cos(2 * a + i) * 0.25);
      const flap = 0.25 + (Math.sin(t * 17 + i) * 0.5 + 0.5) * 1.05;
      left.rotation.y = -flap;
      right.rotation.y = flap;
    });
}

export function makeFireflies(count: number, crown: Vector3, height: number, r: () => number): Halos | null {
  if (!count) return null;
  const color = new Color('#ffcf5a');
  const list: Halo[] = Array.from({ length: count }, () => {
    const a = r() * TAU;
    const far = height * (0.35 + 0.6 * r());
    const at = crown.clone().add(new Vector3(Math.cos(a) * far, (r() - 0.6) * 0.5, Math.sin(a) * far));
    return { at, color, size: 0.07, strength: 1.6 };
  });
  return makeHalos(list);
}
