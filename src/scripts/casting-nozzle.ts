import * as THREE from 'three';
import { liquidBoundary } from './casting-liquid.ts';

export const SEN_PORT_ANGLE = Math.PI / 12;
export const SEN_PORT_X = .29;
export const SEN_PORT_Y = 6.15;

/** Bifurcated refractory SEN, rounded rectangular ports and a closed well bottom.
 * Visual proportions follow Cho et al., AISTech 2016, Fig. 2 / Table 1:
 * https://ccc.illinois.edu/PDF%20Files/Publications/2016_Papers/16_CHO-SM_Nozzle_Port_Angle_Effect_AISTech_reprint%20post.pdf
 * Port roofs and floors descend 15 degrees from horizontal, not the shaft.
 */
export function createNozzle(parent: THREE.Group, texture: THREE.Texture) {
  const group = new THREE.Group(); group.name = 'submerged-entry-nozzle'; parent.add(group);
  const refractory = new THREE.MeshStandardMaterial({ color: '#665d53', roughness: .94, map: texture, bumpMap: texture, bumpScale: .035, side: THREE.DoubleSide });
  const inner = new THREE.MeshStandardMaterial({ color: '#2e2624', roughness: 1, side: THREE.DoubleSide });
  const band = new THREE.MeshStandardMaterial({ color: '#88817a', roughness: .88, map: texture, side: THREE.DoubleSide });
  const lathe = (profile: number[][], material: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 32, Math.PI / 2, Math.PI), material);
    mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); return mesh;
  };
  // Hollow bore, thick mounting collar, straight shank and slag-line sleeve.
  lathe([[.16, 6.35], [.16, 8.3], [.34, 8.3], [.34, 8.11], [.24, 8.05], [.225, 7.18], [.255, 7.08], [.255, 6.55], [.29, 6.36]], refractory);
  lathe([[.257, 6.62], [.267, 6.62], [.267, 7.02], [.257, 7.02]], band);
  // Construct the lower barrel around real openings, including recessed tunnel walls.
  const outerR = .29, innerR = .16, halfHeight = .105, halfWidth = .145, corner = .045;
  const slope = Math.tan(SEN_PORT_ANGLE);
  const ringCount = 96;
  const positions: number[] = [], indices: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => {
    const n = positions.length / 3; positions.push(...a, ...b, ...c, ...d); indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  const point = (theta: number, r: number, y: number) => [Math.cos(theta) * r, y, Math.sin(theta) * r];
  const opening = (theta: number, r: number, sign: number) => {
    const z = Math.sin(theta) * outerR;
    const round = Math.max(0, Math.abs(z) - (halfWidth - corner));
    const h = halfHeight - corner + Math.sqrt(Math.max(0, corner * corner - round * round));
    return SEN_PORT_Y - slope * (Math.abs(Math.cos(theta) * r) - SEN_PORT_X) + sign * h;
  };
  for (let i = ringCount / 2; i < ringCount; i++) {
    const a = i / ringCount * Math.PI * 2, b = (i + 1) / ringCount * Math.PI * 2;
    const open = Math.abs(Math.sin((a + b) / 2) * outerR) < halfWidth;
    for (const r of [outerR, innerR]) {
      if (open) {
        quad(point(a, r, 5.91), point(b, r, 5.91), point(b, r, opening(b, r, -1)), point(a, r, opening(a, r, -1)));
        quad(point(a, r, opening(a, r, 1)), point(b, r, opening(b, r, 1)), point(b, r, 6.36), point(a, r, 6.36));
      } else quad(point(a, r, 5.91), point(b, r, 5.91), point(b, r, 6.36), point(a, r, 6.36));
    }
    if (open) for (const s of [-1, 1]) {
      quad(point(a, innerR, opening(a, innerR, s)), point(b, innerR, opening(b, innerR, s)), point(b, outerR, opening(b, outerR, s)), point(a, outerR, opening(a, outerR, s)));
    }
    const nextOpen = Math.abs(Math.sin(b + Math.PI / ringCount) * outerR) < halfWidth;
    if (open !== nextOpen) quad(point(b, innerR, opening(b, innerR, -1)), point(b, outerR, opening(b, outerR, -1)), point(b, outerR, opening(b, outerR, 1)), point(b, innerR, opening(b, innerR, 1)));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  const headMaterial = refractory.clone(); headMaterial.side = THREE.DoubleSide;
  const head = new THREE.Mesh(geometry, headMaterial); head.castShadow = head.receiveShadow = true; group.add(head);
  lathe([[0, 5.88], [.22, 5.88], [.29, 5.95], [.29, 6.01], [.16, 6.01], [.12, 5.98], [0, 5.98]], inner);
  // Cut the front half away at z=0 to show the bore splitting into two ports.
  const section = (points: number[][], material: THREE.Material, z: number) => {
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), material);
    mesh.position.z = z; group.add(mesh);
  };
  const roof = SEN_PORT_Y + halfHeight;
  const floor = SEN_PORT_Y - halfHeight;
  const pitch = (outerR - innerR) * slope;
  for (const s of [-1,1]) {
    section([[innerR,roof+pitch],[innerR,8.15],[.25,8.15],[.225,7.18],
      [.255,7.08],[.255,6.55],[outerR,6.36],[outerR,roof]].map(([x,y])=>[s*x,y]), refractory, .004);
    section([[s*.224,6.62],[s*.267,6.62],[s*.267,7.02],[s*.224,7.02]], band, .009);
  }
  section([[-outerR,floor],[-innerR,floor+pitch],[0,6.01],[innerR,floor+pitch],
    [outerR,floor],[outerR,5.95],[.22,5.88],[-.22,5.88],[-outerR,5.95]], refractory, .004);
  const stream = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uWater: { value: 0 }, grain: { value: texture } },
    vertexShader: /* glsl */ `
      varying vec2 section;
      void main() {
        section = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 section;
      uniform sampler2D grain;
      ${liquidBoundary}
      void main() {
        float x = section.x, y = section.y;
        float noise = texture2D(grain,vec2(x*2.,y*.38+uTime*.24)).r;
        float core = exp(-x*x*74.) + noise*.4;
        vec3 steel = mix(vec3(.9,.22,.015),vec3(1.,.76,.24),core);
        vec3 water = vec3(.07 + .085*core + noise*.08);
        float wet = smoothstep(-.035,.035,interfaceY(x)-y + 1.5*smoothstep(.93,1.,uWater));
        gl_FragColor = vec4(mix(steel,water,wet),1.);
      }
    `,
  });
  section([[-outerR,roof],[-innerR,roof+pitch],[-innerR,8.15],[innerR,8.15],
    [innerR,roof+pitch],[outerR,roof],[outerR,floor],[innerR,floor+pitch],
    [0,6.01],[-innerR,floor+pitch],[-outerR,floor]], stream, -.008);
  return {
    update(seconds: number, water: number) {
      stream.uniforms.uTime.value = seconds;
      stream.uniforms.uWater.value = water;
    },
  };
}
