import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createFlow, buildBubblePaths, findBubbleExit, sampleBubblePath, MOLD_WALL, IMPINGEMENT_Y } from '../src/scripts/casting-flow.ts';
import { moldHeight, surfaceHeight } from '../src/scripts/casting-fluid.ts';
import { SEN_PORT_X, SEN_PORT_Y, SEN_PORT_ANGLE } from '../src/scripts/casting-nozzle.ts';

const paths = buildBubblePaths();
const heightAt = (x,z,t) => 6.83 + surfaceHeight(x,z,t,1.59,.465);

test('only the upper flow returns, descending paths remain outward on both sides', () => {
  const p = new THREE.Vector3();
  for (const side of [-1,1]) {
    const branches = new Set();
    for (const {path,branch,length} of paths.filter(entry => entry.side === side)) {
      branches.add(branch);
      assert.ok(Math.abs(path[0] - SEN_PORT_X*side) < 1e-6);
      assert.ok(Math.abs(path[1] - SEN_PORT_Y) < .09);
      sampleBubblePath(path, .05/length, p);
      const angle = Math.atan2(path[1] - p.y, Math.abs(p.x - path[0]));
      assert.ok(Math.abs(angle - SEN_PORT_ANGLE) < .06);
      let wall = false, returned = false, distance = 0;
      for (let i = 0; i <= 200; i++) {
        sampleBubblePath(path,i/200,p);
        assert.ok(p.y > 4 && p.x*side > 0 && Math.abs(p.z) < .4);
        wall ||= p.x*side > 1.31;
        if (branch === 'wall' || branch === 'lower') {
          assert.ok(p.x*side >= distance, 'descending path reversed toward the nozzle');
          distance = p.x*side;
        }
        if (branch === 'upper') returned ||= wall && p.x*side < .9 && p.y > 6.4;
        if (branch === 'rise' && p.y >= 6.3) assert.ok(Math.abs(p.x) > 1.43);
      }
      if (branch === 'upper') assert.ok(returned);
    }
    assert.deepEqual(branches, new Set(['upper','lower','wall','rise','lift']));
  }
});

test('first contact is with the moving meniscus or the narrow wall below impingement', () => {
  const point = new THREE.Vector3();
  for (const birth of [0,3.6,17,99]) for (const radius of [.007,.033]) {
    for (const {path,branch,length} of paths) {
      const exit = findBubbleExit(path,radius,heightAt,birth,length);
      assert.equal(exit.surface, branch !== 'wall' && branch !== 'lower');
      assert.ok(exit.phase > 0 && exit.phase < 1);
      if (!exit.surface) assert.ok(exit.y < IMPINGEMENT_Y);
      for (let t=0; t<exit.phase-.0001; t+=.005) {
        sampleBubblePath(path,t,point);
        assert.ok(Math.abs(point.x)+radius < MOLD_WALL);
        assert.ok(point.y+radius < heightAt(point.x,point.z,birth+t*length));
      }
      const gap = exit.surface ? exit.y + radius - heightAt(exit.x,exit.z,birth+exit.phase*length) : Math.abs(exit.x)+radius-MOLD_WALL;
      assert.ok(Math.abs(gap) < .00002);
    }
  }
});

test('descending bubbles pop at first contact without sticking or changing direction', () => {
  const parent = new THREE.Group(), flow = createFlow(parent, heightAt);
  const [bubbles,rings] = parent.children[0].children;
  const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), scale = new THREE.Vector3();
  const previous = [];
  let sawSurface=false, sawWall=false;
  const deepHits = new Set();
  for (let t=0; t<10; t+=.04) {
    flow.update(t,t/10);
    let upper=0, lower=0;
    for (let i=0; i<bubbles.count; i++) {
      bubbles.getMatrixAt(i,matrix); position.setFromMatrixPosition(matrix); scale.setFromMatrixScale(matrix);
      const alive = scale.x > .00001;
      const descending = paths[i%paths.length].wallBound;
      const prev = previous[i];
      if (alive) {
        assert.ok(Math.abs(position.x)+scale.x <= MOLD_WALL+1e-6);
        assert.ok(position.y-scale.y > 3.97 && position.y+scale.y <= heightAt(position.x,position.z,t)+.001);
        if (position.y < 5.2) lower++;
        if (position.y > 6.3) upper++;
      }
      if (descending && prev?.alive) {
        assert.ok(Math.abs(position.x) >= prev.x-1e-6);
        if (alive) {
          assert.ok(Math.abs(position.x)+scale.x < MOLD_WALL+1e-7);
          assert.ok(Math.abs(position.x)>prev.x, 'bubble must not linger at the wall');
        } else {
          assert.ok(Math.abs(Math.abs(position.x)+prev.radius-MOLD_WALL) < 2e-5);
          if (position.y < 5.0) deepHits.add(Math.sign(position.x));
        }
      }
      previous[i] = { alive, x:Math.abs(position.x), radius:scale.x };
    }
    assert.ok(upper > 0 && lower > 0);
    for (let i=0; i<rings.count; i++) {
      rings.getMatrixAt(i,matrix); position.setFromMatrixPosition(matrix);
      if (position.y < IMPINGEMENT_Y) {
        assert.ok(Math.abs(Math.abs(position.x)-MOLD_WALL) < .004);
        sawWall = true;
      } else {
        assert.ok(Math.abs(position.y-heightAt(position.x,position.z,t)-.005) < 1e-5);
        sawSurface = true;
      }
    }
  }
  assert.ok(sawWall && sawSurface);
  assert.deepEqual(deepHits, new Set([-1,1]));
  flow.dispose();
});

test('fluid changes preserve particle positions, elapsed time is reversible and disposal releases instances', () => {
  const parent = new THREE.Group(), flow = createFlow(parent);
  const group = parent.children[0], mesh = group.children[0];
  flow.update(8,0);
  const first = mesh.instanceMatrix.array.slice();
  assert.ok(first.every(Number.isFinite));
  for (const water of [.5,1,.25,0]) {
    flow.update(8,water);
    assert.equal(group.visible,true);
    assert.deepEqual(mesh.instanceMatrix.array,first);
  }
  flow.update(9,1); assert.notDeepEqual(mesh.instanceMatrix.array,first);
  flow.update(8,0); assert.deepEqual(mesh.instanceMatrix.array,first);
  let disposed = 0;
  for (const child of group.children) child.addEventListener('dispose',()=>disposed++);
  flow.dispose(); assert.equal(parent.children.length,0); assert.equal(disposed,2);
});

test('live bubbles stay within the changing meniscus when the wash reverses', () => {
  const parent = new THREE.Group();
  let profile = 0;
  const height = (x,z,t) => 6.83 + moldHeight(x,z,t,profile);
  const flow = createFlow(parent,height);
  const bubbles = parent.children[0].children[0];
  const matrix = new THREE.Matrix4();
  const point = new THREE.Vector3();
  for (profile of [0, .5, 1, .75, 0]) {
    const seconds = 4.7;
    flow.update(seconds,profile,profile);
    for (let i=0; i<bubbles.count; i++) {
      bubbles.getMatrixAt(i,matrix);
      const r = matrix.elements[0];
      if (r <= 0) continue;
      point.setFromMatrixPosition(matrix);
      assert.ok(point.y+r <= height(point.x,point.z,seconds)+1e-6);
    }
  }
  flow.dispose();
});
