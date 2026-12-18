import * as THREE from 'three';
import { bite, slabTip, slabGauge, slabLength } from './processing-state.ts';

// The fixed strand ends inside the exit stand. Only the advancing cut slab
// can cross that plane onto the table.
export const CUT_Z = 3.6;
export const SLAB_Y = .945;
export const SLAB_THICKNESS = slabGauge;
const length = slabLength;

export function createWithdrawal(root: THREE.Group, edge: THREE.MeshStandardMaterial, face: THREE.MeshStandardMaterial, logoMap: THREE.Texture) {
  const slab = new THREE.Group(); slab.name = 'cut-slab'; root.add(slab);
  // The cut plane reveals a rigid slab as it advances, including its stamp.
  const cut = new THREE.Plane(new THREE.Vector3(0,0,1), -CUT_Z);
  const worldCut = cut.clone();
  const slabEdge = edge.clone(), slabFace = face.clone();
  const slabMesh = new THREE.Mesh(new THREE.BoxGeometry(3, SLAB_THICKNESS, length), [slabEdge, slabEdge, slabFace, slabEdge, slabEdge, slabEdge]);
  slabMesh.castShadow = true;
  slab.add(slabMesh);
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(2.5, .94), new THREE.MeshBasicMaterial({ map: logoMap, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  logo.rotation.x = -Math.PI / 2;
  logo.position.set(0, SLAB_THICKNESS / 2 + .008, .65); slab.add(logo);
  for (const material of [slabEdge,slabFace,logo.material]) {
    material.clippingPlanes = [worldCut];
    material.clipShadows = true;
  }

  const glow = new THREE.PointLight('#ff5318', 0, 5, 2);
  root.add(glow);
  slab.visible = false;
  return (pullout: number, advance=0) => {
    worldCut.copy(cut).applyMatrix4(root.matrixWorld);
    const tip = THREE.MathUtils.lerp(CUT_Z, slabTip, pullout) + (bite-slabTip)*advance;
    const exposed = Math.min(tip - CUT_Z, length);
    slab.visible = exposed > 0 && advance < 1;
    logo.material.opacity=1-THREE.MathUtils.smoothstep(advance,0,.76);
    slab.position.set(0, SLAB_Y, tip - length / 2);
    glow.position.set(0, 1.42, tip - exposed / 2);
    glow.intensity = 12 * (1-advance) * THREE.MathUtils.smoothstep(exposed, 0, length * .65);
  };
}
