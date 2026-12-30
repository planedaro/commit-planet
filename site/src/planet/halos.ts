/**
 * Halos. They only add light to the colour and never touch the alpha of the canvas, so the page behind stays visible.
 * That is why every light gets a soft dot around it instead of a bloom pass.
 */
import {
  BufferGeometry,
  Color,
  CustomBlending,
  DstAlphaFactor,
  Float32BufferAttribute,
  Mesh,
  OneFactor,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  Vector3,
  ZeroFactor,
  type IUniform,
} from 'three';

export interface Halo {
  at: Vector3;
  /** when given, the halo shows only while this direction faces the camera (cubes behind the planet do not glow) */
  normal?: Vector3;
  color: Color;
  size: number;
  strength: number;
}

const LIGHT_ONLY = {
  blending: CustomBlending,
  blendSrc: OneFactor,
  blendDst: OneFactor,
  blendSrcAlpha: ZeroFactor,
  blendDstAlpha: OneFactor,
  depthWrite: false,
  transparent: true,
} as const;

const VERT = /* glsl */ `
attribute float aSize, aPower;
attribute vec3 aColor, aNormal;
uniform float uScale, uDim;
varying vec3 vColor;
varying float vPower;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.);
  vec3 v = normalize(cameraPosition - w.xyz);
  float facing = length(aNormal) > 0. ? smoothstep(-.1, .5, dot(normalize(mat3(modelMatrix) * aNormal), v)) : 1.;
  vColor = aColor;
  vPower = aPower * facing * uDim;
  vec4 m = viewMatrix * w;
  gl_Position = projectionMatrix * m;
  gl_PointSize = min(512., aSize * uScale / -m.z);
}`;

const FRAG = /* glsl */ `
varying vec3 vColor;
varying float vPower;
void main() {
  float a = max(0., 1. - length(gl_PointCoord - .5) * 2.);
  gl_FragColor = vec4(vColor * vPower * (a * a * a + .5 * a * a * a * a * a * a), 1.);
}`;

export type Halos = Points<BufferGeometry, ShaderMaterial>;

export function makeHalos(list: Halo[]): Halos {
  const g = new BufferGeometry();
  const put = (name: string, size: number, of: (h: Halo) => number[]) =>
    g.setAttribute(name, new Float32BufferAttribute(list.flatMap(of), size));
  put('position', 3, (h) => h.at.toArray());
  put('aNormal', 3, (h) => (h.normal ?? new Vector3()).toArray());
  put('aColor', 3, (h) => h.color.toArray());
  put('aSize', 1, (h) => [h.size]);
  put('aPower', 1, (h) => [h.strength]);
  const points = new Points(
    g,
    new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uScale: { value: 1 }, uDim: { value: 1 } },
      ...LIGHT_ONLY,
    }),
  );
  points.frustumCulled = false;
  points.renderOrder = 5;
  return points;
}

/** The thin glow of air around the planet: one plane that always faces the camera. */
export function makeAir(uTime: IUniform, color: string): Mesh {
  const mesh = new Mesh(
    new PlaneGeometry(5.2, 4.7),
    new ShaderMaterial({
      ...LIGHT_ONLY,
      uniforms: { uTime, uAir: { value: new Color(color) } },
      vertexShader: /* glsl */ `
varying vec2 vP;
void main() {
  vP = uv * 2. - 1.;
  vec4 m = viewMatrix * modelMatrix * vec4(0., -.05, 0., 1.);
  m.xy += position.xy;
  gl_Position = projectionMatrix * m;
}`,
      fragmentShader: /* glsl */ `
varying vec2 vP;
uniform float uTime;
uniform vec3 uAir;
void main() {
  float a = max(0., 1. - length(vP));
  gl_FragColor = vec4(uAir * .8 * a * a * (.42 + .1 * sin(uTime * .8)), 1.);
}`,
    }),
  );
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * Makes the fur opaque. Its edges are written half transparent (alphaToCoverage) to look soft, which leaves the canvas
 * half transparent there too, and the page would shine through as specks. This single draw doubles the alpha of every
 * covered pixel four times, up to fully opaque. Empty pixels and the colours stay as they are.
 */
export function makeSolid(): Mesh {
  const g = new BufferGeometry();
  // a triangle over the whole screen, four times
  const cover = [-1, -1, 0, 3, -1, 0, -1, 3, 0];
  g.setAttribute('position', new Float32BufferAttribute([...cover, ...cover, ...cover, ...cover], 3));
  const mesh = new Mesh(
    g,
    new ShaderMaterial({
      ...LIGHT_ONLY,
      blendSrc: ZeroFactor,
      blendSrcAlpha: DstAlphaFactor,
      depthTest: false,
      vertexShader: 'void main() { gl_Position = vec4(position, 1.); }',
      fragmentShader: 'void main() { gl_FragColor = vec4(1.); }',
    }),
  );
  mesh.frustumCulled = false;
  // after the solid parts, before the lights
  mesh.renderOrder = -2;
  return mesh;
}
