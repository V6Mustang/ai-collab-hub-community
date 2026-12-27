const M=(()=>{
  const {sin,cos,sqrt,hypot,min,max,abs,PI}=Math,TAU=PI*2;
  const clamp=(n,l=0,h=1)=>min(h,max(l,n)),mix=(a,b,f)=>a+(b-a)*f;
  const ramp=(v,a,b)=>clamp((v-a)/(b-a));
  const smooth=(v,a=0,b=1)=>{const r=ramp(v,a,b);return r*r*(3-2*r)};
  const pulse=(v,a,b,e=.3)=>smooth(v,a,a+e)*(1-smooth(v,b-e,b));
  const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const mul=(a,t)=>[a[0]*t,a[1]*t,a[2]*t],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=a=>mul(a,1/(hypot(...a)||1)),lerp=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
  const angle=(a,b,t)=>a+Math.atan2(sin(b-a),cos(b-a))*t;
  const rng=seed=>()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const origin=[0,0,0],up=[0,1,0],xyz=[1,1,1];
  // Right-handed affine transforms. +Z is the front of a cottage.
  const ident=()=>[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
  function trs(pos=origin,rot=origin,s=xyz){
    if(typeof s==='number')s=[s,s,s];
    if(typeof rot==='number')rot=[0,rot,0];
    const cx=cos(rot[0]),sx=sin(rot[0]),cy=cos(rot[1]),sy=sin(rot[1]),cz=cos(rot[2]),sz=sin(rot[2]);
    return [
     (cy*cz+sy*sx*sz)*s[0],cx*sz*s[0],(-sy*cz+cy*sx*sz)*s[0],0,
     (-cy*sz+sy*sx*cz)*s[1],cx*cz*s[1],(sy*sz+cy*sx*cz)*s[1],0,
     sy*cx*s[2],-sx*s[2],cy*cx*s[2],0,
     pos[0],pos[1],pos[2],1];
  }
  function product(a,b){
    const m=new Array(16);
    for(let i=0;i<16;i+=4){
      for(let j=0;j<3;j++)m[i+j]=a[j]*b[i]+a[j+4]*b[i+1]+a[j+8]*b[i+2]+(i===12?a[12+j]:0);
      m[i+3]=i===12?1:0;
    }
    return m;
  }
  function point(m,v){return [m[0]*v[0]+m[4]*v[1]+m[8]*v[2]+m[12],m[1]*v[0]+m[5]*v[1]+m[9]*v[2]+m[13],m[2]*v[0]+m[6]*v[1]+m[10]*v[2]+m[14]]}
  function rot3(m,v){return [m[0]*v[0]+m[4]*v[1]+m[8]*v[2],m[1]*v[0]+m[5]*v[1]+m[9]*v[2],m[2]*v[0]+m[6]*v[1]+m[10]*v[2]]}
  function normalMat(m){
    const x=m.slice(0,3),y=m.slice(4,7),z=m.slice(8,11);
    const u=cross(y,z),v=cross(z,x),w=cross(x,y);
    const sign=dot(u,x)<0?-1:1;
    return [...mul(u,sign),0,...mul(v,sign),0,...mul(w,sign),0];
  }
  function frame(a,b){
    const y=unit(sub(b,a)),x=unit(cross(y,abs(y[2])>.98?[1,0,0]:[0,0,1])),z=cross(x,y);
    return [...x,0,...y,0,...z,0,...lerp(a,b,.5),1];
  }
  class Camera{
    constructor(width,height,center,w,yaw=0,pitch=PI/4){
      this.width=width;this.height=height;this.center=center;this.w=w;this.h=w*height/width;
      this.scale=width/w;this.yaw=yaw;this.pitch=pitch;
      const s=sin(yaw),c=cos(yaw),a=sin(pitch),b=cos(pitch);
      this.right=[c,0,-s];this.top=[-s*a,b,-c*a];this.eye=[s*b,a,c*b];
    }
    project(p){
      const q=sub(p,this.center);
      return [this.width*.5+dot(q,this.right)*this.scale,this.height*.5-dot(q,this.top)*this.scale,dot(q,this.eye)];
    }
    ground(px,py,y=0){
      const v=(this.height/2-py)/this.scale;
      const q=add(add(this.center,mul(this.right,(px-this.width/2)/this.scale)),mul(this.top,v));
      return add(q,mul(this.eye,(y-q[1])/this.eye[1]));
    }
  }
  return {clamp,mix,ramp,smooth,pulse,angle,add,sub,mul,dot,cross,unit,lerp,rng,origin,up,ident,trs,product,point,rot3,normalMat,frame,Camera,PI,TAU};
})();


export {M};
