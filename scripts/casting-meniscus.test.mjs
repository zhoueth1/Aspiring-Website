import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createSteelSurface } from '../src/scripts/casting-surface.ts';
import { createLiquidMaterial } from '../src/scripts/casting-liquid.ts';
import { moldHeight } from '../src/scripts/casting-fluid.ts';

test('the meniscus stays bounded and repeatable, with stronger and faster waves in water', () => {
  function measure(water) {
    let displacement = 0, speed = 0;
    for (let i = 0; i <= 40; i++) for (const z of [-.465, 0, .465]) {
      const x = (i/20 - 1)*1.59;
      let prev = moldHeight(x,z,0,water);
      for (let step = 1; step <= 600; step++) {
        const h = moldHeight(x,z,step/60,water);
        assert.equal(h, moldHeight(x,z,step/60,water));
        assert.ok(Math.abs(h) < .12);
        assert.ok(Math.abs(h-prev) < .024);
        displacement += h*h;
        speed += (h-prev)**2;
        prev = h;
      }
    }
    return { displacement, speed };
  }
  const steel = measure(0), mixed = measure(.5), water = measure(1);
  for (const key of ['displacement','speed']) {
    assert.ok(steel[key] < mixed[key] && mixed[key] < water[key]);
  }
});

test('the cutaway and bubble contact surface follow the same moving crests and troughs', () => {
  const level = 6.83, thickness = 2.86, t = 3.14;
  const section = createSteelSurface(new THREE.Group(), 3.18, .93, level, thickness,
    createLiquidMaterial(level,thickness), true);
  const { position, immersion } = section.mesh.geometry.attributes;
  for (const water of [0, .94, 1, 0]) {
    const wet = section.update(t, 0, water);
    let above = false, below = false;
    for (let i=0; i<position.count; i++) {
      const x = position.getX(i), z = position.getZ(i);
      const d = immersion.getX(i), y = position.getY(i) + section.mesh.position.y;
      if (d > 1) {
        assert.ok(Math.abs(y - (level-thickness)) < 1e-6 && z < -.3);
      } else {
        const h = level + moldHeight(x,z,t,wet);
        assert.ok(Math.abs(y+d-h) < 1e-6);
        assert.equal(section.heightAt(x,z,t), h);
        if (d === 0 && z > .45) {
          above ||= y > level;
          below ||= y < level;
        }
      }
    }
    assert.ok(above && below);
  }
});
