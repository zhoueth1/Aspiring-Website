import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createProcessingLine} from '../src/scripts/processing-machinery.ts';
import {followLine} from '../src/scripts/processing-camera.ts';
import {getCastingFrame} from '../src/scripts/casting-camera.ts';
import {processingChapters, processingProgress, storyEnd} from '../src/scripts/casting-story.ts';
import {riseZ, sink, guide, topRoll} from '../src/scripts/processing-strip.ts';
import {gauge, pitch, eye, lineState} from '../src/scripts/processing-state.ts';

const root=new THREE.Group();
const line=createProcessingLine(root,new THREE.Texture());
const coil=root.getObjectByName('wound-strip');
const hot=root.getObjectByName('hot-strip');
const sheet=root.getObjectByName('galvanizing-strip');
const point=(obj,i)=>new THREE.Vector3().fromBufferAttribute(obj.geometry.attributes.position,i);
const last=obj=>8*(obj.geometry.drawRange.count-12)/24;

test('winding and payoff join the same outer edge without a gap or an axis flip',()=>{
  for(const p of [1.13,1.15,1.2,1.215,1.296,1.371,1.41,1.485,1.64,1.157]) {
    line.update(p);
    const s=lineState(p);
    const angle=s.outerAngle;
    assert.ok(coil.visible);
    assert.ok(pitch>gauge);
    const tip=point(coil,0);
    assert.ok(Math.abs(tip.z-s.coilZ-(s.radius-gauge/2)*Math.sin(angle))<1e-5);
    assert.ok(Math.abs(tip.y-s.coilY+(s.radius-gauge/2)*Math.cos(angle))<1e-5);
    assert.ok(Math.abs(point(coil,0).x+1.5)<1e-6);
    assert.ok(Math.abs(point(coil,1).x-1.5)<1e-6);
    const bore=point(coil,last(coil));
    assert.ok(Math.abs(Math.hypot(bore.z-s.coilZ,bore.y-s.coilY)-(eye-gauge/2))<1e-5);
    if (p<1.218) {
      assert.ok(hot.visible && !sheet.visible);
      assert.ok(tip.distanceTo(point(hot,last(hot)))<1e-5);
    } else if(p>1.37) {
      assert.ok(!hot.visible && sheet.visible);
      assert.ok(tip.distanceTo(point(sheet,6))<1e-5);
    } else assert.ok(!hot.visible && !sheet.visible);
  }
});

test('galvanizing strip follows the roll faces and rises centrally between the air knives',()=>{
  line.update(storyEnd);
  const centers=[];
  for(let i=0;i<=last(sheet);i+=8) {
    const p=point(sheet,i).lerp(point(sheet,i+6),.5);
    for (const roll of [guide,sink,topRoll]) {
      assert.ok(Math.hypot(p.z-roll.z,p.y-roll.y)>=roll.r-1e-5);
    }
    centers.push(p);
  }
  assert.ok(centers.some(p=>p.y<0));
  assert.ok(centers.some((p,i)=>p.y>7 && Math.abs(p.z-riseZ)<1e-5 &&
    centers[i-1].y<1 && Math.abs(centers[i-1].z-riseZ)<1e-5));
  line.update(1);
  assert.ok(!root.children[0].visible);
});

test('the line camera follows the loaded car and reduced motion lands at still chapter poses',()=>{
  for(const aspect of [.5,1.17,2.35]) {
    const base=getCastingFrame(1,aspect);
    let previous=followLine(1,aspect,aspect<1.4,base);
    for(let i=1;i<=6400;i++) {
      const p=1+i/10000, view=followLine(p,aspect,aspect<1.4,base);
      assert.ok(Math.abs(view.pivotZ-previous.pivotZ)<.026);
      assert.ok(Math.abs(view.halfHeight/previous.halfHeight-1)<.0022);
      if(p>=1.271 && p<=1.317) assert.ok(Math.abs(view.pivotZ-lineState(p).coilZ)<1e-5);
      previous=view;
    }
    for(const c of processingChapters) assert.equal(processingProgress(c.start,true),c.stop);
  }
});
