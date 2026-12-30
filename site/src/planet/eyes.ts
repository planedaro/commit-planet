/** The eyes: each is a single dome. Iris, pupil, sparkles and eyelid are drawn in the shader. */
import { Color, Matrix4, Mesh, ShaderMaterial, SphereGeometry, Vector2, Vector3 } from 'three';
import { HASH, LIGHTS, type Uniforms } from './fur';
import type { Look } from './look';

const VERT = /* glsl */ `
varying vec2 vUv2;
varying vec3 vN, vV;
void main() {
  vUv2 = position.xy;
  vec4 w = modelMatrix * vec4(position, 1.);
  vN = normalize(mat3(modelMatrix) * normal);
  vV = normalize(cameraPosition - w.xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = /* glsl */ `${LIGHTS}${HASH}
uniform vec2 uLook;
uniform vec3 uIris, uBright, uFibre, uEdge, uDepth, uLid, uSleep;
uniform float uShut, uGlow, uSide, uWide;
varying vec2 vUv2;
varying vec3 vN, vV;
float s(float a, float b, float x) { return smoothstep(0., 1., (x - a) / (b - a)); }
void main() {
  vec2 p = vUv2;
  float rad = length(p), up = s(.4, -.9, p.y);
  vec2 q = p - uLook * (1. - rad * rad * .5);
  float ang = atan(q.y, q.x), pup = length(q / vec2(.5, .62) / uWide);
  float fib = .5 + .5 * sin(ang * 46. + 3. * sin(ang * 7.));
  vec3 c = mix(uIris, uBright, up * .9);
  c = mix(c, uFibre, s(1.45, 1., pup) * fib * .45);
  c = mix(c, uEdge, s(.72, .95, rad) * .85);
  c = mix(c, vec3(.001, .0056, .0048), s(.93, .985, rad));
  c = mix(c, vec3(.0006, .0024, .0021), s(1.04, .96, pup));
  c = mix(c, uDepth, s(.98, .3, pup) * s(.1, -.6, p.y) * .55);
  vec3 col = c * 1.25;
  vec2 l = uLook * .35;
  float spark = 0.;
  spark = max(spark, s(.33, .29, length(p - l - vec2(-.3, .38))));
  spark = max(spark, s(.18, .145, length(p - l - vec2(.24, -.3))));
  spark = max(spark, s(.1, .075, length(p - l - vec2(.33, .22))));
  col = mix(col, vec3(1.6), spark);
  // the eyelid comes down from above; when shut it leaves a curved line that glows during sleep
  float line = -.42 + .34 * p.x * p.x, lidY = mix(1.25, line, uShut) + .12 * (1. - uShut) * p.x * uSide, lid = s(-.015, .015, p.y - lidY) + s(.96, 1., uShut);
  vec4 r = hash(vec3(floor(p * vec2(46., 30.)), 2.));
  vec3 skin = shade(uLid * (1. + .8 * r.x), normalize(vN), normalize(vV), .85, .02);
  float e = abs(p.y - lidY), lash = s(.075, .045, e) * s(1., .8, abs(p.x)) * s(.02, .1, uShut);
  skin = mix(skin, mix(vec3(.003), uSleep, uGlow), lash);
  gl_FragColor = vec4(mix(col, skin, clamp(max(lid, lash), 0., 1.)), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const RADIUS = 0.2;

export function makeEyes(places: { eyes: number[][]; eyeNormals: number[][] }, shared: Uniforms, look: Look) {
  const dome = new SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2);
  const uniforms = {
    /** where it looks, how far the lid is shut (0 open, 1 shut), the glow of the sleeping line */
    uLook: { value: new Vector2() },
    uShut: { value: 0 },
    uGlow: { value: 0 },
    uWide: { value: 1 },
    uIris: { value: new Color(look.eyes.iris) },
    uBright: { value: new Color(look.eyes.bright) },
    uFibre: { value: new Color(look.eyes.fibre) },
    uEdge: { value: new Color(look.eyes.rim) },
    uDepth: { value: new Color(look.eyes.depth) },
    uLid: { value: new Color(look.cat.lid_fur).multiplyScalar(1.15) },
    uSleep: { value: new Color(look.collar.sleep).multiplyScalar(1.75) },
  };
  const meshes = places.eyes.map(([px, py, pz], i) => {
    const [nx, ny, nz] = places.eyeNormals[i];
    const z = new Vector3(nx, ny, nz);
    const x = new Vector3(0, 1, 0).cross(z).normalize();
    const y = z.clone().cross(x);
    const mesh = new Mesh(
      dome,
      new ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: { ...shared, ...uniforms, uSide: { value: i ? 1 : -1 } },
      }),
    );
    mesh.matrixAutoUpdate = false;
    mesh.matrix = new Matrix4()
      .makeBasis(x.multiplyScalar(RADIUS), y.multiplyScalar(RADIUS * 1.12), z.multiplyScalar(0.1))
      .setPosition(px, py, pz);
    return mesh;
  });
  return { meshes, uniforms };
}
