import { smooth } from './casting-story.ts';

// Model units. The two representative reductions and coil gauge are exaggerated
// for visibility. Width stays fixed, so length times gauge is conserved.
export const passY = .79, gauge = .032, slabLength = 4.8, slabGauge = .31;
export const stripLength = slabLength * slabGauge / gauge;
export const stands = [
  { z: 14.6, before: slabGauge, after: .14 },
  { z: 17.6, before: .14, after: gauge },
];
export const workRadius = .56, pinchZ = 19.9, pinchY = passY + gauge/2;
export const windingZ = 22.3, payoffZ = 29.3, reelY = 1.7, eye = .46;
export const entryZ = 31.9, entryY = 2.58;
export const pitch = gauge + .002;
export const coilRadius = (length: number) => Math.sqrt(eye*eye + pitch*length/Math.PI);
export const fullRadius = coilRadius(stripLength) + gauge/2;
export const slabTip = 11.17, bite = 14.14, feedStart = 1.053, windStart = 1.128;
const lerp = (a: number, b: number, t: number) => a + (b-a)*t;

export function millGauge(z: number) {
  // Follow the circular entry face up to the nip. The underside stays level.
  for (const stand of stands) {
    const d = stand.z-z;
    if (d <= 0) continue;
    if (d >= workRadius) return stand.before;
    return Math.min(stand.before, stand.after + workRadius - Math.sqrt(workRadius**2 - d*d));
  }
  return gauge;
}

// Integral of the cross-section up to each station. Inverting this table
// tracks the tail without stretching the section still upstream of the rolls.
const step = .005, datum = 9;
const area = new Float64Array(Math.round((pinchZ-datum)/step)+1);
for (let i=1;i<area.length;i++) area[i] = area[i-1]+step*millGauge(datum+(i-.5)*step);
function volume(z: number) {
  const index = Math.min(area.length-1, Math.floor((z-datum)/step));
  return area[index]+(z-datum-index*step)*millGauge(z);
}
function locate(v: number) {
  let low=0, high=area.length-1;
  while (high-low>1) {
    const mid = (low+high)>>1;
    if (area[mid]<=v) low=mid; else high=mid;
  }
  return datum+step*(low+(v-area[low])/(area[high]-area[low]));
}

export function rolledDistance(s: LineState, z: number, thickness: number) {
  const passed=volume(s.head)+(s.leader+s.wound)*gauge-volume(z);
  return Math.max(0,Math.min(slabLength*slabGauge,passed))/thickness;
}

export function lineState(p: number) {
  const wound = stripLength*smooth(windStart,1.218,p);
  const paid = 40*smooth(1.37,1.635,p);
  const remaining = wound-paid, radius = coilRadius(remaining);
  const saddle = smooth(1.22,1.237,p)-smooth(1.347,1.36,p);
  const drive = 1-smooth(1.238,1.256,p), payoff = smooth(1.33,1.346,p);
  const lift = .32*(smooth(1.256,1.268,p)-smooth(1.317,1.33,p));
  const coilZ = lerp(windingZ,payoffZ,smooth(1.268,1.317,p));
  const coilY = reelY+lift;

  // Both straight runs are tangent to the outer wrap. The same free end
  // indexes half a turn from bottom winding to top payoff, with no axis flip.
  const windSpan = windingZ-pinchZ, windRise = reelY-pinchY;
  const windAngle = Math.atan2(windRise,windSpan)-Math.asin(radius/Math.hypot(windSpan,windRise));
  const lead = Math.sqrt(windSpan**2+windRise**2-radius**2);
  const exitSpan = entryZ-payoffZ, exitRise = entryY-reelY;
  const exitAngle = Math.atan2(exitRise,exitSpan)-Math.asin(radius/Math.hypot(exitSpan,exitRise));
  const outerAngle = lerp(windAngle, Math.PI+exitAngle, smooth(1.36,1.37,p));
  const turns = (radius-eye)/pitch;
  const advance = smooth(1,feedStart,p);
  const tip = lerp(slabTip,bite,advance);
  const run = (pinchZ-bite+lead)*smooth(feedStart,windStart,p);
  const head = Math.min(pinchZ,bite+run);
  const leader = Math.max(0,run-(pinchZ-bite));
  const tailVolume = volume(head)+(leader+wound-stripLength)*gauge;
  const tail = locate(Math.min(area[area.length-1],tailVolume));
  const leaderTail = Math.max(0,(tailVolume-area[area.length-1])/gauge);
  return { wound, paid, remaining, radius, saddle, drive, payoff, lift, coilZ, coilY,
    windAngle, exitAngle, outerAngle, turns, advance, tip, head, leader, tail, leaderTail };
}

export type LineState = ReturnType<typeof lineState>;
