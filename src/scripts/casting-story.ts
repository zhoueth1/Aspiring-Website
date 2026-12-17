// Scroll positions are shared by the chapter links, the camera and the fluid.
// The people chapter has one or more profiles. Its index stays clamped while
// offstage so reversing into the chapter always starts at the closest end.
export const characterizationStart = .38;
export const peopleStart = .463;
export const peopleEnd = .707;
export const rolloutStart = .927;
export const profileStop = (index: number, count: number) =>
  peopleStart + (index + .5) * (peopleEnd - peopleStart) / count;

export function storyChapters(count: number) {
  return [
    { id: 'casting', name: 'Overview', start: 0, stop: 0 },
    { id: 'mold', name: 'Mold flow', start: .115, stop: .2 },
    { id: 'water', name: 'Water model', start: .284, stop: .345 },
    { id: 'characterization', name: 'Bubbles', start: characterizationStart, stop: .421 },
    { id: 'team', name: 'People', start: peopleStart, stop: profileStop(0, count) },
    { id: 'cooling', name: 'Cooling', start: peopleEnd, stop: .894 },
    { id: 'rollout', name: 'Rollout', start: rolloutStart, stop: 1 },
  ];
}

export function smooth(a: number, b: number, p: number) {
  const t = Math.min(Math.max((p - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
}

export function storyState(p: number, count: number) {
  const profile = (p - peopleStart) * count / (peopleEnd - peopleStart);
  const index = Math.min(count - 1, Math.max(0, Math.floor(profile)));
  // The water fills from below and drains in reverse before the caster turns.
  const water = smooth(.241, .333, p) * (1 - smooth(.712, .794, p));
  return { index, water };
}
