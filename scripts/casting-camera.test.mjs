import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getCastingFrame } from '../src/scripts/casting-camera.ts';
import { storyChapters, storyState } from '../src/scripts/casting-story.ts';

const aspects = [.4, .75, 1, 1.8, 2.5];
const chapters = storyChapters(7);
const { casting: overview, mold, water, characterization, cooling, rollout } =
  Object.fromEntries(chapters.map(ch => [ch.id, ch]));

test('the front view includes the pool and ports, and the zoom contains both jets', () => {
  for (const aspect of aspects) {
    const top = getCastingFrame(overview.stop, aspect);
    assert.ok(top.pivotY + top.halfHeight > 9.85 && top.pivotY - top.halfHeight < 6.1);
    assert.equal(top.reveal,0);
    const focus = getCastingFrame(mold.stop, aspect);
    assert.deepEqual(focus, getCastingFrame(water.stop,aspect));
    assert.ok(focus.halfHeight < top.halfHeight);
    const detail = getCastingFrame(characterization.stop, aspect);
    assert.ok(detail.halfHeight <= focus.halfHeight && detail.halfHeight * aspect > 1.59);
    assert.ok(focus.halfHeight * aspect > 1.7);
    assert.ok(focus.pivotY + focus.halfHeight > 6.9 && focus.pivotY - focus.halfHeight < 4.1);
    const final = getCastingFrame(rollout.stop, aspect);
    assert.equal(final.reveal,1); assert.equal(final.pullout,1);
    assert.ok(final.halfHeight * aspect >= 8.4);
    assert.ok(final.halfHeight >= 8);
  }
});

test('scroll is continuous and the rotation finishes before the slab moves', () => {
  for (const aspect of aspects) {
    let previous = getCastingFrame(0, aspect);
    for (let i=1; i<=10000; i++) {
      const p = i/10000, frame = getCastingFrame(p,aspect);
      assert.ok(Object.values(frame).every(Number.isFinite));
      assert.ok(Math.abs(frame.halfHeight / previous.halfHeight - 1) < .002);
      assert.ok(Math.abs(frame.pivotY - previous.pivotY) < .006);
      assert.ok(Math.abs(frame.pivotZ - previous.pivotZ) < .006);
      if (p >= .7) assert.ok(frame.halfHeight >= previous.halfHeight - 1e-12);
      if (storyState(p,7).water > 0) assert.equal(frame.reveal,0);
      if (frame.pullout > 0) assert.equal(frame.reveal,1);
      previous = frame;
    }
  }
});

test('reduced motion uses static views and reverse scrolling gives the same frames', () => {
  for (const aspect of aspects) {
    const samples = chapters.map(c => c.stop);
    const forward = samples.map(p => getCastingFrame(p, aspect));
    for (let i=samples.length-1; i>=0; i--) {
      assert.deepEqual(getCastingFrame(samples[i],aspect),forward[i]);
      const still = samples[i] < mold.start ? 0 : samples[i] < cooling.start ? 1 : samples.length-1;
      const expected = { ...forward[still], pullout: Number(samples[i] >= rollout.start) };
      assert.deepEqual(getCastingFrame(samples[i],aspect,true), expected);
    }
  }
});

test('stacked captions leave room for the highest crest and the mold floor', () => {
  for (const ratio of [.48, .75, 1, 1.22, 1.45, 1.78]) {
    for (const reduced of [false, true]) {
      const frame = getCastingFrame(water.stop,ratio,reduced,true);
      assert.deepEqual(frame,getCastingFrame(mold.stop,ratio,reduced,true));
      const screenY = y => .5 + (frame.pivotY - y)/(2*frame.halfHeight);
      assert.ok(screenY(6.83 + .12) > .30);
      assert.ok(screenY(3.97) < .95);
      assert.ok(frame.halfHeight * ratio > 1.7);
    }
  }
});
