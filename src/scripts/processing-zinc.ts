import * as THREE from 'three';
import type { MillTools } from './processing-machinery.ts';
import { entryY, gauge } from './processing-state.ts';
import { guide, sink, topRoll, dipZ, riseZ, knifeY, bathY } from './processing-strip.ts';
import { smooth } from './casting-story.ts';

export function buildZincStation(g:THREE.Group,plant:THREE.Group,{m,axle,box,pipe,bolt,rail}:MillTools) {
  const clock={value:0}, running={value:0}, feeding={value:0};
  box(g,m.base,0,-.83,38.23,9.6,.24,12.78);
  // Entry pinch rolls and opaque processing enclosure with a clear internal pass.
  for(const side of [-1,1]){
    axle(g,m.silver,entryY+side*(.212+gauge/2),32.23,.211);
    const x=side*1.79;
    box(g,m.frame,x,1.49,32.23,.31,4.38,.58);
    for(const y of [entryY-.23,entryY+.23]) {
      axle(g,m.edge,y,32.23,.142,side*1.62,side*2.01);
      bolt(g,-2.01,y,32.23,.066);
    }
    box(g,m.paint,x,1.55,34.17,.33,4.5,3.25);
    for(const z of [32.71,33.44,34.17,34.9,35.63]){
      box(g,m.frame,side*1.99,1.54,z,.09,4.49,.09);
      for(const y of [.22,1.71,3.44]) bolt(g,-2.04,y,z,.036);
    }
    for(let i=0;i<6;i++) box(g,m.black,side*1.96,2.1+i*.14,34.55,.052,.057,.55);
    for(const y of [.14,.28]) {
      pipe(g,m.edge,[side*2.12,y,32.58],[side*2.12,y,35.76],.057);
      for(const zz of [32.58,35.76]) axle(g,m.frame,y,zz,.079,side*1.94,side*2.14);
    }
  }
  box(g,m.dark,0,.7,33.85,3.24,2.8,2.55);
  box(g,m.black,0,2.26,33.74,3.24,.32,2.4);
  box(g,m.dark,0,3.32,34.15,3.24,1.22,3.25);
  box(g,m.frame,0,3.96,34.17,4.12,.15,3.42);
  box(g,m.guard,0,2.82,32.51,3.24,.15,.08);
  for(let i=0;i<5;i++) axle(g,m.edge,4.08,32.93+i*.62,.048,-1.9,1.9);
  axle(g,m.frame,guide.y,guide.z,guide.r-gauge/2);
  // Zinc pot. Section the near wall so the immersed return path is legible.
  const near=36.44, far=40.96, mid=(near+far)/2;
  box(g,m.dark,0,-.555,mid,4.95,.31,5.17);
  for(const side of [-1,1]){
    const end=side<0?near-.137:far+.137;
    box(g,m.paint,0,.64,end,4.58,2.08,.274);
    box(g,m.edge,0,1.707,end,4.76,.054,.34);
    for(let i=0;i<=6;i++){
      const x=(i-3)*.69;
      box(g,m.frame,x,.58,end+side*.176,.108,1.92,.078);
      for(const y of [-.24,1.38]) pipe(g,m.edge,[x,y,end+side*.215],[x,y,end+side*.247],.041,6);
    }
    box(g,m.dark,-2.36,.62,end,.14,2.04,.31);
    for (const y of [-.2,.12,.98,1.31]) bolt(g,-2.43,y,end,.048);
  }
  box(g,m.paint,2.17,.64,mid,.24,2.08,far-near);
  box(g,m.edge,2.17,1.71,mid,.32,.06,far-near);
  for(const y of [.04,1.28]) box(g,m.dark,0,y,41.36,4.68,.146,.124);
  for(let i=0;i<9;i++) box(g,m.guard,(i-4)*.53,1.44,41.245,.36,.061,.04);
  const glass=new THREE.Mesh(new THREE.PlaneGeometry(far-near,bathY+.4),
    new THREE.MeshStandardMaterial({color:'#8293a0',transparent:true,opacity:.23,metalness:.48,roughness:.17,depthWrite:false}));
  glass.rotation.y=-Math.PI/2;glass.position.set(-2.1,(bathY-.4)/2,mid);plant.add(glass);
  const pool=new THREE.Mesh(new THREE.PlaneGeometry(4.15,far-near,112,116).rotateX(-Math.PI/2),
    new THREE.ShaderMaterial({
      uniforms:{ clock, running, feeding, entry:{value:dipZ}, outlet:{value:riseZ}, center:{value:mid} },
      side:THREE.DoubleSide,
      vertexShader:`
        uniform float clock,entry,outlet,center,running,feeding;
        varying vec3 v;
        void main(){
          v=position;
          float z=v.z+center;
          float phase=sin(v.x*3.6+z*1.7+clock*.86)+.55*sin(z*6.1-clock*.7);
          float waves=.004*sin(v.x*11.+z*7.-clock*2.+phase)+.003*sin(z*17.-clock*2.8+v.x*8.+phase*1.5);
          waves+=.013*sin(4.*z+phase-clock*1.3)+.004*sin(v.x*21.-z*15.+phase+clock*.83);
          float d=abs(z-outlet), e=abs(z-entry);
          waves+=running*.018*exp(-3.5*d)*sin(d*36.-clock*6.+sin(v.x*9.));
          waves+=feeding*.011*exp(-3.*e)*sin(e*34.-clock*5.+v.x*4.);
          v.y+=waves;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
        }
      `,
      fragmentShader:`
        uniform float clock,entry,outlet,center,running,feeding;
        varying vec3 v;
        void main(){
          float z=v.z+center, e=abs(z-entry), d=abs(z-outlet);
          if(abs(v.x)<1.505 && ((running>.5&&d<.018)||(feeding>.5&&e<.026))) discard;
          vec3 n=normalize(cross(dFdx(v),dFdy(v)));
          vec3 r=reflect(normalize(vec3(.81,-.46,-.45)),n);
          float stripe=sin(7.*r.y+4.*r.z+.55*v.x+.65*sin(z*3.+r.x*5.));
          float reflection=.31+.39*smoothstep(-.74,.75,stripe)+.22*smoothstep(.78,.97,stripe);
          reflection+=.08*sin(v.x*4.+r.y*6.);
          float meniscus=exp(-d*29.)*running+exp(-e*27.)*feeding;
          vec3 silver=mix(vec3(.16,.18,.22),vec3(.94,.952,.97),reflection);
          silver+=.13*meniscus-.28*exp(-min(2.075-abs(v.x),2.26-abs(v.z))*10.);
          gl_FragColor=vec4(silver,1.);
        }
      `,
    }));
  pool.position.set(-.025,bathY,mid);plant.add(pool);
  // Sink and stabilizing rolls touch the strip tangentially below the bath.
  axle(g,m.frame,sink.y,sink.z,sink.r-gauge/2,-1.64,1.64,64);
  for(const side of [-1,1]) {
    const x=side*1.77;
    axle(g,m.edge,sink.y,sink.z,.38,side*1.64,side*1.83,40);
    axle(g,m.dark,sink.y,sink.z,.226,side*1.83,side*1.86);
    bolt(g,-1.86,sink.y,sink.z,.108);
    box(g,m.frame,x,1.04,sink.z,.13,1.24,.17);
    box(g,m.dark,x,1.712,sink.z,.16,.105,.24);
    // Near bearing arm runs back to the rim, clear of the entering sheet.
    box(g,m.frame,x,1.807,(near+sink.z)/2,.126,.12,sink.z-near+.17);
    box(g,m.dark,x,1.736,near-.01,.185,.025,.168);
    const y=side<0?1.41:1.11,z=riseZ+side*(.126+gauge/2);
    axle(g,m.silver,y,z,.125);
    axle(g,m.dark,y,z,.067,-1.8,1.8);
  }
  // Opposed full-width plenums, tapering lips and replaceable slot bars.
  for (const side of [-1,1]) {
    const z=riseZ+side*.56;
    axle(g,m.paint,knifeY,z,.243,-1.81,1.81,40);
    for(const k of [-1,1]){
      const x=1.83*k;
      axle(g,m.edge,knifeY,z,.274,k*1.81,k*1.87,32);
      axle(g,m.dark,knifeY,z,.212,k*1.87,k*1.9,32);
      axle(g,m.guard,knifeY,z,.112,k*1.9,k*1.94);
      for(let i=0;i<6;i++) bolt(g,-1.9,knifeY+.17*Math.sin(i*Math.PI/3),z+.17*Math.cos(i*Math.PI/3),.024);
    }
    for(const h of [-1,1]){
      box(g,m.edge,0,knifeY+h*.103,riseZ+side*.267,3.55,.064,.303).rotation.x=-side*h*.299;
      box(g,m.guard,0,knifeY+h*.042,riseZ+side*.094,3.54,.039,.055);
    }
    box(g,m.frame,0,knifeY+.224,z,3.42,.06,.13);
    for(let j=0;j<12;j++) pipe(g,m.dark,[(j-5.5)*.28,knifeY+.254,z],[(j-5.5)*.28,knifeY+.287,z],.035,6);
    axle(g,m.silver,knifeY,z,.11,1.94,2.92,24);
    pipe(g,m.frame,[2.92,.08,z],[2.92,knifeY,z],.14,24);
    for(const y of [.36,2.12]) pipe(g,m.edge,[2.92,y-.06,z],[2.92,y+.06,z],.19,24);
    box(g,m.dark,2.9,-.29,z,.71,.83,.61);
    box(g,m.frame,1.7,2,z,.16,.45,.13);
    box(g,m.dark,1.71,1.805,z,.25,.116,.45);
    const jet=new THREE.Mesh(new THREE.PlaneGeometry(3.49,.065),new THREE.ShaderMaterial({
      uniforms:{clock,running},transparent:true,depthWrite:false,side:THREE.DoubleSide,
      vertexShader:`varying vec2 p; void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`uniform float clock,running; varying vec2 p;
        void main(){float lines=sin(440.*p.x+sin(clock*5.+p.y*2.+p.x*45.));
        gl_FragColor=vec4(.88,.94,1.,running*(.39+.16*lines));}`,
    }));
    jet.rotation.x=side*1.13;jet.position.set(0,knifeY-.016,riseZ+side*.045);plant.add(jet);
  }
  // The exit tower carries the return roll well above the wiping zone.
  axle(g,m.silver,topRoll.y,topRoll.z,topRoll.r-gauge/2);
  for(const side of [-1,1]){
    const x=side*2.05;
    const post=side<0?44.08:41.86;
    box(g,m.frame,x,3.6,post,.29,8.62,.34);
    box(g,m.dark,x,7.16,(39.96+post)/2,.34,.36,post-39.96);
    axle(g,m.dark,topRoll.y,topRoll.z,.32,side*1.63,side*2.23);
    axle(g,m.edge,topRoll.y,topRoll.z,.204,side*2.23,side*2.28);
    for(const y of [.36,3.42,6.45]) box(g,m.guard,x,y,post,.31,.14,.36);
    box(g,m.black,x,-.58,post,.76,.26,.82);
  }
  box(g,m.dark,0,8.12,41.86,4.44,.14,.42);
  box(g,m.frame,-2.05,7.98,42.97,.34,.14,2.56);
  rail(g,3.89,-.71,33.19,44.48);
  return (p:number,seconds:number) => {
    clock.value=seconds;
    feeding.value=smooth(1.441,1.445,p);
    running.value=smooth(1.465,1.48,p);
  };
}
