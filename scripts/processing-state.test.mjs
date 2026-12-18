import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lineState, millGauge, stands, workRadius, gauge, stripLength, feedStart,
  windingZ, payoffZ, reelY, pinchZ, pinchY, entryY, entryZ } from '../src/scripts/processing-state.ts';

test('the loaded coil car travels only with both spindles retracted', () => {
  const samples = Array.from({length:641},(_,i)=>1+i/1000);
  const forward = samples.map(lineState);
  let wound=0, paid=0;
  for (const [i,p] of samples.entries()) {
    const s = forward[i];
    assert.ok(Object.values(s).every(Number.isFinite));
    assert.ok(s.wound>=wound && s.paid>=paid && s.paid<=s.wound);
    assert.ok(Math.abs(s.remaining-(s.wound-s.paid))<1e-9);
    if (p<1.37) assert.equal(s.paid,0);
    if (s.lift>0 || (s.coilZ>windingZ && s.coilZ<payoffZ)) {
      assert.equal(s.saddle,1);
      assert.equal(s.drive+s.payoff,0);
    }
    assert.ok(Math.max(s.saddle,s.drive,s.payoff)===1);
    wound=s.wound; paid=s.paid;
  }
  assert.equal(lineState(1.22).wound,stripLength);
  assert.equal(lineState(1.38).payoff,1);
  assert.deepEqual(samples.reverse().map(lineState), forward.reverse());
});

test('entry thickness clears both rolls and the hot strip conserves section area', () => {
  for (const stand of stands) {
    for (let d=0;d<workRadius;d+=.001) {
      const gap=stand.after+workRadius-Math.sqrt(workRadius**2-d**2);
      assert.ok(millGauge(stand.z-d)<=gap+1e-9);
    }
  }
  for (let p=feedStart;p<1.22;p+=.001) {
    const s=lineState(p);
    let area=(s.leader-s.leaderTail+s.wound)*gauge;
    for (let z=s.tail;z<s.head;z+=.002) area+=millGauge(z+.001)*Math.min(.002,s.head-z);
    assert.ok(Math.abs(area-4.8*.31)<.0001);
  }
});

test('the two free runs meet the outer wrap tangentially on opposite sides', () => {
  for (let p=1.13;p<=1.64;p+=.001) {
    const {radius,windAngle:a,exitAngle:b}=lineState(p);
    assert.ok(Math.abs((reelY-pinchY)*Math.cos(a)-(windingZ-pinchZ)*Math.sin(a)-radius)<1e-8);
    assert.ok(Math.abs((entryY-reelY)*Math.cos(b)-(entryZ-payoffZ)*Math.sin(b)-radius)<1e-8);
  }
});
