import * as THREE from 'three';
import { smooth } from './casting-story.ts';
import { entryY, entryZ, gauge, millGauge, passY, pinchY, pinchZ, reelY, payoffZ, eye,
  pitch, stripLength, feedStart, type LineState } from './processing-state.ts';

export const guide = { z: 35.6, y: 2.15, r: entryY-2.15 };
export const sink = { z: 38.86, y: .59, r: .72 };
export const riseZ = sink.z+sink.r, bathY = 1.56, knifeY = 2.46;
export const topRoll = { z: riseZ+.53, y: 7.2, r: .53 };
const dz = sink.z-guide.z, dy = guide.y-sink.y;
const slope = Math.atan2(dy,dz) + Math.asin((guide.r+sink.r)/Math.hypot(dz,dy));
const incline = Math.sqrt(dz*dz+dy*dy-(guide.r+sink.r)**2);
export const dipZ = guide.z+guide.r*Math.sin(slope)+(guide.y+guide.r*Math.cos(slope)-bathY)/Math.tan(slope);

// A section is four hard-edged faces across the same three-unit strip width.
// Reuse buffers while scrubbing, including the two end faces of a cut length.
function ribbon(parent: THREE.Group, material: THREE.Material, capacity: number, name: string) {
  const g = new THREE.BufferGeometry();
  const size = 8*(capacity+1);
  const attribute = (key: string, n: number) => {
    const a = new THREE.BufferAttribute(new Float32Array(size*n),n).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(key,a); return a;
  };
  const xyz = attribute('position',3), normal = attribute('normal',3);
  const uv = attribute('uv',2), metal = attribute('metal',3);
  const finish = attribute('finish',3);
  const indices: number[]=Array(12).fill(0);
  for (let j=0;j<capacity-1;j++) for (let k=0;k<8;k+=2) {
    const a=j*8+k;
    indices.push(a,a+8,a+1,a+1,a+8,a+9);
  }
  g.setIndex(indices);
  const mesh = new THREE.Mesh(g,material);
  mesh.name=name; mesh.castShadow=mesh.receiveShadow=true;
  mesh.frustumCulled=false; parent.add(mesh);
  let count=0;
  const row = (z:number,y:number,angle:number,h:number,heat:number,u:number) => {
    const c=Math.cos(angle), s=Math.sin(angle);
    for (let k=0;k<8;k++) {
      const i=count*8+k;
      const right = k>=1 && k<=4, up=k<3 || k===7;
      const offset=(up?1:-1)*h/2;
      xyz.setXYZ(i,right?1.5:-1.5,y+offset*c,z-offset*s);
      const side=k===2||k===3||k===6||k===7;
      if (side) normal.setXYZ(i,right?1:-1,0,0);
      else normal.setXYZ(i,0,up?c:-c,up?-s:s);
      uv.setXY(i,right?1:0,u/4);
      metal.setXYZ(i,heat,side?(up?1:-1):0,u);
      const stock=name==='galvanizing-strip';
      const inner=name==='wound-strip' && up && !side;
      finish.setXYZ(i,stock?smooth(32.7,35.45,z):0,inner?1:0,stock?y:0);
    }
    count++;
  };
  return {
    row,
    begin(){count=0;mesh.visible=false;},
    finish(openStart=false,openEnd=false) {
      if (count<2) return;
      if (count>capacity) throw new Error('Strip path exceeds its allocated section count');
      mesh.visible=true;
      const j=(count-1)*24;
      for (let side=0;side<2;side++) {
        const a=8*(side?count-1:0), b=capacity*8+side*4;
        for(let i=0;i<4;i++) {
          const v=a+i*2;
          xyz.copyAt(b+i,xyz,v); uv.copyAt(b+i,uv,v); metal.copyAt(b+i,metal,v); finish.copyAt(b+i,finish,v);
          // Tangent of the end section, including during the turn around a roll.
          const sign=side?1:-1;
          normal.setXYZ(b+i,0,-sign*normal.getZ(a),sign*normal.getY(a));
        }
        if (side?openEnd:openStart) g.index!.array.fill(0,side*6,side*6+6);
        else g.index!.array.set([b,b+1,b+2,b,b+2,b+3],side*6);
      }
      g.index!.needsUpdate=true;
      g.setDrawRange(0,j+12);
      for (const a of [xyz,normal,uv,metal,finish]) a.needsUpdate=true;
    },
  };
}

export function createStrip(parent:THREE.Group, texture:THREE.Texture) {
  const clock={value:0};
  const steel = new THREE.MeshStandardMaterial({map:texture,side:THREE.DoubleSide,roughness:.37,metalness:.62});
  steel.onBeforeCompile = shader => {
    shader.uniforms.clock=clock;
    shader.vertexShader='attribute vec3 metal, finish; varying vec3 vMetal, vFinish;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvMetal=metal; vFinish=finish;');
    shader.fragmentShader='varying vec3 vMetal, vFinish; uniform float clock;\n'+shader.fragmentShader
      .replace('#include <emissivemap_fragment>',`
        float hot=max(0.,vMetal.x), zinc=clamp(-vMetal.x,0.,1.);
        float side=abs(vMetal.y), seam=smoothstep(.65,1.,side);
        float lightBand=.5+.5*sin(vMetal.z*4.3-clock*2.7);
        float streak=.5+.5*sin(vMapUv.x*88.+sin(vMapUv.x*41.)*4.);
        vec3 cool=vec3(.64,.71,.82)*(.92+.08*streak);
        diffuseColor.rgb=mix(diffuseColor.rgb*cool,vec3(.7,.78,.85)*(.8+.18*streak),zinc);
        diffuseColor.rgb*=1.-seam*.86;
        totalEmissiveRadiance=vec3(1.,.19,.028)*hot*(.85+diffuseColor.r*.7);
        totalEmissiveRadiance+=zinc*vec3(.16,.19,.22)*(.65+.35*lightBand+.16*streak);
        totalEmissiveRadiance+=vec3(.17,.18,.19)*smoothstep(.0,.09,side)*(1.-seam);
      `)
      .replace('#include <opaque_fragment>',`
        // Mill scale is dark before dipping. Let the wiped zinc catch a long
        // highlight without lighting the uncoated strip like polished metal.
        float oxide=vFinish.x*(1.-zinc);
        vec3 hotFace=vec3(1.12,.165,.018)*(.59+1.15*diffuseColor.r);
        outgoingLight=mix(outgoingLight,hotFace,clamp(hot*2.,0.,1.)*(1.-oxide));
        if(oxide>0.) outgoingLight=mix(outgoingLight,vec3(.011,.014,.018)+diffuseColor.rgb*(.24+.09*streak),oxide);
        // Liquid film drains back down the strip below the opposed slots.
        float below=1.-smoothstep(2.42,2.47,vFinish.z);
        float runback=sin(112.*vMapUv.x+sin(vMapUv.x*235.)+vFinish.z*7.+clock*5.);
        outgoingLight*=1.-.44*seam;
        outgoingLight*=1.-.84*vFinish.y;
        outgoingLight*=1.-.32*below*zinc;
        outgoingLight+=vec3(.34,.39,.43)*below*zinc*pow(max(0.,runback),6.);
        outgoingLight+=vec3(.51,.57,.65)*exp(-48.*abs(vFinish.z-2.43))*zinc;
        #include <opaque_fragment>
      `);
  };
  const rolling = ribbon(parent,steel,560,'hot-strip');
  const coil = ribbon(parent,steel,1320,'wound-strip');
  const line = ribbon(parent,steel,310,'galvanizing-strip');
  function update(p:number,s:LineState) {
    rolling.begin(); coil.begin(); line.begin();
    const cooling=1-smooth(1.145,1.226,p);
    if (p>=feedStart && s.wound<stripLength) {
      const n=Math.ceil((s.head-s.tail)/.022);
      for(let i=0;i<=n && n>0;i++) {
        const z=s.tail+(s.head-s.tail)*i/n, h=millGauge(z);
        rolling.row(z,passY+h/2,z===pinchZ?s.windAngle/2:0,h,cooling*(1.62-.73*smooth(14,19.9,z)),z-s.tail);
      }
      if(s.leader>0) {
        const a=s.windAngle;
        for(const d of s.leaderTail>0?[s.leaderTail,s.leader]:[s.leader]) {
          rolling.row(pinchZ+d*Math.cos(a),pinchY+d*Math.sin(a),a,gauge,.89*cooling,s.head-s.tail+d);
        }
      }
      rolling.finish(false,s.wound>0);
    }
    if (s.remaining>0) {
      const n=Math.ceil(s.turns*100);
      for (let i=0;i<=n;i++) {
        const angle=s.outerAngle+2*Math.PI*s.turns*i/n, r=s.radius+(eye-s.radius)*i/n;
        coil.row(s.coilZ+r*Math.sin(angle),s.coilY-r*Math.cos(angle),angle,gauge,
          .89*cooling,Math.PI*(r*r-eye*eye)/pitch);
      }
      coil.finish(s.wound<stripLength || s.paid>0);
    }
    if (s.paid<=0) return;
    let distance=0;
    const point=(z:number,y:number,a:number,d:number) => {
      // Keep an oxidized entry face and bring up the zinc finish below the surface.
      const coat=smooth(sink.z-.35,sink.z+.4,z);
      line.row(z,y,a,gauge,-.001-.999*coat,d-s.paid);
    };
    const straight=(z:number,y:number,a:number,length:number) => {
      if(distance>=s.paid) return;
      const d=Math.min(s.paid-distance,length);
      point(z+d*Math.cos(a),y+d*Math.sin(a),a,distance+d);
      distance+=d;
    };
    const bend=(roll:typeof sink,start:number,end:number,sign:number) => {
      const length=Math.abs(end-start)*roll.r;
      const n=Math.ceil(Math.abs(end-start)*32);
      for(let i=1;i<=n && distance<s.paid;i++) {
        const d=Math.min(s.paid-distance,length/n);
        const a=start+sign*(length*(i-1)/n+d)/roll.r;
        distance+=d;
        point(roll.z+sign*roll.r*Math.sin(a),roll.y-sign*roll.r*Math.cos(a),a,distance);
      }
    };
    const a=s.exitAngle, z=payoffZ-s.radius*Math.sin(a), y=reelY+s.radius*Math.cos(a);
    point(z,y,a,0);
    straight(z,y,a,Math.hypot(entryZ-z,entryY-y));
    straight(entryZ,entryY,0,1);
    straight(entryZ+1,entryY,0,guide.z-entryZ-1);
    bend(guide,0,-slope,-1);
    straight(guide.z+guide.r*Math.sin(slope),guide.y+guide.r*Math.cos(slope),-slope,incline);
    bend(sink,-slope,Math.PI/2,1);
    straight(riseZ,sink.y,Math.PI/2,topRoll.y-sink.y);
    bend(topRoll,Math.PI/2,0,-1);
    straight(topRoll.z,topRoll.y+topRoll.r,0,7);
    line.finish(true);
  }
  return { update, tick(t:number){ clock.value=t; } };
}
