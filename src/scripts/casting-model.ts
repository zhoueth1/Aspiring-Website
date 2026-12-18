import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createLiquidMaterial } from './casting-liquid';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createFlow } from './casting-flow';
import { createNozzle } from './casting-nozzle';
import { createWithdrawal, CUT_Z, SLAB_THICKNESS, SLAB_Y } from './casting-withdrawal';
import { createSteelSurface, createSurfaceSparks } from './casting-surface';

/** Seeded surface detail keeps the steel consistent between visits. */
function surfaceTexture(kind: 'steel' | 'hot' | 'grate' | 'logo' | 'plate') {
  const canvas = document.createElement('canvas');
  canvas.width = kind === 'logo' ? 1024 : 512;
  canvas.height = kind === 'logo' ? 384 : 512;
  const ctx = canvas.getContext('2d')!;
  let seed = 1847;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  if (kind === 'plate') {
    ctx.fillStyle = '#171b20'; ctx.fillRect(0,0,512,512);
    ctx.fillStyle = '#d2c9b7'; ctx.font = 'bold 165px Arial'; ctx.fillText('CC',48,206); ctx.fillText('01',48,432);
    ctx.fillStyle = '#df9c22'; ctx.fillRect(350,36,105,432);
    ctx.fillStyle = '#161717';
    for (let i = 0; i < 4; i++) {
      const y = 36 + 108*i;
      ctx.beginPath(); ctx.moveTo(350,y+55); ctx.lineTo(455,y);
      ctx.lineTo(455,y+55); ctx.lineTo(350,y+108); ctx.fill();
    }
  } else if (kind === 'logo') {
    ctx.fillStyle = '#35170f';
    ctx.beginPath(); ctx.moveTo(72, 270); ctx.lineTo(172, 80); ctx.lineTo(202, 80);
    ctx.lineTo(292, 270); ctx.lineTo(226, 270); ctx.lineTo(185, 174); ctx.lineTo(139, 270); ctx.fill();
    ctx.font = '900 94px Arial'; ctx.fillText('ASPIRE', 326, 198);
    ctx.font = '600 48px Arial'; ctx.fillText('L A B S', 332, 264);
  } else if (kind === 'grate') {
    ctx.fillStyle = '#202a2d'; ctx.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 24) for (let y = 0; y < 512; y += 12) {
      ctx.fillStyle = '#070c0e'; ctx.fillRect(x + 3, y + 3, 18, 7);
      ctx.fillStyle = '#768184'; ctx.fillRect(x, y, 2, 12);
    }
  } else {
    // Multi-scale mottling, mill streaks and pits, with tileable noise.
    const pixels = ctx.createImageData(512,512);
    const field = new Float32Array(512*512);
    for (let k=4; k<=512; k*=2) {
      const noise = Float32Array.from({length:k*k}, () => random()-.5);
      const at = (i:number, j:number) => noise[(i%k) + k*(j%k)];
      const weight = k === 512 ? .6 : .37;
      for (let y=0; y<512; y++) for (let x=0; x<512; x++) {
        const u=x*k/512, v=y*k/512, a=Math.floor(u), b=Math.floor(v);
        const top = THREE.MathUtils.lerp(at(a,b),at(a+1,b),u-a);
        const lower = THREE.MathUtils.lerp(at(a,b+1),at(a+1,b+1),u-a);
        field[x+512*y] += weight * THREE.MathUtils.lerp(top,lower,v-b);
      }
    }
    for (let i=0; i<field.length; i++) {
      const v=field[i];
      const oxide = THREE.MathUtils.smoothstep(v,-.57,.2);
      const l = 178 + v * 71;
      pixels.data.set(kind === 'hot' ? [85+oxide*170, 30+oxide*86, 18+oxide*19,255] : [l,l+1,l+2,255], i*4);
    }
    ctx.putImageData(pixels,0,0);
    for (let i = 0; i < 3400; i++) {
      ctx.fillStyle = random() < .45 ? 'rgba(8,0,0,.14)' : 'rgba(255,225,198,.1)';
      ctx.fillRect(random()*512, random()*512, random()*40, random()*1.5);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  if (kind !== 'logo' && kind !== 'plate') { texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(2, 2); }
  texture.anisotropy = 4;
  return texture;
}

export function buildCaster() {
  const root = new THREE.Group();
  const structure = new THREE.Group(); root.add(structure);
  const steelMap = surfaceTexture('steel'), hotMap = surfaceTexture('hot');
  const grateMap = surfaceTexture('grate'), logoMap = surfaceTexture('logo'), plateMap = surfaceTexture('plate');
  const materials = {
    steel: new THREE.MeshStandardMaterial({ color: '#88919a', map: steelMap, metalness: .78, roughness: .44, bumpMap: steelMap, bumpScale: .016 }),
    dark: new THREE.MeshStandardMaterial({ color: '#343d49', map: steelMap, metalness: .71, roughness: .55 }),
    edge: new THREE.MeshStandardMaterial({ color: '#c0c7c9', metalness: .92, roughness: .32, roughnessMap: steelMap }),
    black: new THREE.MeshStandardMaterial({ color: '#12151a', metalness: .35, roughness: .6 }),
    plate: new THREE.MeshStandardMaterial({ map: plateMap, roughness: .58 }),
    copper: new THREE.MeshStandardMaterial({ color: '#f29a5c', map: steelMap, metalness: .75, roughness: .44, bumpMap: steelMap, bumpScale: .012 }),
    yellow: new THREE.MeshStandardMaterial({ color: '#faa92e', map: steelMap, metalness: .45, roughness: .6 }),
    refractory: new THREE.MeshStandardMaterial({ color: '#807064', map: steelMap, bumpMap: steelMap, bumpScale: .05, roughness: .96 }),
    grate: new THREE.MeshStandardMaterial({ color: '#778084', map: grateMap, metalness: .7, roughness: .7 }),
    hot: new THREE.MeshStandardMaterial({ color: '#ec5420', emissive: '#ff4307', emissiveIntensity: 1.5, roughness: .65 }),
    scale: new THREE.MeshStandardMaterial({ color: '#c36233', map: hotMap, emissiveMap: hotMap, emissive: '#ff6324', emissiveIntensity: 1.65, roughness: .88, metalness: .25 }),
  };
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, mat: THREE.Material, group = structure) => {
    const large = w*h > .11 && d > .04;
    const geometry = large ? new RoundedBoxGeometry(w,h,d,1,Math.min(w,h,d,.35)*.045) : new THREE.BoxGeometry(w,h,d);
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); return mesh;
  };
  const rod = (a: number[], b: number[], r: number, mat: THREE.Material, group = structure, segments = 8) => {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b), delta = end.clone().sub(start);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, delta.length(), segments), mat);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.copy(start.add(end).multiplyScalar(.5));
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
    group.add(mesh); return mesh;
  };
  const bolt = (x: number, y: number, z: number, r=.045) => {
    rod([x,y,z], [x,y,z+.018], r*1.36, materials.black, structure, 14);
    rod([x,y,z+.018], [x,y,z+.047], r, materials.edge, structure, 6);
  };
  const beam = (x: number, y: number, z: number, h: number) => {
    box(x, y, z, .18, h, .27, materials.dark);
    box(x, y, z + .17, .42, h, .07, materials.steel);
    box(x, y, z - .17, .42, h, .07, materials.steel);
    box(x, y - h / 2, z, .65, .12, .65, materials.edge);
    for (const dx of [-.23, .23]) for (const dz of [-.23, .23])
      rod([x + dx, y - h / 2 + .06, z + dz], [x + dx, y - h / 2 + .13, z + dz], .045, materials.dark, structure, 6);
  };
  const railing = (a: number[], b: number[], height = .82) => {
    const length = Math.hypot(b[0] - a[0], b[2] - a[2]);
    for (const y of [height, height * .48]) rod([a[0], a[1] + y, a[2]], [b[0], b[1] + y, b[2]], .035, materials.yellow);
    const n = Math.max(1, Math.ceil(length / .9));
    for (let i = 0; i <= n; i++) {
      const x = THREE.MathUtils.lerp(a[0], b[0], i / n), z = THREE.MathUtils.lerp(a[2], b[2], i / n);
      rod([x, a[1], z], [x, a[1] + height, z], .035, materials.yellow);
    }
    rod(a, b, .045, materials.yellow);
  };

  // Tundish: open front section, refractory lining, reinforcing bands and lifting lugs.
  box(0, 8.18, 0, 5.5, .3, 2.1, materials.dark);
  box(0, 8.38, 0, 5.04, .17, 1.7, materials.refractory);
  box(0, 8.965, -.94, 4.98, 1.27, .2, materials.steel);
  for (const side of [-1, 1]) {
    box(side * 2.62, 8.965, 0, .26, 1.27, 2.1, materials.steel);
    box(side * 2.4, 8.92, 0, .17, 1.28, 1.73, materials.refractory);
    rod([side * 2.9, 8.2, -.7], [side * 2.9, 9.6, -.7], .1, materials.edge);
    box(side * 2.9, 9.55, -.7, .5, .12, .3, materials.yellow);
  }
  for (const x of [-2, -1, 0, 1, 2]) box(x, 8.93, -1.08, .1, 1.5, .09, materials.edge);
  const tundishFront = box(0, 9.04, 1.013, 4.98, 1.18, .135, materials.steel.clone(), root);
  const frontMaterial = tundishFront.material as THREE.MeshStandardMaterial;
  frontMaterial.transparent = true;
  frontMaterial.depthWrite = false;
  tundishFront.castShadow = false;
  // Treat the tundish as a constant-level reservoir; no ladle inflow is shown.
  const tundishFloor = 8.38 + .17 / 2, tundishRim = 8.92 + 1.28 / 2;
  const steelDepth = (tundishRim - tundishFloor) * 2 / 3;
  const tundishSurface = createSteelSurface(root, 4.65, 1.65, tundishFloor + steelDepth, steelDepth, createLiquidMaterial(tundishFloor + steelDepth, steelDepth, true));
  const pool = tundishSurface.mesh;
  // Cut face exposes the refractory courses, shell sill and slide-gate stack.
  for (let i=0; i<22; i++) {
    const x = (i - 10.5)*.24;
    box(x,8.37,.93,.237,.163,.17, materials.refractory);
    if (i%2) bolt(x,8.17,1.055,.042);
  }
  for (const y of [8.04,8.28]) box(0,y,1.055,5.55,.032,.075,materials.steel);
  box(0,9.598,-.95,4.89,.069,.27,materials.edge);
  box(0,9.54,-.806,5.01,.045,.038,materials.dark);
  for(let i=0;i<23;i++) {
    const x = (i-11)*.21;
    box(x,9.38,-.795,.207,.31,.09,materials.refractory);
  }
  box(0,7.98,.05,1.42,.16,1.3,materials.steel);
  box(0,7.82,.13,1.15,.16,1.02,materials.dark);
  for (const y of [7.72,7.62,7.33,7.23]) rod([0,y,0],[0,y+.065,0],y>7.6?.46:.327,materials.edge,structure,36);
  for (const side of [-1,1]) {
    const x=side*2.62;
    for (let i=0; i<6; i++) box(side*2.41,8.48+i*.191,.89,.185,.187,.12,materials.refractory);
    for (const y of [8.31,8.89,9.45]) {
      box(x,y,0,.325,.09,2.21,materials.dark);
      bolt(x,y,1.11);
    }
    box(x,9.64,0,.35,.08,2.17,materials.edge);
    for(const dx of [.32,.54]) bolt(side*dx,7.97,.704);
    // End trunnions and bearing blocks under the lifting saddles.
    rod([side*2.67,8.87,0],[side*3.41,8.87,0],.17,materials.edge,structure,32);
    box(side*3.18,8.315,0,.46,.69,.59,materials.dark);
    box(side*3.18,8.85,0,.46,.38,.61,materials.steel);
    for(const y of [8.04,8.34,8.83]) for(const dx of [-.12,.12]) bolt(side*3.18+dx,y,.309);
    box(side*3.18,8.84,.36,.48,.036,.16,materials.edge);
    box(side*3.18,8.12,.32,.29,.29,.015,materials.plate);
    // Stiffeners and the back edge of the tundish carriage.
    for(let i=0; i<=4; i++) {
      const xx=side*(.86+i*.394);
      box(xx,7.925,.2,.065,.19,1.37,materials.steel);
    }
    box(side*1.73,7.795,.14,2.15,.07,1.56,materials.dark);
    box(side*1.73,7.81,.935,2.14,.025,.034,materials.edge);
  }
  for (const x of [-2.95, 2.95]) {
    beam(x, 4.1, -.75, 8.15);
    box(x, 7.845, -.16, .5, .25, 2.18, materials.steel);
  }
  box(0, 7.87, -.75, 6.3, .32, .34, materials.steel);
  rod([-2.8, 3.5, -.75], [2.8, 7.8, -.75], .065, materials.dark);
  rod([2.8, 3.5, -.75], [-2.8, 7.8, -.75], .065, materials.dark);

  // SEN and mold are cut away toward the viewer to expose both rolls on each side.
  const nozzle = createNozzle(root, steelMap);
  for (const side of [-1, 1]) {
    box(side * 1.84, 5.45, 0, .27, 3.1, 1.1, materials.copper);
    box(side * 2.06, 5.45, 0, .16, 3.25, 1.3, materials.steel);
    for (let y = 4.1; y < 6.9; y += .38) {
      box(side * 2.16, y, .7, .16, .11, .12, materials.edge);
      rod([side * 2.24, y, .1], [side * 2.42, y, .1], .055, materials.copper);
    }
    rod([side * 2.4, 4, -.5], [side * 2.4, 7.1, -.5], .09, materials.edge);
    rod([side * 2.4, 7.1, -.5], [side * 3.3, 7.1, -.5], .09, materials.edge);
  }
  box(0, 5.45, -.51, 3.41, 3.1, .12, materials.copper);
  const moldSurface = createSteelSurface(root, 3.18, .93, 6.83, 2.86, createLiquidMaterial(6.83, 2.86), true);
  const sparks = createSurfaceSparks(root, [tundishSurface, moldSurface]);
  const shell = materials.scale.clone();
  shell.emissiveMap = steelMap;
  const wetShell = new THREE.Color('#333333');
  for (const x of [-1.64, 1.64]) box(x, 5.4, .06, .1, 2.85, .82, shell);
  for (const y of [3.86, 6.98]) box(0, y, -.84, 4.6, .17, .97, materials.dark);

  for (const side of [-1,1]) {
    const x = (u:number) => side*u;
    // Copper plates and removable water jackets with machined edge strips.
    box(x(1.705),5.45,.565,.034,3,.025,materials.edge);
    box(x(1.954),5.45,.575,.038,3,.065,materials.dark);
    box(x(2.095),5.45,.67,.218,3.17,.08,materials.dark);
    for (let i=0;i<8;i++) {
      const y=4.1+i*.38;
      box(x(2.056),y,.72,.23,.29,.09,materials.steel);
      bolt(x(2.035),y,.766,.06);
      bolt(x(1.829),y,.556,.038);
      box(x(1.812),y-.17,.559,.155,.015,.034,materials.dark);
      rod([x(2.3),y-.05,.1],[x(2.3),y+.05,.1],.09,materials.dark);
    }
    for(const y of [3.95,7]) {
      box(x(1.96), y, 0,.54,.11,1.57,materials.steel);
      for(const dx of [1.78,2.13]) bolt(x(dx),y,.788,.04);
    }
    for (const y of [4.15,4.36,5.83,6.68,6.84,7.05]) {
      rod([x(2.4),y-.038,-.5],[x(2.4),y+.038,-.5],.139,materials.steel,structure,16);
    }
    // Paired service manifolds, raised flanges and hold-down straps.
    for (const pipe of [3.62,3.93,4.47]) {
      const r=pipe>4?.17:.104;
      rod([x(pipe),.4,-1.16],[x(pipe),7.53,-1.16],r,materials.steel,structure,24);
      for(const y of [3.8,5.74,6.92,7.07,7.43]) {
        rod([x(pipe),y-.032,-1.16],[x(pipe),y+.032,-1.16],r*1.42,materials.edge,structure,20);
      }
      for(const y of [6.22,6.34]) rod([x(pipe),y,-1.16],[x(pipe),y+.06,-1.16],r*1.02,materials.yellow,structure,24);
    }
    for(const y of [5.1,6.58,7.43]) {
      box(x(3.88),y,-.865,1.76,.159,.135,materials.dark);
      for(let i=0;i<6;i++) bolt(x(3.18+i*.274),y,-.794);
    }
    // The steel ledge butts against the grating at x=4. Overlapping their
    // top faces causes depth fighting as the camera pans over the shoulders.
    box(x(4.405),7.63,-.66,.81,.18,1.7,materials.steel);
    box(x(4.6),3.8,-1.63,.24,7.6,.26,materials.dark);
    box(x(4.425),7.83,-.62,.85,.22,1.84,materials.dark);
    railing([x(4),7.75,.32],[x(4.8),7.75,.32]);
    box(x(4.4),7.82,.41,.8,.17,.08,materials.yellow);
    rod([x(4.47),8.41,-1.18],[x(4.47),7.94,-1.18],.095,materials.steel,structure,22);
    for (const y of [8.17,8.41]) {
      rod([x(3.7),y,-1.18],[x(4.47),y,-1.18],.095,materials.steel,structure,22);
    }
    // Inspection stringers and backing plates.
    box(x(2.95),6.4,-.52,.29,2.52,.07,materials.steel);
    for(let i=0;i<8;i++) bolt(x(2.95),5.3+i*.31,-.476);
    for(const y of [7.47,7.59]) rod([x(.41),y,-.24],[x(2.95),y,-.24],.036,materials.edge,structure,14);
  }

  // Cast strand: a rectangular cross section follows the bending segment into the table.
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 4.02, 0), new THREE.Vector3(0, 3.05, .06),
    new THREE.Vector3(0, 1.64, .8), new THREE.Vector3(0, SLAB_Y, 2.55),
    new THREE.Vector3(0, SLAB_Y, 3.14), new THREE.Vector3(0, SLAB_Y, CUT_Z),
  ]);
  const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
  const ringCount = 80;
  for (let i = 0; i <= ringCount; i++) {
    const t = i / ringCount, point = path.getPointAt(t), tangent = path.getTangentAt(t);
    const normal = new THREE.Vector3(0, tangent.z, -tangent.y).normalize().multiplyScalar(SLAB_THICKNESS / 2);
    for (const [x, sign] of [[-1.5, 1], [1.5, 1], [1.5, -1], [-1.5, -1]]) {
      positions.push(x, point.y + normal.y * sign, point.z + normal.z * sign);
      uvs.push(x / 3 + .5, t * 3);
    }
    if (i < ringCount) for (let j = 0; j < 4; j++) {
      const a = i * 4 + j, b = i * 4 + (j + 1) % 4;
      // Outward winding keeps the glowing underside invisible through the exit.
      indices.push(a, b + 4, b, a, a + 4, b + 4);
    }
  }
  const strandGeo = new THREE.BufferGeometry();
  strandGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  strandGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  strandGeo.setIndex(indices); strandGeo.computeVertexNormals();
  const strandMat = materials.scale.clone();
  const strand = new THREE.Mesh(strandGeo, strandMat); strand.castShadow = true; root.add(strand);

  const rollers: {mesh: THREE.Mesh; direction: number}[] = [];
  // Space rolls by arc length and align each bearing with its local tangent.
  const pairs = 11, radius = .17, offset = SLAB_THICKNESS/2 + radius + .003;
  for (let i = 0; i < pairs; i++) {
    const t = (i + .5) / pairs, p = path.getPointAt(t), tangent = path.getTangentAt(t);
    const normal = new THREE.Vector3(0, tangent.z, -tangent.y).normalize();
    const angle = Math.atan2(normal.z, normal.y);
    for (const side of [-1, 1]) {
      const y = p.y + normal.y * offset * side, z = p.z + normal.z * offset * side;
      const roller = rod([-1.82, y, z], [1.82, y, z], radius, materials.steel, root, 24);
      rollers.push({ mesh: roller, direction: -side });
      for (const x of [-1.87, 1.87]) {
        box(x, y, z, .21, .36, .32, materials.dark).rotation.x = angle;
        rod([x - .14, y, z], [x + .14, y, z], .1, materials.edge);
      }
    }
    for (const x of [-2.1, 2.1]) {
      box(x, p.y, p.z, .25, .98, .32, materials.steel).rotation.x = angle;
      if (i % 3 === 0) rod([x, p.y, p.z], [x, .1, p.z], .09, materials.dark);
    }
  }

  // Shroud the last pinch roll and the cut face within the stand, upstream
  // of the first exposed table roller. The lower slot stays clear for the slab.
  const standFront = CUT_Z + .54;
  const cutFace = new THREE.Mesh(new THREE.PlaneGeometry(3, SLAB_THICKNESS), materials.black);
  cutFace.position.set(0, SLAB_Y, CUT_Z - .005);
  structure.add(cutFace);
  // Leave the pinch roller a cavity inside its guard.
  box(0,1.578,CUT_Z,3.52,.224,1.08,materials.dark);
  box(0,1.288,CUT_Z+.376,3.52,.356,.328,materials.dark);
  box(0,1.56,standFront,3.56,.19,.07,materials.steel);
  box(0,1.165,standFront,3.42,.09,.04,materials.edge);
  for (const side of [-1,1]) {
    box(side*1.88,.87,CUT_Z+.28,.46,1.74,.64,materials.steel);
    box(side*1.88,1.36,standFront+.09,.48,.49,.09,materials.dark);
    for (const y of [1.2,1.52]) for (const dx of [-.14,.14]) bolt(side*1.88+dx,y,standFront+.14);
    box(side*1.4,1.33,standFront+.02,.42,.115,.05,materials.yellow);
  }
  for (let x=-1.05; x<=1.06; x+=.35) box(x,1.35,standFront+.02,.06,.25,.09,materials.steel);

  // Roller table, drive motors, bearings, foundation and inspection walkways.
  for (let z = 4.5; z <= 11.4; z += .62) {
    const roller = rod([-1.85, .56, z], [1.85, .56, z], .23, materials.steel, root, 32);
    rollers.push({ mesh: roller, direction: 1 });
    for (const x of [-1.98, 1.98]) box(x, .56, z, .26, .45, .48, materials.dark);
    rod([2.1, .56, z], [2.43, .56, z], .15, materials.edge);
    box(2.55, .56, z, .35, .31, .29, materials.dark);
    if (Math.round((z - 4.5) / .62) % 2 === 0) {
      for (const x of [-1.9, 1.9]) beam(x, .06, z, .12);
      for (const x of [-1.76,1.7]) rod([x, .56, z], [x+.06, .56, z], .241, materials.edge, structure, 32);
    }
  }
  for (const x of [-2, 2]) box(x, .2275, 7.965, .22, .215, 7.38, materials.steel);
  for (const x of [-3.35, 3.35]) {
    box(x, .24, 6.1, 1.23, .14, 11, materials.grate);
    const outside=x+Math.sign(x)*.59;
    railing([outside,.31,x<0?7.94:1],[outside,.31,11.6]);
    for (let z = 1; z < 11.6; z += 1.5) box(x, .1, z, .75, .23, .16, materials.dark);
  }
  // Elevated service decks and access stair, with real guardrails and kick plates.
  for (const x of [-3.3, 3.3]) {
    box(x, 7.65, 0, 1.4, .14, 3, materials.grate);
    railing([x + Math.sign(x) * .7, 7.75, -1.5], [x + Math.sign(x) * .7, 7.75, 1.5]);
    railing([x - .6, 7.75, -1.5], [x + .6, 7.75, -1.5]);
    beam(x, 3.8, -1.3, 7.6);
  }
  // The stair meets the leading edge of the deck, clear of the carriage.
  const stairZ = (i:number)=>1.675+(18-i)*.35;
  const stairY = (i:number)=>.455+i*.382;
  for (let i=0;i<19;i++) box(-3.35,stairY(i),stairZ(i),1.05,.1,.35,materials.grate);
  for (const x of [-3.92,-2.78]) {
    rod([x,stairY(0)+.8,stairZ(0)], [x,8.52,1.5], .04, materials.yellow);
    rod([x,stairY(0),stairZ(0)], [x,7.69,1.5], .08, materials.steel);
    for(let i=0;i<19;i+=3) rod([x,stairY(i),stairZ(i)], [x,stairY(i)+.8,stairZ(i)], .035, materials.yellow);
  }
  // Pipework, flanged connections and cooling headers.
  for (const side of [-1, 1]) {
    rod([side * 2.55, .5, -.85], [side * 2.55, 6.7, -.85], .12, materials.edge);
    for (const y of [1.2, 3.5, 5.7]) {
      rod([side * 2.55, y - .05, -.85], [side * 2.55, y + .05, -.85], .2, materials.dark);
      rod([side * 2.55, y, -.85], [side * 1.9, y, -.45], .06, materials.edge);
    }
  }
  box(3.32, 1.005, 9.5, .55, 1.39, .4, materials.steel);
  for (let i = 0; i < 3; i++) box(3.32 + (i - 1) * .13, 1.33, 9.715, .055, .055, .02, i === 0 ? materials.hot : materials.yellow);

  const advanceSlab = createWithdrawal(root, materials.hot, materials.scale, logoMap);
  const moldLight = new THREE.PointLight('#ff6024', 9, 4.8, 2); moldLight.position.set(-.42, 6.05, 1.67); root.add(moldLight);
  const poolLight = new THREE.PointLight('#ff6c1d', 28, 5.4, 2);
  poolLight.position.set(0,9.5,.51); root.add(poolLight);
  const flow = createFlow(root, moldSurface.heightAt);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9, 14), new THREE.MeshStandardMaterial({ color: '#192023', roughness: .95, metalness: .15 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, -.12, 5.3); floor.receiveShadow = true; root.add(floor);
  const hazeCanvas = document.createElement('canvas'); hazeCanvas.width = hazeCanvas.height = 128;
  const hazeContext = hazeCanvas.getContext('2d')!;
  const hazeGradient = hazeContext.createRadialGradient(64, 64, 0, 64, 64, 64);
  hazeGradient.addColorStop(0, 'rgba(205,215,214,.35)');
  hazeGradient.addColorStop(.35, 'rgba(170,186,185,.18)'); hazeGradient.addColorStop(1, 'rgba(170,186,185,0)');
  hazeContext.fillStyle = hazeGradient; hazeContext.fillRect(0, 0, 128, 128);
  const hazeTexture = new THREE.CanvasTexture(hazeCanvas);
  const glow = (y:number, z:number, width:number, height:number) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: hazeTexture, color: '#ff6b17', blending: THREE.AdditiveBlending,
      transparent: true, depthWrite: false, toneMapped: false,
    }));
    sprite.position.set(0,y,z); sprite.scale.set(width,height,1);
    root.add(sprite); return sprite;
  };
  const poolGlow = glow(9.1,1.35,8.5,3.15);
  const moldGlow = glow(6.27,1.14,6.9,3.95);
  const steam = new THREE.Group(); root.add(steam);
  for (let i = 0; i < 18; i++) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: hazeTexture, transparent: true, opacity: .3, depthWrite: false, color: '#c4d3d4' }));
    steam.add(sprite);
  }

  // Batch stationary details by material: hundreds of bolts/rails, a handful of draws.
  structure.updateMatrixWorld(true);
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  structure.traverse(object => {
    if (object instanceof THREE.Mesh) {
      const geometry = (object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone()).applyMatrix4(object.matrixWorld);
      const list = buckets.get(object.material) ?? []; list.push(geometry); buckets.set(object.material, list);
      object.geometry.dispose();
    }
  });
  structure.clear();
  for (const [material, geometries] of buckets) {
    const merged = mergeGeometries(geometries, false);
    if (merged) { const mesh = new THREE.Mesh(merged, material); mesh.castShadow = mesh.receiveShadow = true; structure.add(mesh); }
    geometries.forEach(g => g.dispose());
  }
  const hotCopper = materials.copper.color.clone(), wetCopper = new THREE.Color('#777777');
  const hotLight = moldLight.color.clone();
  const updateLiquids = (seconds: number, dt: number, water: number, reduced: boolean, reveal: number) => {
    nozzle.update(seconds, water);
    tundishSurface.update(seconds, dt);
    const wet = moldSurface.update(seconds, dt, water);
    sparks.update(seconds, !reduced && water < 1, water);
    flow.update(seconds, water, wet);
    materials.copper.color.lerpColors(hotCopper, wetCopper, water);
    moldLight.intensity = 9*(1-water);
    poolLight.intensity = 28*(1-water);
    strandMat.emissiveIntensity = materials.scale.emissiveIntensity*(1-water);
    shell.emissive.lerpColors(hotLight,wetShell,water);
    shell.emissiveIntensity = .92 - water*.62;
    shell.color.setRGB(1-water,1-water,1-water);

    poolGlow.material.opacity = (.94 + Math.sin(seconds*3)*.04)*(1-reveal)*(1-water);
    moldGlow.material.opacity = .61*(1-water);
  };
  return { root, steelMap, rollers, flow, advanceSlab, pool, tundishSurface, updateLiquids, tundishFront, steam,
    textures: [steelMap, hotMap, grateMap, logoMap, plateMap, hazeTexture] };
}
