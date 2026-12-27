// Reorder triangle indices once when a scene is uploaded. Static geometry
// lives in bounded cells. Jointed elements keep their original vertex indices.
const TownBatches=(()=>{
  const {abs,min,max,floor}=Math;
  function split(mesh){
    const v=mesh.vertex,a=mesh.index,cache=new Map();
    const packet=(kind,index)=>({kind,index,first:0,length:0,lo:[Infinity,Infinity,Infinity],hi:[-Infinity,-Infinity,-Infinity]});
    const slots=[],temporary=new Uint16Array(mesh.ni/3);
    function next(kind){
      const t=packet(kind,slots.length);slots.push(t);return t;
    }
    const effects=next('joints'),water=next('sea'),paper=next('people');
    for(let i=0;i<mesh.ni;i+=3){
      const x=a[i]*12,y=a[i+1]*12,z=a[i+2]*12,kind=v[x+10];
      let cell;
      if(kind===2)cell=water;
      else if(kind===20)cell=paper;
      else if(v[x+9]!==0)cell=effects;
      else{
        const ix=floor((v[x]+v[y]+v[z])/14.4),iz=floor((v[x+2]+v[y+2]+v[z+2])/14.4);
        const key=(ix+32768)+(iz+32768)*65536;
        cell=cache.get(key);
        if(!cell){cell=next('world');cell.ix=ix;cell.iz=iz;cache.set(key,cell)}
        for(let k=0;k<3;k++){
          cell.lo[k]=min(cell.lo[k],v[x+k],v[y+k],v[z+k]);
          cell.hi[k]=max(cell.hi[k],v[x+k],v[y+k],v[z+k]);
        }
      }
      temporary[i/3]=cell.index;cell.length+=3;
    }
    const blocks=[...cache.values()].sort((a,b)=>b.iz-a.iz||a.ix-b.ix);
    let total=0;
    for(const c of [...blocks,effects,water,paper]){
      c.first=c.next=total;total+=c.length;
      if(c.kind!=='world')continue;
      c.center=c.lo.map((x,i)=>(x+c.hi[i])*.5);
      c.extent=c.lo.map((x,i)=>(c.hi[i]-x)*.5+.095);
    }
    const buffer=new Uint32Array(total);
    for(let i=0;i<total;i+=3){
      const c=slots[temporary[i/3]],q=c.next;
      buffer[q]=a[i];buffer[q+1]=a[i+1];buffer[q+2]=a[i+2];c.next+=3;
    }
    const statics=effects.first;
    function ranges(camera,submit){
      const C=camera.center,r=camera.right,u=camera.top;
      let start=-1,len=0;
      for(const c of blocks){
        const p=c.center,e=c.extent,x=p[0]-C[0],y=p[1]-C[1],z=p[2]-C[2];
        const horiz=abs(x*r[0]+z*r[2])-e[0]*abs(r[0])-e[2]*abs(r[2]);
        const vert=abs(x*u[0]+y*u[1]+z*u[2])-e[0]*abs(u[0])-e[1]*abs(u[1])-e[2]*abs(u[2]);
        if(horiz>camera.w*.5||vert>camera.h*.5){
          if(len)submit(start,len);
          start=-1;len=0;
        }else{
          if(start<0)start=c.first;
          len+=c.length;
        }
      }
      if(len)submit(start,len);
    }
    return {buffer,blocks,statics,effects,water,paper,ranges};
  }
  return {split};
})();


export {TownBatches};
