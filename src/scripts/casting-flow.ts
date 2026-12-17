import * as THREE from 'three';
import { SEN_PORT_ANGLE, SEN_PORT_X, SEN_PORT_Y } from './casting-nozzle.ts';
import { liquidBoundary } from './casting-liquid.ts';

// Illustrative gas transport. Descending bubbles exit on contact with the
// narrow face even though the liquid itself can turn back toward the center.
const jetY = (x: number) => SEN_PORT_Y - (x - SEN_PORT_X) * Math.tan(SEN_PORT_ANGLE);
export const MOLD_WALL = 1.59;
export const IMPINGEMENT_Y = jetY(MOLD_WALL);
type HeightAt = (x: number, z: number, seconds: number) => number;
type Exit = { phase: number; x: number; y: number; z: number; surface: boolean };
type Branch = 'wall' | 'rise' | 'upper' | 'lower' | 'lift';
const samples = 192;
const random = (i: number) => {
  const v = Math.sin(i * 435.23 + 18.6) * 43758.5453;
  return v - Math.floor(v);
};

function trajectory(side: number, branch: Branch, seed: number) {
  const a = random(seed), b = random(seed + 77), c = random(seed + 179);
  const y = (a - .5) * .143;
  const points = [[SEN_PORT_X, SEN_PORT_Y + y], [.38, jetY(.38) + y], [.48, jetY(.48) + y]];
  const offset = (a - .5) * .46;
  const wallBound = branch === 'wall' || branch === 'lower';
  if (branch === 'lift') {
    const x = .55 + b * .74;
    points.push([x, 6.14 + y], [x + .09, 6.47 + y], [x - .13*a, 6.98]);
  } else if (wallBound) {
    // Fan the descending jet out over the wall. A few small bubbles penetrate
    // farther down the face. All paths end beyond it for swept contact testing.
    const drop = branch === 'lower' ? .52 + 1.05*c : .04 + .37*b;
    const hit = IMPINGEMENT_Y - drop;
    const spread = branch === 'lower' ? b : 0;
    points.push([.84,jetY(.84)+offset*.59-drop*.18*spread],
      [1.18,jetY(1.18)+offset*.52-drop*(.21+.34*spread)],
      [1.42,IMPINGEMENT_Y - drop*(.53+.28*spread)], [MOLD_WALL,hit],[1.65,hit-.09]);
  } else {
    points.push([.96, jetY(.96) + offset*.69], [1.31, jetY(1.31) + offset]);
    if (branch === 'rise') {
      points.push([1.48, 5.98 + offset], [1.5, 6.41], [1.46 + b*.06, 6.98]);
    } else {
      const edge = 1.5 - b * .15;
      points.push([edge, 6.03 + offset], [edge - .02, 6.33 + y],
        [1.22, 6.5 + b*.19], [.85, 6.58 + y], [.43 + b*.25, 6.98]);
    }
  }
  const initialZ = (c-.5)*.18;
  const curve = new THREE.CatmullRomCurve3(points.map(([x,y],i) =>
    new THREE.Vector3(side*x,y,initialZ + THREE.MathUtils.smoothstep(i,2,5)*(.035+.17*Math.sin(seed+i*1.2)))), false, 'centripetal');
  const path = new Float32Array((samples + 1) * 3), point = new THREE.Vector3();
  for (let i = 0; i <= samples; i++) {
    curve.getPointAt(i / samples, point);
    point.toArray(path, i*3);
  }
  // Skip samples that cannot reach either boundary. This keeps rechecking
  // the first contact during the change of surface profile inexpensive.
  let first = 1;
  while (first < samples && Math.abs(path[first*3]) < MOLD_WALL - .04 && path[first*3+1] < 6.83 - .12 - .04) first++;
  return { path, side, branch, wallBound, first, length: curve.getLength() };
}

export function buildBubblePaths() {
  const branches: Branch[] = ['wall','wall','wall','wall','lower','lower','rise','lift','lift','lift','upper','upper'];
  return [-1,1].flatMap(side => Array.from({ length: branches.length * 12 },
    (_, i) => trajectory(side, branches[i % branches.length], i + 3)));
}

export function sampleBubblePath(path: Float32Array, phase: number, point: THREE.Vector3) {
  const cursor = THREE.MathUtils.clamp(phase, 0, 1) * samples;
  const a = Math.min(samples - 1, Math.floor(cursor)) * 3, mix = cursor - a / 3;
  return point.set(
    THREE.MathUtils.lerp(path[a], path[a+3], mix),
    THREE.MathUtils.lerp(path[a+1], path[a+4], mix),
    THREE.MathUtils.lerp(path[a+2], path[a+5], mix));
}

/** Swept first contact at birth-relative time, cached for each bubble life. */
export function findBubbleExit(path: Float32Array, radius: number, heightAt: HeightAt, birth: number, duration: number, first = 1): Exit {
  const p = new THREE.Vector3();
  const contact = (t: number) => {
    sampleBubblePath(path, t, p);
    return Math.abs(p.x) + radius >= MOLD_WALL || p.y + radius >= heightAt(p.x, p.z, birth + t * duration);
  };
  for (let i = first; i <= samples; i++) if (contact(i / samples)) {
    let low = (i - 1) / samples, high = i / samples;
    for (let j = 0; j < 12; j++) {
      const mid = (low + high) / 2;
      if (contact(mid)) high = mid; else low = mid;
    }
    contact(high);
    return { phase: high, x: p.x, y: p.y, z: p.z, surface: Math.abs(p.x) + radius < MOLD_WALL };
  }
  throw new Error('Bubble path must intersect a mold boundary');
}

// Camera-facing impostors give small rims an anti-aliased edge without
// tessellating thousands of subpixel spheres. Positions remain in mold space.
function bubbleMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uWater: { value: 0 } },
    transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 local;
      varying vec3 center;
      varying float seed;
      varying float radius;
      void main() {
        center = instanceMatrix[3].xyz;
        radius = instanceMatrix[0].x;
        seed = fract(float(gl_InstanceID) * .61803399);
        float phase = seed*47.0 + uTime*(2.4+seed);
        float angle = 2.2*(seed-.5) + .21*sin(phase);
        float aspect = .94 - 7.*radius + .055*sin(phase*2.);
        local = position.xy * 1.22;
        local = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * local;
        local.y /= aspect;
        vec4 p = modelViewMatrix * vec4(center, 1.);
        p.xy += position.xy * radius * 1.22;
        gl_Position = projectionMatrix * p;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 local;
      varying vec3 center;
      varying float seed;
      varying float radius;
      ${liquidBoundary}
      void main() {
        float wet = smoothstep(-.04,.04,interfaceY(center.x)-center.y);
        float r = length(local) + .075*local.x*local.x*local.y;
        float aa = clamp(fwidth(r)*.48, .025, .55);
        float focus = smoothstep(.02,.245,abs(center.z-.06));
        // A shadowgraph records a dark refracted rim and a transmitted center.
        // Broaden and soften the edge away from the focal plane.
        float blur = .035 + .21*focus + aa;
        float width = .21 + .095*local.y + .06*seed;
        float ring = 1. - smoothstep(width*.22, width*.66 + blur, abs(r-.80));
        float disc = 1.-smoothstep(.86-aa, 1.+aa, r);
        float shadow = (.04*disc + ring*(.82-.48*focus)) * (.42+.58*smoothstep(.003,.013,radius));
        vec3 n = vec3(local,sqrt(max(0.,1.-r*r)));
        float glint = pow(max(0.,dot(n,normalize(vec3(-.36,.52,.8)))),18.);
        float bounce = pow(max(0.,dot(n,normalize(vec3(.24,-.69,.67)))),8.);
        vec3 light = vec3(1.,.85,.46);
        vec3 steel = mix(vec3(.095,.012,.006),light,smoothstep(.74,1.,n.z)*.48 + pow(1.-n.z,1.8)*.75);
        steel += glint*vec3(1.45) + bounce*light*.85;
        float alpha = disc * (.32+.66*smoothstep(.004,.012,radius)) * (1.-.25*smoothstep(.87,1.,n.z));
        gl_FragColor = vec4(mix(steel,vec3(.055),wet),mix(alpha,shadow,wet));
      }
    `,
  });
}

export function createFlow(parent: THREE.Group, heightAt: HeightAt = () => 6.83) {
  const group = new THREE.Group(); parent.add(group);
  const paths = buildBubblePaths(), count = paths.length * 10;
  const geometry = new THREE.PlaneGeometry(2, 2);
  const material = bubbleMaterial();
  const mesh = new THREE.InstancedMesh(geometry, material, count); mesh.name = 'mold-bubbles';
  const ringGeo = new THREE.TorusGeometry(1, .055, 4, 20);
  const popMaterial = new THREE.MeshBasicMaterial({ color: '#fffbe8', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const rings = new THREE.InstancedMesh(ringGeo, popMaterial, count); rings.name = 'contact-ripples';
  for (const object of [mesh, rings]) {
    object.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    object.frustumCulled = false;
    group.add(object);
  }
  const dummy = new THREE.Object3D(), point = new THREE.Vector3(), color = new THREE.Color();
  const particles = Array.from({ length: count }, (_, i) => {
    const { path, branch, length, wallBound, first } = paths[i % paths.length];
    const radius = .004 + random(i)**2.8 * (branch === 'lower' ? .012 : branch === 'lift' ? .021 : .017);
    const duration = length / (.62 + random(i + 9)*.48 + radius*6);
    return { path, radius, wallBound, first, profile: NaN, duration, period: duration + .31, shift: random(i + 36),
      cycle: NaN, exit: null as Exit | null };
  });
  return {
    update(seconds: number, water: number, profile = 0) {
      material.uniforms.uTime.value = seconds;
      material.uniforms.uWater.value = water;
      let pops = 0;
      for (let i = 0; i < count; i++) {
        const particle = particles[i];
        const { path, radius, duration, period, shift } = particle;
        const cycle = Math.floor(seconds / period + shift), birth = (cycle - shift)*period;
        const age = seconds - birth;
        if (!particle.exit || particle.cycle !== cycle || (!particle.wallBound && particle.profile !== profile)) {
          particle.exit = findBubbleExit(path, radius, heightAt, birth, duration, particle.first);
          particle.profile = profile;
          particle.cycle = cycle;
        }
        const exit = particle.exit, elapsed = age - exit.phase * duration;
        sampleBubblePath(path, Math.min(age/duration, exit.phase), point);
        let scale = radius * Math.min(1, Math.max(0,age/.04));
        if (elapsed >= 0) {
          scale = 0;
          // Remove the bubble at first contact. Only a brief surface disturbance remains.
          const lifetime = exit.surface ? .22 : .075;
          if (elapsed < lifetime && radius > .009) {
            if (exit.surface) {
              dummy.position.set(exit.x, heightAt(exit.x,exit.z,seconds)+.005,exit.z);
              dummy.rotation.x = -Math.PI/2;
            } else {
              dummy.position.set(Math.sign(exit.x)*(MOLD_WALL-.003),exit.y,exit.z);
              dummy.rotation.y = Math.PI/2;
            }
            dummy.scale.setScalar(radius + elapsed*.23); dummy.updateMatrix();
            rings.setMatrixAt(pops, dummy.matrix);
            rings.setColorAt(pops++, color.setScalar((1-elapsed/lifetime) * (exit.surface ? .24 : .8)));
            dummy.rotation.set(0,0,0);
          }
        } else {
          // Taper oscillation near the port and both contact boundaries.
          const drift = Math.min(1, age*6, -elapsed*5);
          if (!particle.wallBound) {
            point.x += Math.min(.036*drift, .8*(MOLD_WALL-radius-Math.abs(point.x))) * Math.sin(seconds*6 + i);
          }
          point.y += .032*drift*Math.sin(seconds*5.4 + i*1.3);
          point.z += .04*drift*Math.cos(seconds*4.7 + i);
          // Lateral drift can put the bubble under a neighboring trough.
          if (point.y > 6.65) point.y = Math.min(point.y, heightAt(point.x, point.z, seconds) - radius);
        }
        dummy.position.copy(point);
        dummy.scale.setScalar(scale);
        dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      }
      rings.count = pops;
      mesh.instanceMatrix.needsUpdate = rings.instanceMatrix.needsUpdate = true;
      if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
    },
    dispose() {
      parent.remove(group); mesh.dispose(); rings.dispose();
      geometry.dispose(); ringGeo.dispose(); material.dispose(); popMaterial.dispose();
    },
  };
}
