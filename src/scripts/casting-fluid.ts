// Illustrative motion, not CFD. Fixed phases prevent frame-to-frame noise flicker.
export type SloshState = { x: number; z: number; vx: number; vz: number };
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
export const createSlosh = (): SloshState => ({ x: 0, z: 0, vx: 0, vz: 0 });

export function disturbSlosh(state: SloshState, dx: number, dz: number) {
  if (!Number.isFinite(dx) || !Number.isFinite(dz)) return;
  state.vx = clamp(state.vx + clamp(dx, -.3, .3) * .24, -.15, .15);
  state.vz = clamp(state.vz + clamp(dz, -.3, .3) * .24, -.15, .15);
}

export function stepSlosh(state: SloshState, dt: number) {
  if (!Number.isFinite(dt) || dt <= 0) return;
  dt = Math.min(dt, .05);
  state.vx += (-14 * state.x - 5 * state.vx) * dt;
  state.vz += (-14 * state.z - 5 * state.vz) * dt;
  state.x = clamp(state.x + state.vx * dt, -.045, .045);
  state.z = clamp(state.z + state.vz * dt, -.045, .045);
}

export function surfaceHeight(x: number, z: number, seconds: number, halfWidth: number, halfDepth: number, slosh?: SloshState) {
  const nx = clamp(x / halfWidth, -1, 1), nz = clamp(z / halfDepth, -1, 1);
  const edge = .012 * Math.pow(Math.max(Math.abs(nx), Math.abs(nz)), 16);
  const wave = .008 * Math.sin(x * 3.1 + seconds * 1.35 + .73)
    + .005 * Math.sin(x * 6.7 - z * 3.4 - seconds * 1.83 + 2.19)
    + .003 * Math.sin(x * 11.3 + z * 7.2 + seconds * 2.43 + 5.07);
  return edge + wave + (slosh ? nx * clamp(slosh.x, -.045, .045) + nz * clamp(slosh.z, -.045, .045) : 0);
}

// The slag layer damps short waves. Phase modulation and passing wave packets
// give the water intermittent crests without frame-dependent random jitter.
export function moldHeight(x: number, z: number, seconds: number, water: number) {
  const t = seconds;
  const phase = .71 * Math.sin(1.23*t + 2.8*x) + .43 * Math.sin(1.73*t - x);
  const surge = .019 * Math.sin(4.4*x + 2.18*t + phase + .6*z)
    + .012 * Math.sin(7.8*x - 3.31*t - .7*phase + 1.2*z)
    + .006 * Math.sin(12.5*x + 4.62*t - 1.6*z);
  const packet = .56 + .44 * Math.sin(4.1*x - 2.27*t + phase);
  const chop = .018 * Math.sin(15.2*x - 6.43*t + 1.7*phase + z)
    + .012 * Math.sin(24.7*x + 8.19*t - phase - 2.6*z)
    + .007 * Math.sin(33.3*x - 9.32*t + 2.3*z);
  const wall = .013 * Math.pow(Math.min(1, Math.abs(x)/1.59), 14);
  const wet = clamp(water, 0, 1);
  return wall + surge * (1 + .72*wet) + chop * packet * (.12 + .88*wet);
}
