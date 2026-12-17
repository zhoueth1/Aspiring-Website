import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWithdrawal, CUT_Z } from '../src/scripts/casting-withdrawal.ts';
import { getCastingFrame } from '../src/scripts/casting-camera.ts';

test('the table is cold before withdrawal and one rigid slab clears the exit stand', () => {
  const root = new THREE.Group(), steel = new THREE.MeshStandardMaterial();
  const advance = createWithdrawal(root, steel, steel, new THREE.Texture());
  const slab = root.getObjectByName('cut-slab'), light = root.getObjectByProperty('isPointLight',true);
  const [body, stamp] = slab.children, length = body.geometry.parameters.depth;
  const cut = body.material[0].clippingPlanes[0];
  assert.equal(stamp.material.clippingPlanes[0],cut);
  root.rotation.set(.48,.78,0);
  root.position.set(-3,-4,-3);
  root.updateMatrixWorld(true);
  for (const reduced of [false,true]) {
    let lastTip = CUT_Z;
    for (const p of [.894, .945, .95, .975, .99, 1, .894]) {
      const { pullout } = getCastingFrame(p,1.7,reduced);
      advance(pullout);
      assert.ok(Math.abs(cut.distanceToPoint(root.localToWorld(new THREE.Vector3(0,0,CUT_Z)))) < 1e-8);
      if (p === .894 || (!reduced && p <= .946)) {
        assert.equal(slab.visible,false);
        assert.equal(light.intensity,0);
        continue;
      }
      assert.equal(slab.visible,true);
      const tip = slab.position.z+length/2, tail = Math.max(CUT_Z,tip-length);
      assert.ok(tip >= lastTip && tip <= 11.4);
      assert.ok(light.intensity > 0 && light.position.z > tail && light.position.z < tip);
      if (p === 1) assert.ok(tail > 4.5 && tip > 11);
      lastTip = tip;
    }
  }
});
