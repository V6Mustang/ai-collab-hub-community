import {M} from './math.mjs';
const Rig=(()=>{
  const {Camera,PI,TAU,smooth,lerp,mix,clamp,pulse}=M;
  function auto(w,h,story,t,calm=false){
    const ar=w/h,mobile=ar<.89,extra=story.order.length>4,small=h<520;
    const b=story.bounds;
    const base=Math.max(b.w*(mobile?1.028:1.047),ar*(b.h*.7071+(small?5.14:3.544)));
    const meet=calm?0:smooth(t,story.meet-3.43,story.meet+.27)*(1-smooth(t,story.back-.58,story.back+3.654));
    const detail=Math.max(mobile?(extra?9.983:8.816):11.536,ar*(extra?10.481:8.391));
    const span=mix(base,detail,meet);
    const home=[b.cx,0,b.cz-.12],circle=[0,0,extra?1.22:.833];
    const focus=lerp(home,circle,meet);
    return new Camera(w,h,focus,span,0,PI/4);
  }
  function manual(w,h,cam){
    return new Camera(w,h,cam.center,cam.w,cam.yaw,PI/4);
  }
  function interpolate(a,b,k){
    return {center:lerp(a.center,b.center,k),yaw:M.angle(a.yaw,b.yaw,k),w:mix(a.w,b.w,k)};
  }
  return {auto,manual,interpolate};
})();


export {Rig};
