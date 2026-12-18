import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { smooth } from './casting-story.ts';
import { lineState, rolledDistance, passY, stands, workRadius, reelY, windingZ, payoffZ, fullRadius, entryY, gauge, eye } from './processing-state.ts';
import { createStrip, knifeY, riseZ } from './processing-strip.ts';
import { buildZincStation } from './processing-zinc.ts';

function tools(texture:THREE.Texture) {
  const steel=(color:string,metalness=.68,roughness=.46) =>
    new THREE.MeshStandardMaterial({color,metalness,roughness,map:texture});
  const m={
    frame:steel('#566271'), edge:steel('#d7d9d5',.77,.32), dark:steel('#283443'), base:steel('#272c34',.36,.83),
    black:steel('#101820',.25,.65), guard:steel('#ed9b23',.4,.44), oxide:steel('#a4552d',.48),
    paint:steel('#3e5963',.55), silver:new THREE.MeshStandardMaterial({color:'#b2bdc4',metalness:.85,roughness:.24}),
  };
  const box=(group:THREE.Group,mat:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number) => {
    const bevel=Math.min(w,h,d,.7)*.045;
    const g=bevel>.009?new RoundedBoxGeometry(w,h,d,1,bevel):new THREE.BoxGeometry(w,h,d);
    const mesh=new THREE.Mesh(g,mat);
    mesh.position.set(x,y,z);group.add(mesh);return mesh;
  };
  type Point=[number,number,number];
  const pipe=(group:THREE.Group,mat:THREE.Material,a:Point,b:Point,r:number,n=16) => {
    const start=new THREE.Vector3(...a), end=new THREE.Vector3(...b), dir=end.clone().sub(start);
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(r,r,dir.length(),n),mat);
    mesh.position.lerpVectors(start,end,.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());
    group.add(mesh); return mesh;
  };
  const axle=(g:THREE.Group,mat:THREE.Material,y:number,z:number,r:number,x0=-1.63,x1=1.63,n=44) =>
    pipe(g,mat,[x0,y,z],[x1,y,z],r,n);
  const bolt=(g:THREE.Group,x:number,y:number,z:number,r=.046) => {
    axle(g,m.black,y,z,r*1.32,x-.014,x,14);
    axle(g,m.edge,y,z,r,x-.049,x-.014,6);
  };
  const rail=(g:THREE.Group,x:number,y:number,a:number,b:number) => {
    for(const h of [.46,.9]) pipe(g,m.guard,[x,y+h,a],[x,y+h,b],.03);
    const n=Math.ceil((b-a)/1.3);
    for(let i=0;i<=n;i++) {
      const z=a+(b-a)*i/n;
      pipe(g,m.guard,[x,y,z],[x,y+.9,z],.032);
    }
    box(g,m.guard,x,y+.068,(a+b)/2,.06,.136,b-a);
  };
  // Batch rigid hardware in local coordinates so moving carriages stay independent.
  const batch=(g:THREE.Group) => {
    const parts = new Map<THREE.Material,THREE.BufferGeometry[]>();
    for(const child of [...g.children]) {
      if(!(child instanceof THREE.Mesh)) continue;
      child.updateMatrix();
      const geo=child.geometry.index?child.geometry.toNonIndexed():child.geometry.clone();
      geo.applyMatrix4(child.matrix);
      const list=parts.get(child.material)??[];
      list.push(geo);parts.set(child.material,list);
      child.geometry.dispose();g.remove(child);
    }
    for(const [mat,list] of parts) {
      const mesh=new THREE.Mesh(mergeGeometries(list,false),mat);
      mesh.castShadow=mesh.receiveShadow=true;g.add(mesh);
      for(const geo of list) geo.dispose();
    }
  };
  return {m,box,pipe,axle,rail,bolt,batch};
}

export type MillTools = ReturnType<typeof tools>;

function buildMill(g:THREE.Group,{m,box,pipe,axle,bolt,rail,batch}:MillTools) {
  const rolls:{rotor:THREE.Group,z:number,after:number,rate:number}[]=[];
  box(g,m.base,0,-2.27,16.35,9,.32,8.1);
  for(const x of [-2.16,2.16]) {
    box(g,m.dark,x,-2.045,16.35,1.11,.13,8.1);
    for(const [z,d] of [[12.57,1.32],[16.1,.36],[19.69,1.4]]) {
      box(g,m.frame,x,.242,z,.31,.18,d);
      box(g,m.dark,x,-.923,z,.21,2.15,d*.64);
    }
  }
  box(g,m.dark,3.4,-.34,16.35,1.38,.2,8.1);
  rail(g,3,-.24,12.4,20.32);
  for (const z of [11.94,12.56,13.18,13.79,15.48,16.1,16.72,18.48,19.1,19.67]) {
    axle(g,m.frame,passY-.221,z,.22,-1.86,1.86,28);
    for(const side of [-1,1]) {
      box(g,m.dark,side*1.97,.55,z,.29,.45,.43);
      axle(g,m.edge,.55,z,.127,side*1.82,side*2.15);
    }
  }
  for(const {z,after} of stands) {
    const lower=passY-workRadius,upper=passY+after+workRadius;
    const backup=.78, crown=upper+workRadius+backup;
    for(const side of [-1,1]) {
      const x=side*2.07;
      // Closed mill housing, cartridges, screwdowns and hold-down feet.
      box(g,m.dark,x,-1.917,z,.92,.126,2.76);
      for(const s of [-1,1]) {
        const zz=z+s*1.06;
        box(g,m.paint,x,1.176,zz,.75,6.058,.49);
        box(g,m.frame,x+side*.405,1.43,zz,.06,5.04,.29);
        box(g,m.guard,x+side*.446,1.45,zz,.035,2.78,.081);
        for(const y of [-.25,.18,3.28,3.7]) bolt(g,-2.51,y,zz,.072);
      }
      box(g,m.paint,x,4.45,z,.86,.49,2.62);
      box(g,m.edge,x,4.73,z,.94,.07,2.72);
      pipe(g,m.dark,[x,crown+.62,z],[x,4.2,z],.31,32);
      pipe(g,m.edge,[x,4.77,z],[x,5.15,z],.47,36);
      pipe(g,m.guard,[x,5.15,z],[x,5.26,z],.53,36);
      pipe(g,m.frame,[x,5.26,z],[x,5.53,z],.36,32);
      for (const k of [-1,1]) {
        pipe(g,m.silver,[x+k*.23,4.78,z-.45],[x+k*.23,5.07,z-.45],.044);
        pipe(g,m.oxide,[x,5.38,z+k*.24],[x,5.38,z+k*.78],.063);
        pipe(g,m.oxide,[x,5.38,z+k*.78],[x,4.78,z+k*.78],.063);
      }
    }
    for(const [y,r] of [[lower-workRadius-backup,backup],[lower,workRadius],[upper,workRadius],[crown,backup]]) {
      const rotor=new THREE.Group(); g.add(rotor);rotor.position.set(0,y,z);
      axle(rotor,m.silver,0,0,r,-1.62,1.62,64);
      const direction=y<passY?1:-1;
      rolls.push({rotor,z,after,rate:(r===workRadius?direction:-direction)/r});
      for(const side of [-1,1]) {
        const x=side*2.07;
        box(g,m.dark,x,y,z,.74,r*1.84,1.52);
        axle(g,m.frame,y,z,r*.74,side*1.62,side*2.48);
        axle(rotor,m.edge,0,0,r*.57,side*2.48,side*2.55);
        axle(rotor,m.black,0,0,r*.37,side*2.55,side*2.57);
        for(let k=0;k<6;k++) if(side<0) bolt(rotor,-2.55,Math.sin(k*Math.PI/3)*r*.47,Math.cos(k*Math.PI/3)*r*.47,.033);
      }
      // Index mark on the shaft end makes the counter-rotation visible.
      box(rotor,m.guard,-2.575,r*.2,0,.011,.097,.034);
      batch(rotor);
      if(r===workRadius) {
        axle(g,m.edge,y,z,.18,2.57,3.24);
        axle(g,m.dark,y,z,.39,3.24,4.48);
        for(let i=0;i<8;i++) axle(g,m.frame,y,z,.42,3.33+i*.14,3.373+i*.14);
      }
    }
    box(g,m.frame,0,4.44,z,3.28,.38,1.69);
    for (const s of [-1,1]) {
      const face=z+s*.82;
      box(g,m.guard,0,4.42,face,3.22,.27,.16);
      for(let i=0;i<9;i++) box(g,m.black,(i-4)*.34,4.42,face+s*.085,.138,.26,.012).rotation.z=-.35;
      axle(g,m.edge,3.74,face,.066,-1.77,1.77);
      for(let i=0;i<9;i++) pipe(g,m.dark,[(i-4)*.34,3.74,face],[(i-4)*.34,3.57,face],.045);
    }
  }
  axle(g,m.silver,passY+gauge+.23,19.67,.229);
  for(const x of [-1.84,1.84]) box(g,m.paint,x,1.05,19.67,.41,.53,.6);
  return (s:ReturnType<typeof lineState>)=>{
    for(const roll of rolls) roll.rotor.rotation.x=roll.rate*rolledDistance(s,roll.z,roll.after);
  };
}

function buildHandling(g:THREE.Group,t:MillTools) {
  const {m,axle,pipe,box,bolt,rail,batch}=t;
  box(g,m.base,.5,-.68,26.12,10,.26,11.44);
  for(const x of [-1.03,1.03]) {
    box(g,m.dark,x,-.42,26.12,.15,.26,11.44);
    box(g,m.edge,x,-.25,26.12,.21,.08,11.44);
  }
  for(let z=20.65;z<31.82;z+=.57) box(g,m.frame,0,-.514,z,3.13,.068,.17);
  rail(g,4.99,-.55,20.67,31.62);
  for(const z of [windingZ,payoffZ]) {
    box(g,m.dark,3.48,.07,z,3.64,1.24,2.46);
    box(g,m.paint,3.48,1.7,z,3.43,2.01,2.17);
    box(g,m.edge,3.48,2.76,z,3.51,.11,2.24);
    for(let i=-3;i<=3;i++) box(g,m.frame,3.5+i*.434,2.86,z,.1,.09,1.85);
    axle(g,m.dark,reelY,z,.84,1.67,1.77);
    axle(g,m.edge,reelY,z,.68,1.61,1.67);
    axle(g,m.black,reelY,z,.52,1.595,1.61);
    for(let i=0;i<10;i++) bolt(g,1.61,reelY+.592*Math.cos(i*.6283),z+.592*Math.sin(i*.6283),.038);
    for(const s of [-1,1]) {
      box(g,m.guard,3.48,2.37,z+s*1.1,3.32,.13,.035);
      for(let i=0;i<12;i++) box(g,m.black,2.15+i*.23,1.53,z+s*1.092,.09,.75,.025);
    }
    for(const s of [-1,1]) pipe(g,m.edge,[2.22,2.95,z+s*.5],[4.84,2.95,z+s*.5],.052);
  }
  const reel=(z:number) => {
    const shaft=new THREE.Group();g.add(shaft);
    shaft.position.set(0,reelY,z);
    axle(shaft,m.frame,0,0,eye-gauge/2,-1.54,1.59,64);
    axle(shaft,m.edge,0,0,.417,-1.58,-1.54,48);
    axle(shaft,m.black,0,0,.284,-1.59,-1.58,36);
    axle(shaft,m.guard,0,0,.178,-1.62,-1.59,24);
    for(let i=0;i<6;i++) bolt(shaft,-1.58,.35*Math.cos(i*Math.PI/3),.35*Math.sin(i*Math.PI/3),.036);
    batch(shaft);return shaft;
  };
  const mandrel=reel(windingZ), receiver=reel(payoffZ);
  const car=new THREE.Group(), saddle=new THREE.Group(), pistons=new THREE.Group();
  g.add(car);car.add(saddle,pistons);
  box(car,m.dark,0,.052,0,2.94,.24,2.18);
  box(car,m.guard,0,.208,0,3.14,.12,2.23);
  for (const side of [-1,1]) {
    for(const x of [-1.03,1.03]) axle(car,m.frame,-.042,side*.81,.168,x-.105,x+.105,24);
    for(let k=0;k<8;k++) {
      const stripe=box(car,m.black,side*1.574,.208,(k-3.5)*.268,.009,.112,.116);
      stripe.geometry.applyMatrix4(new THREE.Matrix4().makeShear(0,0,0,.55,0,0));
    }
    for(const x of [-.9,.9]) {
      pipe(car,m.dark,[x,.268,.44*side],[x,.33,.44*side],.173);
      pipe(pistons,m.silver,[x,0,.44*side],[x,1,.44*side],.115,24);
    }
    axle(saddle,m.edge,0,side*.51,.144,-1.3,1.3,36);
    for(const x of [-1.37,1.37]) {
      box(saddle,m.guard,x,-.054,side*.51,.14,.188,.39);
      if(x<0) bolt(saddle,-1.44,-.04,side*.51,.051);
    }
  }
  box(saddle,m.frame,0,-.198,0,2.89,.1,1.58);
  batch(car);batch(saddle);batch(pistons);
  pistons.position.y=.33;
  const parked=lineState(1.218);
  const parkedAngle=-parked.outerAngle-parked.turns*2*Math.PI;
  return (s:ReturnType<typeof lineState>)=>{
    mandrel.position.x=(1-s.drive)*3.24;
    receiver.position.x=(1-s.payoff)*3.24;
    const rotation=-s.outerAngle-s.turns*2*Math.PI;
    mandrel.rotation.x=s.drive===1?rotation:parkedAngle;
    receiver.rotation.x=s.payoff===1?rotation:parkedAngle;
    car.position.z=s.coilZ;
    const contact=reelY-Math.sqrt((fullRadius+.144)**2-.51**2);
    saddle.position.y=.603+(contact-.603)*s.saddle+s.lift;
    pistons.scale.y=saddle.position.y-.248-.33;
  };
}

export function createProcessingLine(root:THREE.Group,texture:THREE.Texture) {
  const plant=new THREE.Group();root.add(plant);
  const t=tools(texture), frame=new THREE.Group();plant.add(frame);
  const mill=buildMill(frame,t);
  const transfer=buildHandling(frame,t);
  const bath=buildZincStation(frame,plant,t);
  t.batch(frame);
  const strip=createStrip(plant,texture);
  const furnace=new THREE.PointLight('#ff601d',0,4.7);plant.add(furnace);
  const taskLight=new THREE.PointLight('#e1f2ff',14,6);
  taskLight.position.set(-2.1,4.37,riseZ+1.12);plant.add(taskLight);
  const target=new THREE.Vector3(-1.06,knifeY+.18,riseZ+.64);
  return {
    target,
    update(p:number) {
      plant.visible=p>1;
      if(!plant.visible) return;
      const opacity=smooth(1,1.029,p);
      for(const mat of Object.values(t.m)){
        if(mat.transparent!==(opacity<1)){mat.transparent=opacity<1;mat.needsUpdate=true;}
        mat.opacity=opacity;
      }
      const s=lineState(p);
      strip.update(p,s);mill(s);transfer(s);
      furnace.position.set(0,1.6,Math.min(19.75,s.head));
      furnace.intensity=11*smooth(1.03,1.065,p)*(1-smooth(1.15,1.21,p));
    },
    tick(p:number,seconds:number) {
      if (p>1) strip.tick(seconds);
      bath(p,seconds);
    },
  };
}
