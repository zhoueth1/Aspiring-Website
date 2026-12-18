import { smooth, characterizationStart, peopleStart, peopleEnd, rolloutStart } from './casting-story.ts';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Frame the upper vessel, follow the nozzle down, then turn the whole line. */
export function getCastingFrame(progress: number, aspect: number, reducedMotion = false, captionAbove = false) {
  const p = reducedMotion ? (progress < .115 ? 0 : progress < peopleEnd ? .2 : 1) : progress;
  const approach = smooth(.012, .184, p);
  const detail = smooth(characterizationStart - .012, .411, p) * (1 - smooth(.439, peopleStart+.018, p));
  const close = smooth(peopleStart - .02, peopleStart + .028, p) * (1 - smooth(peopleEnd - .02, peopleEnd + .024, p));
  const retreat = smooth(.796, .944, p);
  const reveal = smooth(.809, .946, p);
  const pullout = reducedMotion ? Number(progress >= rolloutStart) : smooth(.946, .998, p);
  const ratio = Math.max(aspect, .1);
  const narrow = 1 - smooth(.82, 1.45, ratio);
  const opening = Math.max(3.02, (4.47 - narrow * 1.32) / ratio);
  // With a caption above the mold, reserve the top third for the text and
  // fit the full depth of the liquid in the remaining frame.
  const section = Math.max(captionAbove ? 2.39 : 1.82 + narrow * .31, 2.16 / ratio) * (1 - close*.17 - detail*.115*smooth(1.55, 2.1, ratio));
  const complete = Math.max(8.32, 8.65 / ratio);
  // Interpolate magnification logarithmically for a consistent apparent speed.
  const focus = Math.exp(lerp(Math.log(opening), Math.log(section), approach));
  const halfHeight = Math.exp(lerp(Math.log(focus), Math.log(complete), retreat));
  const introY = 9.88 - opening * (.44 + narrow * .06);
  const lift = captionAbove ? Math.max(0, 6.83 - 5.51 - .34 * section) : narrow * section * .235;
  const moldY = 5.51 + detail*.12 + lift * (1 - close);
  const pivotY = lerp(lerp(introY, moldY, approach), 4.22, retreat);
  const pitch = lerp(lerp(.19, .036, approach), .48, reveal);
  return { reveal, pullout, halfHeight, pivotY, pivotZ: reveal * 4.6, pitch };
}
