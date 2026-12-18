import { smooth } from './casting-story.ts';
import { lineState } from './processing-state.ts';
import type { getCastingFrame } from './casting-camera.ts';

export function followLine(p:number,aspect:number,above:boolean,frame:ReturnType<typeof getCastingFrame>) {
  const pose={...frame,yaw:frame.reveal*.78};
  if(p<=1) return pose;
  const s=lineState(p);
  const look=(t:number,z:number,y:number,size:number,width:number,pitch:number,yaw:number)=>{
    const hh=Math.max(size,width/Math.max(aspect,.1));
    pose.pivotZ+=(z-pose.pivotZ)*t;
    pose.pivotY+=(y+(above?hh*.29:0)-pose.pivotY)*t;
    pose.halfHeight+=(hh-pose.halfHeight)*t;
    pose.pitch+=(pitch-pose.pitch)*t;
    pose.yaw+=(yaw-pose.yaw)*t;
  };
  // Move ahead of the bite, pick up the winding axis, then travel with the car.
  look(smooth(1,1.056,p),11.68,1.45,3.96,4.58,.49,.94);
  look(smooth(1.048,1.101,p),16.83,2.18,4.53,5.18,.46,1.04);
  look(smooth(1.106,1.178,p),s.coilZ-.34,1.46+s.lift,2.66,3.56,.38,.95);
  look(smooth(1.216,1.27,p),s.coilZ,1.42+s.lift,2.6,3.32,.39,1.12);
  look(smooth(1.339,1.419,p),32.48,1.72,3.43,4.55,.43,1.04);
  look(smooth(1.401,1.48,p),38.52,2.2,4.04,4.7,.45,1.06);
  look(smooth(1.495,1.615,p),39.24,1.96,3.41,3.95,.36,.98);
  return pose;
}
