import {M} from './math.mjs';
// Mesh builder. Static placement is applied once. Each moving part has its own
// pivot in a GPU pose palette so a whole village can be submitted in one batch.
const Mesh=(()=>{
  const {add,sub,mul,unit,dot,cross,mix,lerp,clamp,PI,TAU,trs,product,point,rot3,normalMat,ident,frame}=M;
  const {cos,sin,hypot,min,max,abs}=Math;
  const colorCache=new Map();
  const rgb=c=>{
    if(Array.isArray(c))return c;
    let v=colorCache.get(c);
    if(!v){
      const a=typeof c==='number'?c:parseInt(c.replace('#',''),16);
      v=[(a>>16&255)/255,(a>>8&255)/255,(a&255)/255];colorCache.set(c,v);
    }
    return v;
  };
  const tint=(c,x)=>mul(rgb(c),x);
  const mixc=(a,b,t)=>lerp(rgb(a),rgb(b),t);
  const ico=(()=>{
    const t=(1+Math.sqrt(5))/2;
    const v=[[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]].map(unit);
    let f=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
    const levels=[];
    for(let l=0;l<=3;l++){
      levels.push({p:v.slice(),f:f.map(a=>a.slice())});
      if(l===3)break;
      const next=[],mid=new Map();
      function half(a,b){
        let k=min(a,b)*65536+max(a,b),n=mid.get(k);
        if(n===undefined){n=v.length;v.push(unit(add(v[a],v[b])));mid.set(k,n)}
        return n;
      }
      for(const [a,b,c] of f){
        const ab=half(a,b),bc=half(b,c),ca=half(c,a);
        next.push([a,ab,ca],[ab,b,bc],[ca,bc,c],[ab,bc,ca]);
      }
      f=next;
    }
    return levels;
  })();
  const XYZ=[1,1,1],O=M.origin;
  class Joint{
    constructor(id,parent,base,p,r,s){
      this.id=id;this.parent=parent;this.base=base;this.home=p;this.rot=r;this.size=s;
      this.color=[1,1,1];this.light=0;this.show=true;this.pose();
    }
    pose(p=this.home,r=this.rot,s=this.size){this.local=product(this.base,trs(p,r,s));return this}
    toWorld(p=O){return point(this.world,p)}
  }
  function polyNormal(a,b,c){return unit(cross(sub(b,a),sub(c,a)))}
  class Builder{
    constructor(reserve=196608){
      this.vertex=new Float32Array(12*reserve);
      this.index=new Uint32Array(2*reserve);
      this.used=0;this.ni=0;
      this.joints=[new Joint(0,null,ident(),O,0,1)];
      this.bone=this.joints[0];this.mat=ident();this.nor=ident();
      this.matId=0;this.baked=1;
    }
    with(matrix,fn){
      const old=this.mat,n=this.nor;
      this.mat=product(old,matrix);this.nor=normalMat(this.mat);
      fn();this.mat=old;this.nor=n;
    }
    at(p,r,fn){if(typeof r==='function'){fn=r;r=0} this.with(trs(p,r),fn)}
    form(p,r,s,fn){this.with(trs(p,r,s),fn)}
    paint(id,fn){const old=this.matId;this.matId=id;fn();this.matId=old}
    tone(f,fn){const k=this.baked;this.baked*=f;fn();this.baked=k}
    joint(p,r,fn,s=1){
      if(typeof r==='function'){fn=r;r=0}
      const m=this.mat,n=this.nor,b=this.bone;
      const joint=new Joint(this.joints.length,b,m,p,r,s);
      this.joints.push(joint);this.bone=joint;this.mat=ident();this.nor=ident();
      if(fn)fn(joint);
      this.bone=b;this.mat=m;this.nor=n;
      return joint;
    }
    // The low five bits describe the existing material. Only the new
    // street and cottage carry an optional construction step above them.
    staged(step,fn){
      const first=this.used;
      const value=fn();
      if(step)for(let i=first*12+10;i<this.used*12;i+=12)this.vertex[i]+=32*step;
      return value;
    }
    matrices(){
      if(!this.poses||this.poses.length!==this.joints.length*20)this.poses=new Float32Array(this.joints.length*20);
      const a=this.poses;
      for(const j of this.joints){
        j.visible=j.show&&(!j.parent||j.parent.visible);
        j.world=j.parent?product(j.parent.world,j.local):j.local;
        const off=j.id*20;
        if(j.visible){a.set(j.world,off);a.set(j.color,off+16);a[off+19]=j.light}
        else {a.fill(0,off,off+20);a[off+19]=-5}
      }
      return a;
    }
    vert(p,n,c,ao=1){
      const m=this.mat,r=this.nor,x=p[0],y=p[1],z=p[2],u=n[0],v=n[1],w=n[2];
      const i=this.used++*12;
      if(i>=this.vertex.length){
        const out=new Float32Array(this.vertex.length*2);out.set(this.vertex);this.vertex=out;
      }
      const a=this.vertex,b=rgb(c);
      a[i]=m[0]*x+m[4]*y+m[8]*z+m[12];a[i+1]=m[1]*x+m[5]*y+m[9]*z+m[13];a[i+2]=m[2]*x+m[6]*y+m[10]*z+m[14];
      const U=r[0]*u+r[4]*v+r[8]*w,V=r[1]*u+r[5]*v+r[9]*w,W=r[2]*u+r[6]*v+r[10]*w;
      const len=1/(Math.sqrt(U*U+V*V+W*W)||1);
      a[i+3]=U*len;a[i+4]=V*len;a[i+5]=W*len;
      a[i+6]=b[0];a[i+7]=b[1];a[i+8]=b[2];
      a[i+9]=this.bone.id;a[i+10]=this.matId;a[i+11]=ao*this.baked;
      return i/12;
    }
    face(a,b,c){
      if(this.ni+3>this.index.length){
        const out=new Uint32Array(this.index.length*2);out.set(this.index);this.index=out;
      }
      const i=this.ni;this.index[i]=a;this.index[i+1]=b;this.index[i+2]=c;this.ni+=3;
    }
    tri(a,b,c,color,n=polyNormal(a,b,c)){
      this.face(this.vert(a,n,color),this.vert(b,n,color),this.vert(c,n,color));
    }
    quad(a,b,c,d,color,n=polyNormal(a,b,c)){
      const o=this.used;this.vert(a,n,color);this.vert(b,n,color);this.vert(c,n,color);this.vert(d,n,color);
      this.face(o,o+1,o+2);this.face(o,o+2,o+3);
    }
    // Rounded block with true chamfer geometry along all twelve edges and corners.
    box(p,size,c,bevel=0,r=0){
      const h=size.map(v=>v*.5),b=min(bevel,...h.map(v=>v*.96));
      const draw=()=>{
        const q=h.map(x=>x-b);
        const v=(ax,s1,i,s2,j,s3)=>{const d=[0,0,0];d[ax]=h[ax]*s1;d[i]=q[i]*s2;d[j]=q[j]*s3;return d};
        for(let k=0;k<3;k++){
          const i=(k+1)%3,j=(k+2)%3;
          for(const s of [-1,1]){
            const n=[0,0,0];n[k]=s;
            this.quad(v(k,s,i,-1,j,-1),v(k,s,i,1,j,-1),v(k,s,i,1,j,1),v(k,s,i,-1,j,1),c,n);
            if(b<=0)continue;
            for(const t of [-1,1]){
              const w=n.slice();w[i]=t;
              const l=this.used,n1=n.slice(),n2=w.slice();n1[i]=t*.53;n2[k]=s*.53;
              this.vert(v(k,s,i,t,j,-1),n1,c);this.vert(v(k,s,i,t,j,1),n1,c);
              this.vert(v(i,t,k,s,j,1),n2,c);this.vert(v(i,t,k,s,j,-1),n2,c);
              this.face(l,l+1,l+2);this.face(l,l+2,l+3);
            }
          }
        }
        if(b>0)for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1])
          this.tri(v(0,x,1,y,2,z),v(1,y,2,z,0,x),v(2,z,0,x,1,y),c,[x,y,z]);
      };
      this.at(p,r,draw);
    }
    ball(p,r,c,level=1,soft=1,rot=0){
      const {p:vs,f}=ico[level];
      this.form(p,rot,r,()=>{
        if(soft>=.999){
          const k=this.used;
          for(const v of vs)this.vert(v,v,c);
          for(const [a,b,d] of f)this.face(a+k,b+k,d+k);
        }else{
          for(const [a,b,d] of f){
            const v=vs[a],w=vs[b],u=vs[d],n=polyNormal(v,w,u);
            this.face(this.vert(v,lerp(n,v,soft),c),this.vert(w,lerp(n,w,soft),c),this.vert(u,lerp(n,u,soft),c));
          }
        }
      });
    }
    // A profile is an ordered list of [height, radius, optional tone] rings.
    lathe(p,rows,c,n=16,soft=.88,rot=0){
      this.at(p,rot,()=>{
        const sn=[],cs=[];
        for(let i=0;i<n;i++){sn.push(sin(i*TAU/n));cs.push(cos(i*TAU/n))}
        for(let i=1;i<rows.length;i++){
          const [y0,r0,k0=1]=rows[i-1],[y1,r1,k1=1]=rows[i];
          const ny=r0-r1,nr=y1-y0;
          if(!r0&&!r1)continue;
          if(abs(ny)+abs(nr)<.000001)continue;
          if(soft>=.999){
            const o=this.used;
            for(let j=0;j<n;j++){
              const x=sn[j],z=cs[j],N=[x*nr,ny,z*nr];
              this.vert([x*r0,y0,z*r0],N,c,k0);this.vert([x*r1,y1,z*r1],N,c,k1);
              const a=o+j*2,b=o+(j+1)%n*2;
              if(r0)this.face(a,b,a+1);
              if(r1)this.face(a+1,b,b+1);
            }
          }else for(let j=0;j<n;j++){
            const k=(j+1)%n,x=sn[j],z=cs[j],xx=sn[k],zz=cs[k],o=this.used;
            const xn=(x+xx)*.5,zn=(z+zz)*.5;
            const n0=[mix(xn,x,soft)*nr,ny,mix(zn,z,soft)*nr],n1=[mix(xn,xx,soft)*nr,ny,mix(zn,zz,soft)*nr];
            this.vert([x*r0,y0,z*r0],n0,c,k0);this.vert([xx*r0,y0,zz*r0],n1,c,k0);
            this.vert([xx*r1,y1,zz*r1],n1,c,k1);this.vert([x*r1,y1,z*r1],n0,c,k1);
            if(r0)this.face(o,o+1,o+2);
            if(r1)this.face(o,o+2,o+3);
          }
        }
      });
    }
    cyl(p,r,h,c,n=14,b=0,rot=0,soft=1){
      const d=h/2;
      b=min(b,r*.9,d*.95);
      this.lathe(p,b?[[ -d,0],[-d,r-b],[-d+b,r],[d-b,r],[d,r-b],[d,0]]:[[-d,0],[-d,r],[d,r],[d,0]],c,n,soft,rot);
    }
    rod(a,b,r,c,n=8,end=r,cap=false){
      const d=hypot(...sub(b,a))*.5;
      if(d<1e-5)return;
      this.with(frame(a,b),()=>this.lathe(O,cap?[[-d,0],[-d,r],[d,end],[d,0]]:[[-d,r],[d,end]],c,n,1));
    }
    beam(a,b,w,c,depth=w,bevel=.012){
      const len=hypot(...sub(a,b));
      if(len>.00001)this.with(frame(a,b),()=>this.box(O,[w,len,depth],c,bevel));
    }
    hoop(p,r,b,c,n=24,rot=0,v=6,start=0,end=TAU){
      this.at(p,rot,()=>{
        const o=this.used;
        for(let j=0;j<=n;j++){
          const a=mix(start,end,j/n),x=sin(a),z=cos(a);
          for(let i=0;i<v;i++){
            const t=TAU*i/v,w=r+cos(t)*b;
            this.vert([x*w,sin(t)*b,z*w],[x*cos(t),sin(t),z*cos(t)],c);
            if(j){
              const k=o+j*v+i,l=o+j*v+(i+1)%v;
              this.face(k-v,k,l);this.face(k-v,l,l-v);
            }
          }
        }
      });
    }
    // Parallel transport keeps the cross section continuous on curved hair and rope.
    tube(pts,r,c,n=7){
      const o=this.used;let old=null;
      for(let i=0;i<pts.length;i++){
        const dir=unit(sub(pts[min(i+1,pts.length-1)],pts[max(0,i-1)]));
        let x=old?unit(sub(old,mul(dir,dot(old,dir)))):unit(cross(dir,abs(dir[2])>.8?[1,0,0]:[0,0,1]));
        if(dot(x,x)<.5)x=unit(cross(dir,[0,1,0]));
        const y=cross(dir,x);old=x;
        const radius=Array.isArray(r)?r[i]:r;
        for(let j=0;j<n;j++){
          const a=j*TAU/n,normal=add(mul(x,cos(a)),mul(y,sin(a)));
          this.vert(add(pts[i],mul(normal,radius)),normal,c);
          if(i){
            const a=o+i*n+j,b=o+i*n+(j+1)%n;
            this.face(a-n,b-n,b);this.face(a-n,b,a);
          }
        }
      }
    }
    // Convex or star-shaped 2D section in XY, extruded along local Z.
    plaque(p,poly,depth,c,rot=0){
      this.at(p,rot,()=>{
        const mid=poly.reduce((a,b)=>[a[0]+b[0]/poly.length,a[1]+b[1]/poly.length],[0,0]),h=depth*.5;
        const winding=Math.sign(poly.reduce((s,a,i)=>{const b=poly[(i+1)%poly.length];return s+a[0]*b[1]-a[1]*b[0]},0));
        for(let i=0;i<poly.length;i++){
          const a=poly[i],b=poly[(i+1)%poly.length];
          this.tri([...mid,h],[...a,h],[...b,h],c,[0,0,1]);
          this.tri([...mid,-h],[...a,-h],[...b,-h],c,[0,0,-1]);
          this.quad([...a,h],[...a,-h],[...b,-h],[...b,h],c,[(b[1]-a[1])*winding,(a[0]-b[0])*winding,0]);
        }
      });
    }
    star(p,r,c,k=5,rot=0,d=.065,inner=.49){
      const poly=Array.from({length:k*2},(_,i)=>{const a=PI*i/k,R=r*(i%2?inner:1);return [sin(a)*R,cos(a)*R]});
      this.plaque(p,poly,d,c,rot);
    }
    arch(p,w,h,d,c,rot=0,n=14){
      const a=[[-w*.5,0],[w*.5,0]];
      for(let i=0;i<=n;i++)a.push([w*.5*cos(i*PI/n),h-w*.5+w*.5*sin(i*PI/n)]);
      this.plaque(p,a,d,c,rot);
    }
  }
  return {Builder,rgb,tint,mixc};
})();


export {Mesh};
