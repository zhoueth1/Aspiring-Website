import { test } from 'node:test';
import assert from 'node:assert/strict';
import { storyChapters, profileStop, storyState, peopleStart, peopleEnd } from '../src/scripts/casting-story.ts';

test('every chapter and every profile link lands on the intended content', () => {
  for (const count of [1, 7, 10]) {
    const chapters = storyChapters(count);
    assert.deepEqual(chapters.map(c => c.id), ['casting', 'mold', 'water', 'characterization', 'team', 'cooling', 'rollout', 'rolling', 'coiling', 'transfer', 'galvanizing']);
    for (const { start, stop } of chapters) {
      assert.equal(chapters.findLast(ch => ch.start <= stop).start, start);
    }
    const team = chapters.find(c => c.id === 'team');
    assert.equal(team.stop, profileStop(0, count));
    for (let i=0; i<count; i++) {
      const position = profileStop(i,count);
      assert.ok(position > peopleStart && position < peopleEnd);
      assert.equal(storyState(position,count).index, i);
      assert.equal(storyState(position,count).water, 1);
    }
  }
});

test('characterization follows the full water model and precedes the team', () => {
  const chapters = storyChapters(7);
  const water = chapters.find(c => c.id === 'water');
  const characterization = chapters.find(c => c.id === 'characterization');
  assert.ok(characterization.stop > water.stop && characterization.stop < peopleStart);
  assert.equal(storyState(characterization.stop, 7).water, 1);
});

test('water fills after the mold zoom, stays through the team and drains before cooling', () => {
  const chapters = storyChapters(7);
  const mold = chapters.find(c => c.id === 'mold');
  const water = chapters.find(c => c.id === 'water');
  const cooling = chapters.find(c => c.id === 'cooling');
  let last = 0, partialFills = 0, partialDrains = 0;
  for (let i=0; i<=10000; i++) {
    const p = i/10000, level = storyState(p,7).water;
    assert.ok(level >= 0 && level <= 1);
    assert.ok(Math.abs(level-last) < .002);
    if (p <= mold.stop || p >= cooling.stop) assert.equal(level,0);
    if (p >= water.stop && p <= peopleEnd) assert.equal(level,1);
    if (p < peopleEnd) {
      assert.ok(level >= last);
      if (level>0 && level<1) partialFills++;
    } else {
      assert.ok(level <= last);
      if (level>0 && level<1) partialDrains++;
    }
    last = level;
  }
  assert.ok(partialFills > 500 && partialDrains > 500);
});
