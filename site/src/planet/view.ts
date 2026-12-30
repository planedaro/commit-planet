/**
 * The planet: loads the model, covers it with fur, builds the data of planet.json on top and moves it all.
 *
 * The model (static/model) is exported from the Blender planet, see model-tools. Collar, tree, satellites, butterflies
 * and fireflies are built here from the data. The canvas is transparent; the page shows its own ground behind it.
 */
import {
  BufferGeometry,
  Color,
  CubeTexture,
  DirectionalLight,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  Material,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  PMREMGenerator,
  PerspectiveCamera,
  Quaternion,
  Raycaster,
  SRGBColorSpace,
  Scene,
  Spherical,
  Vector2,
  Vector3,
  WebGLRenderer,
  type InstancedBufferGeometry,
  type ShaderMaterial,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { makeCollar } from './collar';
import { makeEyes } from './eyes';
import { furMaterial, layers } from './fur';
import { makeAir, makeHalos, makeSolid } from './halos';
import { makeButterflies, makeFireflies, makeRings, makeSatellites } from './orbiters';
import { random } from './shape';
import { lookOf, type LookNames } from './look';
import { makeTree } from './tree';
import type { Day, Planet } from './types';

/** What is under the pointer: a day of the collar or a satellite (a repository). x, y in pixels from the top left. */
export type Pointed = ({ day: Day } | { repo: Planet['repos'][number] }) & { x: number; y: number };

/** The stops of the camera, in scroll order: direction (theta, phi), distance as a share of the home distance, the height
 * looked at, and the place on screen, [x, y] on a wide window and on a tall one, as shares of the window. */
const STOPS: { theta: number; phi: number; near: number; y: number; wide: [number, number]; tall: [number, number] }[] =
  [
    { theta: 0.152, phi: 1.43, near: 1.14, y: 0.12, wide: [0, 0.04], tall: [0, -0.03] }, // home
    { theta: 0.62, phi: 1.6, near: 0.72, y: -0.3, wide: [0.23, 0], tall: [0, -0.16] }, // collar
    { theta: -0.4, phi: 1.32, near: 0.66, y: 1.1, wide: [-0.24, 0.02], tall: [0, -0.27] }, // tree
    { theta: 0.06, phi: 1.42, near: 0.86, y: 0.1, wide: [0.23, 0.03], tall: [0, -0.16] }, // sleep
    { theta: 0.152, phi: 1.43, near: 0, y: 0.12, wide: [0, 0], tall: [0, 0] }, // inside the frame of the README
  ];
const SLEEP = 3;
/** The place of the README frame as shares of the window: its middle, and the part of the height the planet may take. */
export interface Frame {
  x: number;
  y: number;
  size: number;
  /** the free place between the title and the words on a tall window, as shares of the height: its middle and its height */
  home?: { y: number; size: number };
  /** on a wide window: the free width between the words left and right, as a share of the height */
  between?: number;
}

export interface PlanetView {
  /** Turns the planet (radians). */
  turn(by: number): void;
  /** where the camera stands between the stops, 0 to 4 */
  go(at: number): void;
  frame(f: Frame): void;
  /** a small hop, when something changed */
  hop(): void;
  camera(): [number, number, number];
  dispose(): void;
}

interface Options {
  canvas: HTMLCanvasElement;
  planet: Promise<Planet>;
  /** address of the model files, with a / at the end */
  base: string;
  look: LookNames;
  /** the camera of the view before this one: after a change of colour the planet keeps facing the same way */
  from?: [number, number, number];
  at: number;
  frame: Frame;
  /** let the year grow in: cubes week by week, then the tree */
  intro: boolean;
  /** less motion: the planet stands still and is drawn only when something changes */
  calm: boolean;
  onPoint(what: Pointed | null): void;
  /** the graphics context is gone and the canvas is empty */
  onLost(): void;
}

interface Places {
  bushes: number[][];
  eyes: number[][];
  eyeNormals: number[][];
  tailRoot: [number, number, number];
}

/** The lights turn with the camera, so every side is well lit. [place, colour, strength] */
const LIGHTS: Record<'uKey' | 'uFill' | 'uRim' | 'uRim2', [[number, number, number], string, number]> = {
  uKey: [[-4.2, 5.2, 5], '#fff6ea', 2.6],
  uFill: [[4.5, 1.2, 6], '#cfe6ff', 0.7],
  uRim: [[4.2, 2.8, -4.6], '#a8ffe0', 2.2],
  uRim2: [[-4.6, -0.6, -4], '#a0e6ff', 1.6],
};
const HOME = new Vector3(1.07, 1, 7);
const UP = new Vector3(0, 1, 0);

/** A cube map from one picture with its six sides below each other. */
async function loadCube(url: string, color: boolean): Promise<CubeTexture> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const strip = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none' });
  const n = strip.width;
  const faces = Array.from({ length: 6 }, (_, i) => {
    const c = document.createElement('canvas');
    c.width = c.height = n;
    c.getContext('2d')!.drawImage(strip, 0, -i * n);
    return c;
  });
  strip.close();
  const t = new CubeTexture(faces);
  t.flipY = false;
  if (color) t.colorSpace = SRGBColorSpace;
  t.minFilter = color ? LinearMipmapLinearFilter : LinearFilter;
  t.generateMipmaps = color;
  t.needsUpdate = true;
  return t;
}

/** Unpacks compressed model data into plain numbers in the planet's own space, so the shaders need no extra matrix. */
function plain(mesh: Mesh): BufferGeometry {
  const g = mesh.geometry;
  for (const [name, a] of Object.entries(g.attributes)) {
    const n = name === 'color' ? 3 : a.itemSize;
    const flat = new Float32Array(a.count * n);
    for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) flat[i * n + j] = a.getComponent(i, j);
    g.setAttribute(name, new Float32BufferAttribute(flat, n));
  }
  mesh.updateWorldMatrix(true, false);
  return g.applyMatrix4(mesh.matrixWorld);
}

/** The parts of the model by name (body, ear, tail, nose, mouth, liner, whisker, satellite). */
function partsOf(root: Group): Record<string, Mesh[]> {
  const found: Record<string, Mesh[]> = {};
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    // a part with several materials arrives as a group, and the group has the name
    const owner = o.parent && o.parent !== root && o.parent.name && o.parent.children.length > 1 ? o.parent : o;
    (found[owner.name.split(/[._\d]/)[0]] ??= []).push(o);
  });
  return found;
}

export async function createPlanetView({
  canvas,
  planet: data,
  base,
  calm,
  look: names,
  from: start,
  at,
  frame: inside,
  intro,
  onPoint,
  onLost,
}: Options): Promise<PlanetView> {
  const theme = lookOf(names);
  const phone = matchMedia('(pointer: coarse)').matches;
  const shells = phone ? 14 : 24;
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));

  const [gltf, places, uColor, uGrow, planet] = await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${base}${names.cat}/planet.glb`),
    fetch(`${base}places.json`).then((r) => r.json() as Promise<Places>),
    loadCube(`${base}${names.cat}/color.webp`, true),
    loadCube(`${base}grow.webp`, false),
    data,
  ]).catch((e) => {
    renderer.dispose();
    throw e;
  });

  /* ---------- scene and light ---------- */

  const scene = new Scene();
  const camera = new PerspectiveCamera(31, 1, 0.1, 60);
  const world = new Group();
  scene.add(world);
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.22;
  room.dispose();
  pmrem.dispose();

  const rig = new Group();
  scene.add(rig);
  rig.add(new HemisphereLight('#7c9cc4', '#1d3a30', 0.9));
  const shared = {
    uTime: { value: 0 },
    uKey: { value: new Vector3() },
    uFill: { value: new Vector3() },
    uRim: { value: new Vector3() },
    uRim2: { value: new Vector3() },
    uRimColor: { value: new Vector3(...theme.collar.rim) },
  };
  const lights = Object.keys(LIGHTS) as (keyof typeof LIGHTS)[];
  for (const k of lights) {
    const [at, color, power] = LIGHTS[k];
    const light = new DirectionalLight(color, power);
    if (k === 'uRim') light.color.setRGB(...theme.collar.rim).lerp(new Color('#ffffff'), 0.35);
    light.position.set(...at);
    rig.add(light, light.target);
  }

  /* ---------- model ---------- */

  const found = partsOf(gltf.scene);
  const add = <G extends BufferGeometry, M extends Material>(geometry: G, material: M) => {
    const mesh = new Mesh(geometry, material);
    world.add(mesh);
    return mesh;
  };
  /** [part with fur, share of the shells]: on a slow device all of them lose shells together */
  const coats: [Mesh<InstancedBufferGeometry, ShaderMaterial>, number][] = [];
  const coat = (geometry: BufferGeometry, material: ShaderMaterial, share: number) => {
    const mesh = add(layers(geometry, shells), material);
    mesh.frustumCulled = false;
    coats.push([mesh, share]);
    return mesh;
  };
  const dress = (n: number) =>
    coats.forEach(([mesh, share]) => {
      const count = Math.max(6, Math.round(n * share));
      mesh.geometry.instanceCount = count;
      mesh.material.uniforms.uShells.value = count;
    });

  const head = plain(found.body[0]);
  coat(head, furMaterial({ ...shared, uColor: { value: uColor }, uGrow: { value: uGrow } }, {}, { HEAD: '' }), 1);
  // the skin below the fur; rivers and lakes shine here
  const skin = add(head, new MeshStandardMaterial({ roughness: 0.85, envMapIntensity: 0.3 }));
  skin.material.onBeforeCompile = (s) => {
    s.uniforms.uColor = { value: uColor };
    s.uniforms.uGrow = { value: uGrow };
    s.uniforms.uTime = shared.uTime;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDir;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDir = position / vec3(1.08, .95, 1.);');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vDir;
uniform samplerCube uColor, uGrow;
uniform float uTime;
float gWater;`,
      )
      .replace(
        '#include <map_fragment>',
        `vec3 grow = textureCube(uGrow, vDir).rgb;
gWater = grow.b;
diffuseColor.rgb = textureCube(uColor, vDir).rgb * mix(1., .55, max(grow.r, grow.g));`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .12, gWater);')
      .replace(
        '#include <emissivemap_fragment>',
        `vec3 wd = normalize(vDir) * 34.;
float wave = sin(wd.x + wd.y * 1.7 + uTime * 2.) * sin(wd.y * 1.3 - wd.z + uTime * 1.4);
totalEmissiveRadiance += diffuseColor.rgb * gWater * (.75 + .3 * wave);`,
      );
  };
  for (const ear of found.ear) coat(plain(ear), furMaterial(shared, { uLength: { value: 0.05 } }), 0.7);
  const uWag = { value: 0 };
  const tail = {
    uWag,
    uRoot: { value: new Vector3(...places.tailRoot) },
    uLength: { value: 0.052 },
    uStripe: { value: new Color(theme.cat.tail_stripe) },
    uTip: { value: new Color(theme.cat.tail_tip).multiplyScalar(0.65) },
  };
  if (names.tail) coat(plain(found.tail[0]), furMaterial(shared, tail, { TAIL: '' }), 0.7);
  dress(shells);

  const dark = new MeshStandardMaterial({ color: '#0a0c0f', roughness: 0.5 });
  const looks: Record<string, Material> = {
    nose: new MeshPhysicalMaterial({ color: '#f58aa8', roughness: 0.3, clearcoat: 0.6 }),
    mouth: dark,
    liner: dark,
    whisker: new MeshStandardMaterial({
      color: '#eef4f8',
      roughness: 0.3,
      emissive: '#eef4f8',
      emissiveIntensity: 0.35,
    }),
  };
  for (const [name, material] of Object.entries(looks)) for (const o of found[name] ?? []) add(plain(o), material);
  const eyes = makeEyes(places, shared, theme);
  world.add(...eyes.meshes);

  // bushes: copies of one lumpy ball
  const lump = new IcosahedronGeometry(1, 3);
  const lumps = lump.attributes.position;
  const v = new Vector3();
  for (let i = 0; i < lumps.count; i++) {
    v.fromBufferAttribute(lumps, i);
    v.multiplyScalar(1 + 0.13 * Math.sin(v.x * 5 + 1) * Math.sin(v.y * 6) + 0.1 * Math.sin(v.z * 9 + v.x * 7));
    lumps.setXYZ(i, v.x, v.y, v.z);
  }
  lump.computeVertexNormals();
  const bushes = new InstancedMesh(lump, new MeshStandardMaterial({ roughness: 0.8 }), places.bushes.length);
  const rb = random(3);
  const greens = ['#2f7d33', '#3f9a3d', '#58b047'].map((c) => new Color(c));
  places.bushes.forEach(([x, y, z, nx, ny, nz, s], i) => {
    const q = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), new Vector3(nx, ny, nz));
    const size = new Vector3(s, s, s * (0.9 + 0.5 * rb()));
    bushes.setMatrixAt(i, new Matrix4().compose(new Vector3(x, y, z), q, size));
    bushes.setColorAt(i, greens[i % 3]);
  });
  world.add(bushes);

  /* ---------- veri ---------- */

  const { stats } = planet;
  const r = random(planet.years[planet.years.length - 1].year);
  const collar = makeCollar(planet, theme.collar);
  const tree = makeTree(planet);
  world.add(collar.mesh, tree.group);
  const crown = tree.foot.clone().add(new Vector3(0, tree.height * 0.72, 0));
  const crownGlow = { at: crown, color: new Color('#2fd96a'), size: 1.5 * tree.height + 0.5, strength: 0.13 };
  const halos = makeHalos([...collar.halos, crownGlow]);
  world.add(halos, makeAir(shared.uTime, theme.collar.air[1]), makeSolid());
  const moveRings = makeRings(world, r, theme.collar);
  const satelliteParts = (found.satellite ?? []).map((o) => ({
    geometry: plain(o),
    material: o.material as MeshStandardMaterial,
  }));
  const satellites = makeSatellites(world, planet, satelliteParts);
  const moveButterflies = makeButterflies(world, Math.min(8, stats.streaks5), crown, tree.height);
  const fireflies = makeFireflies(Math.min(16, Math.ceil(stats.last7 / 3)), crown, tree.height, r);
  if (fireflies) world.add(fireflies);

  /* ---------- camera ---------- */

  const controls = new OrbitControls(camera, canvas);
  // dragging sideways turns the planet, up and down scrolls the page
  canvas.style.touchAction = 'pan-y';
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.minDistance = 1;
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = 2.2;
  controls.rotateSpeed = 0.7;
  let home = 7;
  const treeFit = 1 + 0.5 * Math.max(0, tree.height - 0.6);
  /** The camera between two stops. */
  function goalAt() {
    const stop = (i: number) => {
      const s = STOPS[i];
      const [x, y] = camera.aspect > 1 ? s.wide : s.tall;
      const free = i === 0 && camera.aspect <= 1 ? inside.home : undefined;
      if (free)
        return {
          ...s,
          far: Math.max(home * s.near, (HOME.length() * 0.85 * treeFit) / free.size),
          x,
          up: free.y - 0.5 + 0.1 * free.size,
        };
      // measured: at the first stop the rings are 0.74 of the height wide; they stay clear of the words beside them
      const tight = i === 0 && camera.aspect > 1 && inside.between ? Math.max(1, 0.74 / inside.between) : 1;
      if (i < STOPS.length - 1) return { ...s, far: home * s.near * tight, x, up: y };
      // measured: the whole planet with its rings fills 0.85 of the height from 7.15 away
      return {
        ...s,
        far: (HOME.length() * 0.85 * treeFit) / inside.size,
        x: inside.x - 0.5,
        up: inside.y - 0.5 + 0.1 * inside.size,
      };
    };
    const i = Math.min(STOPS.length - 2, Math.floor(at));
    const [a, b, m] = [stop(i), stop(i + 1), at - i];
    const mix = (k: 'theta' | 'phi' | 'y' | 'far' | 'x' | 'up') => a[k] + (b[k] - a[k]) * m;
    return { theta: mix('theta'), phi: mix('phi'), y: mix('y'), far: mix('far'), x: mix('x'), up: mix('up') };
  }
  controls.target.set(0.05, goalAt().y, 0);

  let placed = false;
  let gliding = false;
  const shift = new Vector2();
  const spot = new Spherical();
  const place = () => {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    camera.setViewOffset(w, h, -shift.x * w, -shift.y * h, w, h);
  };
  /** Moves the camera a step towards the current stop; at home it lets go, so the planet can be turned by hand. */
  function glide(dt: number) {
    const k = calm ? 1 : 1 - Math.exp(-dt * 7);
    const goal = goalAt();
    shift.x += (goal.x - shift.x) * k;
    shift.y += (goal.up - shift.y) * k;
    place();
    if (!gliding) return;
    spot.setFromVector3(v.copy(camera.position).sub(controls.target));
    const turn = Math.atan2(Math.sin(goal.theta - spot.theta), Math.cos(goal.theta - spot.theta));
    const far = goal.far - spot.radius;
    const lift = goal.y - controls.target.y;
    spot.theta += turn * k;
    spot.phi += (goal.phi - spot.phi) * k;
    spot.radius += far * k;
    controls.target.y += lift * k;
    camera.position.setFromSpherical(spot).add(controls.target);
    camera.lookAt(controls.target);
    if (at === 0 && Math.abs(turn) + Math.abs(far) + Math.abs(lift) < 0.02) gliding = false;
  }
  function resize() {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // the planet fits its parent, not the canvas
    const room = (canvas.parentElement?.clientWidth || w) / h;
    // in a narrow parent, or with a tall tree, the camera steps back so that nothing is cut off
    const fit = Math.max(treeFit, 1.04 / room);
    controls.maxDistance = 60;
    home = HOME.length() * fit;
    if (!placed && start) camera.position.set(...start);
    else if (!placed)
      camera.position.setFromSphericalCoords(goalAt().far, goalAt().phi, goalAt().theta).add(controls.target);
    else gliding = true;
    if (!placed) shift.set(goalAt().x, goalAt().up);
    placed = true;
    place();
    camera.updateProjectionMatrix();
    const scale = renderer.domElement.height / 2 / Math.tan((camera.fov * Math.PI) / 360);
    halos.material.uniforms.uScale.value = scale;
    if (fireflies) fireflies.material.uniforms.uScale.value = scale;
  }
  resize();

  /* ---------- hareket ---------- */

  let time = 1;
  let awakeUntil = 0;
  let shut = 0;
  let born = intro && !calm ? 0 : 3;
  let hopped = 1;
  const pointer = new Vector2();
  const look = new Vector2();
  const yaw = new Quaternion();

  function pose(t: number, dt: number) {
    shared.uTime.value = t;
    const asleep = t > awakeUntil && (at < 0.5 ? stats.asleep : Math.round(at) === SLEEP);
    uWag.value = Math.sin(t * (asleep ? 0.7 : 1.37)) * (asleep ? 0.05 : 0.3);
    tree.group.rotation.z = Math.sin(t * 0.9) * 0.022;
    tree.group.rotation.x = Math.sin(t * 0.7 + 1) * 0.012;
    // breathing
    world.scale.y = 1 + Math.sin(t * (asleep ? 0.9 : 1.26)) * (asleep ? 0.007 : 0.0035);
    world.position.y = Math.sin(t * 0.6) * 0.02;
    // the year grows in, and a change makes the planet hop
    if (born < 3) {
      born += dt;
      const land = Math.min(1, born / 0.9);
      const settle = 1 - Math.exp(-land * 6) * Math.cos(land * 9);
      world.position.y -= (1 - settle) * 1.1;
      collar.grow(Math.min(1, Math.max(0, born - 0.35) / 1.7));
      const g = Math.min(1, Math.max(0, born - 1.1) / 1.5);
      tree.group.scale.setScalar(Math.max(0.001, g === 1 ? 1 : 1 - 2 ** (-9 * g) * Math.cos(g * 11)));
      halos.material.uniforms.uDim.value = Math.min(1, born / 2.2);
    }
    if (hopped < 0.7) {
      hopped += dt;
      const f = Math.min(1, hopped / 0.7);
      const up = Math.sin(Math.min(1, f / 0.62) * Math.PI) * 0.16;
      const squash = f > 0.62 ? Math.sin(((f - 0.62) / 0.38) * Math.PI) * 0.05 : 0;
      world.position.y += up;
      world.scale.y -= squash;
      world.scale.x = world.scale.z = 1 + squash * 0.6;
    }

    // a blink every 6.5 seconds, then two in a row
    const beat = t % 6.5;
    const blink = Math.max(...[3, 6, 6.28].map((at) => Math.max(0, 1 - Math.abs(beat - at) / 0.09)));
    const target = asleep ? 1 : Math.min(1, blink * 1.4);
    // the lid moves slowly when falling asleep or waking up, and at once in a blink
    shut += (target - shut) * (asleep || shut > blink + 0.5 ? Math.min(1, dt * 9) : 1);
    eyes.uniforms.uShut.value = shut;
    eyes.uniforms.uGlow.value = asleep ? 1 : 0;
    eyes.uniforms.uLook.value.lerp(look.set(pointer.x * 0.2, pointer.y * 0.16), Math.min(1, dt * 6));

    moveRings(t);
    satellites.move(t);
    moveButterflies(t);
    if (fireflies) fireflies.position.y = Math.sin(t * 0.5) * 0.03;

    const { x, z } = v.copy(camera.position).sub(controls.target);
    yaw.setFromAxisAngle(UP, Math.atan2(x, z) - 0.153);
    rig.quaternion.copy(yaw);
    for (const k of lights)
      shared[k].value
        .set(...LIGHTS[k][0])
        .normalize()
        .applyQuaternion(yaw);
  }

  /* ---------- the day or repository under the pointer ---------- */

  const ray = new Raycaster();
  let moved = false;
  /** is the pointer over the planet itself (no tip while it is over buttons or words) */
  let over = false;
  const aim = (e: PointerEvent) => {
    const b = canvas.getBoundingClientRect();
    pointer.set(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2);
    // the eyes follow the pointer anywhere on the page but stay in their sockets
    pointer.clampScalar(-1.6, 1.6);
    // no tip while turning; the first touch of a finger or button counts
    over = e.target === canvas && (e.type === 'pointerdown' || !e.buttons);
    moved = true;
    if (calm) queue();
  };
  const poke = (e: PointerEvent) => {
    awakeUntil = time + 6;
    aim(e);
  };
  const leave = (e: PointerEvent) => {
    // also after the finger lifts, so the tip of the touched day stays
    if (e.pointerType === 'touch') return;
    over = false;
    onPoint(null);
  };

  function point() {
    moved = false;
    if (!over) return onPoint(null);
    const x = ((pointer.x + 1) / 2) * canvas.clientWidth;
    const y = ((1 - pointer.y) / 2) * canvas.clientHeight;
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObjects([collar.mesh, skin])[0];
    // satellites are small, so an invisible ball around them is tested; behind the planet they do not count
    for (const { group, repo } of satellites.list) {
      group.getWorldPosition(v);
      if (ray.ray.distanceToPoint(v) < 0.2 && (!hit || v.distanceTo(camera.position) < hit.distance))
        return onPoint({ repo, x, y });
    }
    const day = hit?.object === collar.mesh ? collar.days[hit.instanceId ?? -1] : undefined;
    onPoint(day && !day.future ? { day, x, y } : null);
  }

  /* ---------- drawing loop ---------- */

  function draw(dt: number) {
    if (!gliding && at === 0) controls.update(dt);
    glide(dt);
    pose(time, dt);
    renderer.render(scene, camera);
    if (moved) point();
  }

  /*
    Slow device: when frames take longer than 24 ms on average, fur shells and resolution go down in turn,
    four steps at most, until it runs smoothly.
  */
  let level = 0;
  let spent = 0;
  let frames = 0;
  function ease(ms: number) {
    frames++;
    spent += ms;
    if (frames < 45 && spent < 2500) return;
    const mean = spent / frames;
    frames = spent = 0;
    if (mean < 24 || level > 3) return;
    level++;
    if (level % 2) dress(Math.round(shells * (level > 1 ? 0.45 : 0.65)));
    else {
      renderer.setPixelRatio(Math.max(0.8, renderer.getPixelRatio() * 0.75));
      resize();
    }
  }

  let raf = 0;
  let last = 0;
  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    const ms = now - last;
    last = now;
    // time in a background tab does not count as slow
    if (ms < 2000) ease(ms);
    const dt = Math.min(0.05, ms / 1000);
    time += dt;
    draw(dt);
  }
  const stop = () => cancelAnimationFrame(raf);

  // less motion: a single frame, and only when something changes
  let queued = 0;
  const queue = () => {
    queued ||= requestAnimationFrame(() => {
      queued = 0;
      draw(1);
    });
  };

  // nothing is drawn while it is off screen
  const seen = new IntersectionObserver(([e]) => {
    stop();
    if (!e.isIntersecting) return;
    if (calm) return queue();
    last = performance.now();
    raf = requestAnimationFrame(frame);
  });
  const watch = new ResizeObserver(() => {
    resize();
    // a resize clears the canvas: draw at once instead of waiting for the next frame, or it flickers
    draw(0);
  });
  const lost = () => {
    stop();
    onLost();
  };

  draw(1);
  seen.observe(canvas);
  watch.observe(canvas);
  if (calm) controls.addEventListener('change', queue);
  addEventListener('pointermove', aim, { passive: true });
  canvas.addEventListener('pointerdown', poke);
  canvas.addEventListener('pointerleave', leave);
  canvas.addEventListener('webglcontextlost', lost);

  canvas.addEventListener('pointerdown', () => {
    if (at === 0) gliding = false;
  });

  return {
    go(to) {
      if (to === at) return;
      at = to;
      gliding = true;
      controls.enabled = at === 0;
      if (calm) queue();
    },
    frame(f) {
      inside = f;
      if (at > SLEEP) gliding = true;
    },
    turn(by) {
      if (at !== 0) return;
      gliding = false;
      camera.position
        .sub(controls.target)
        .applyAxisAngle(new Vector3(0, 1, 0), by)
        .add(controls.target);
      if (calm) queue();
    },
    hop: () => void (hopped = calm ? 1 : 0),
    camera: () => camera.position.toArray(),
    dispose() {
      stop();
      cancelAnimationFrame(queued);
      seen.disconnect();
      watch.disconnect();
      removeEventListener('pointermove', aim);
      canvas.removeEventListener('webglcontextlost', lost);
      controls.dispose();
      scene.traverse((o) => {
        if (!('geometry' in o)) return;
        const mesh = o as Mesh;
        mesh.geometry.dispose();
        [mesh.material].flat().forEach((m) => m.dispose());
      });
      environment.dispose();
      uColor.dispose();
      uGrow.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
