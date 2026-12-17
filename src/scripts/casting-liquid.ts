import * as THREE from 'three';

// Shared model-space boundary keeps the meniscus, cutaway and bubbles in sync.
export const liquidBoundary = /* glsl */ `
  uniform float uWater;
  uniform float uTime;
  float interfaceY(float x) {
    return mix(3.78, 7.02, uWater)
      + .038 * sin(x * 4.6 + uTime * 1.8)
      + .02 * sin(x * 8.2 - uTime * 2.1)
      + .009 * sin(x * 17.0 + uTime * 3.0);
  }
`;

export function createLiquidMaterial(level: number, thickness: number, vessel = false) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uWater: { value: 0 },
      level: { value: level }, center: { value: level - thickness / 2 },
      vessel: { value: vessel },
    },
    vertexShader: /* glsl */ `
      attribute float immersion;
      varying float vDepth;
      uniform float center;
      varying vec3 vP;
      varying vec3 vNormal;
      void main() {
        vDepth = immersion;
        vP = position + vec3(0., center, 0.);
        vNormal = normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vP;
      varying vec3 vNormal;
      varying float vDepth;
      uniform bool vessel;
      uniform float level;
      ${liquidBoundary}

      float hash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * .1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }
      float noise(vec2 p) {
        vec2 f = fract(p);
        f = f * f * (3. - 2. * f);
        vec2 i = floor(p);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
                   mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x),f.y);
      }
      float fbm(vec2 p) {
        float sum = 0., a = .5;
        for(int i=0; i<5; i++) {
          sum += a * noise(p);
          p = mat2(1.64,1.32,-1.32,1.64) * p + 13.9;
          a *= .5;
        }
        return sum;
      }
      void main() {
        float t = uTime, x = vP.x, y = vP.y, d = vessel ? level - y : vDepth;
        // The surface skin meets the sides of the shank at the section plane.
        if (!vessel && vP.z > -.30 && abs(x) < .263) discard;
        float wall = max(0., (vessel ? 2.32 : 1.59) - abs(x));
        float lip = exp(-max(d,0.)*18.);
        float top = smoothstep(.2,.95,vNormal.y);
        vec2 st = vec2(x, mix(y, vP.z, top));
        vec2 q = st * vec2(3., 7. - 4.*top);
        float eddy = fbm(q*.51 + vec2(.14*t,-.22*t));
        float swirl = fbm(q + eddy * 3.2 + vec2(0., .19*t));
        float grain = noise(st*vec2(156.,220.) + swirl * 4.);

        // High radiance in the core, steep thermal falloff and broken scale at the edges.
        float heat = .56 + .32 * (swirl-.5) + .19*(eddy-.5) + .052*(grain-.5);
        heat += .19*lip + .03*top - .24*exp(-wall*8.);
        if (vessel) {
          heat += .14 + .24*(swirl-.5) - .23 * pow(clamp(d/.73,0.,1.), 3.);
          float scale = fbm(st * vec2(9.,20.) + eddy*7. + vec2(t*.13,0.));
          heat -= smoothstep(.52,.72,scale) * (.14 + .55*max(top,lip));
        } else {
          float jet = (y-6.15) + (abs(x)-.29)*.268;
          heat += .115 * exp(-9.*abs(jet+(swirl-.5)*.24)) - .11*clamp(d*.57,0.,1.);
          heat += .04*cos(x*3.2)*exp(-d*.6) - .07*exp(-wall*3.);
        }
        vec3 steel = mix(vec3(.17,.024,.009),vec3(.89,.135,.018),smoothstep(.05,.46,heat));
        steel = mix(steel,vec3(1.,.56,.055),smoothstep(.4,.72,heat));
        steel = mix(steel,vec3(1.,.975,.72),smoothstep(.65,.92,heat));
        if (!vessel) {
          // A thin, broken slag cover rides on the steel, with a hot seam below.
          float crust = smoothstep(.30,.65,swirl + .17*(grain-.5));
          vec3 slag = mix(vec3(.12,.082,.067),vec3(.55,.255,.088),crust);
          float cover = 1. - smoothstep(.017,.032,d + .008*(eddy-.5));
          steel = mix(steel, slag, cover*(.95 - .17*grain));
        }
        vec3 color = steel;
        if(!vessel && uWater > 0.) {
          float boundary = interfaceY(x) - y;
          // Diffuse white backlight, faint optical falloff, dark free surface.
          float backlight = .986 - .039*pow(abs(x)/1.59, 2.) - .026*pow(abs(d*.71-1.), 2.);
          backlight += .021*(swirl-.5) + .019*(grain-.5);
          backlight -= .26*exp(-wall*46.) + .13*exp(-abs(d-2.85)*32.);
          backlight -= .39*lip + .16*top + .31*exp(-d*130.);
          color = mix(steel,vec3(backlight),smoothstep(-.019,.019,boundary));
          color *= 1. - .34*exp(-abs(boundary)*102.);
        }
        // Palette is authored in display space.
        gl_FragColor = vec4(color,1.);
      }
    `,
  });
  return material;
}
