import {M} from './math.mjs';
const TownGrid=(()=>{
  // Integer cells are centred on (x,z). The positive z direction faces the player.
  const {floor,ceil,max,min,abs,hypot,round,sign}=Math;
  const center=[0,0,2],plaza={x:-3,z:-1,w:7,h:7},pond={x:-6,z:8,w:13,h:9};
  const dirs=[[0,1],[1,0],[0,-1],[-1,0]];
  const key=(x,z)=>x+','+z,at=([x,z])=>[x,0,z];
  const mid=r=>[r.x+(r.w-1)*.5,0,r.z+(r.h-1)*.5];
  function each(r,fn){
    for(let z=r.z;z<r.z+r.h;z++)for(let x=r.x;x<r.x+r.w;x++)fn(x,z);
  }
  function hash(x,z,seed=0x8927){
    let v=Math.imul(x,0x1f123bb5)^Math.imul(z,0x54ab672f)^seed;
    v=Math.imul(v^(v>>>16),0x45d9f3b);return (v^(v>>>16))>>>0;
  }
  function field(){
    const cells=new Map(),placed=[];
    const get=(x,z)=>cells.get(key(x,z)),free=(x,z)=>!get(x,z);
    function fits(r){
      if(![r.x,r.z,r.w,r.h].every(Number.isInteger)||r.w<1||r.h<1)return false;
      for(let z=r.z;z<r.z+r.h;z++)for(let x=r.x;x<r.x+r.w;x++)if(!free(x,z))return false;
      return true;
    }
    function reserve(kind,r,values={}){
      if(!fits(r))throw Error('地块被占用 '+key(r.x,r.z)+' '+kind);
      const o={kind,x:r.x,z:r.z,w:r.w,h:r.h,...values};
      each(o,(x,z)=>cells.set(key(x,z),o));
      placed.push(o);return o;
    }
    return {cells,placed,get,free,fits,reserve};
  }
  const sideOf=x=>x<0?-1:1;
  // A growable frontier of blocks with alternating back gardens. Only the four
  // founders have reserved addresses. There is no population or district modulus.
  function candidate(col,row){
    const x=sideOf(col)*(4+(abs(col)-1)*7),z=row*10-(abs(col)===1&&row<=0?5:0);
    const plot={x:x-2,z:z-2,w:5,h:5};
    return {...plot,col,row,pos:mid(plot),side:sideOf(x),entry:[x,z+2],exit:[x,z+3],yaw:0,scale:1};
  }
  // Keep a lane free in front of each possible row. Roads can share a junction
  // without cutting through either an existing home or a future front garden.
  function potential(x,z){
    if(abs(x)<2)return false;
    const col=1+round((abs(x)-4)/7);
    if(abs(abs(x)-(4+(col-1)*7))>2)return false;
    const row=round((z+(col===1&&z<1?5:0))/10);
    const p=candidate(col,row);
    return abs(p.pos[2]-z)<=2;
  }
  const founders=[[-1,0],[-2,0],[1,0],[2,0]];
  const square=(x,z)=>abs(x)<=3&&abs(z-2)<=3;
  function city(){
    const occ=field(),plots=[],streets=[],frontier=new Map(),built=new Set(),links=new Map();
    const neighbors=p=>dirs.map(([a,b])=>[p.col+a||-p.col,p.row+b]);
    occ.reserve('square',plaza);
    occ.reserve('pond',pond);
    each(plaza,(x,z)=>links.set(key(x,z),null));
    function pave(x,z,to,i){
      if(!occ.free(x,z))throw Error('街道冲突');
      const q=occ.reserve('lane',{x,z,w:1,h:1},{born:i});
      links.set(key(x,z),to);streets.push(q);
    }
    pave(0,6,[0,5],-1);pave(0,7,[0,6],-1);
    function offer(col,row){
      if(!col)return;
      const k=key(col,row);
      if(built.has(k)||frontier.has(k))return;
      const prop=candidate(col,row);
      if(occ.fits(prop)&&(occ.free(...prop.exit)||links.has(key(...prop.exit))))frontier.set(k,prop);
    }
    // Meet an existing street using a breadth-first search with a bias for
    // straight, inward turns. The original approach to the square stays intact.
    function connect(p){
      const first=p.exit,pending=[first],back=new Map([[key(...first),null]]),steps=new Map([[key(...first),0]]);
      let best=null,limit=Infinity;
      for(let n=0;n<pending.length;n++){
        const q=pending[n],k=key(...q);
        const depth=steps.get(k);
        if(depth>limit)break;
        if(links.has(k)){
          const branch=[];
          for(let v=back.get(k);v;v=back.get(key(...v)))branch.unshift(v);
          const path=branch.slice();
          for(let v=q;v;v=links.get(key(...v)))path.push(v);
          const score=branch.length*.32+path.length*.68;
          if(!best||score<best.score)best={branch,path,score};
          limit=min(limit,depth+7,ceil(score));continue;
        }
        const prev=back.get(k);
        const vote=([x,z])=>abs(x)+abs(z-2)+(prev&&x-prev[0]&&z-prev[1] ? .43:0)+abs(x)*.003;
        const options=dirs.map(([a,b])=>[q[0]+a,q[1]+b]).sort((a,b)=>vote(a)-vote(b));
        for(const u of options){
          const d=key(...u);
          if(back.has(d))continue;
          if(!links.has(d)&&(!occ.free(...u)||potential(...u)))continue;
          back.set(d,q);steps.set(d,depth+1);pending.push(u);
        }
      }
      if(best)return best;
      throw Error('没有通往讨论广场的路');
    }
    function choose(){
      if(plots.length<4)return candidate(...founders[plots.length]);
      let best=null,minScore=Infinity;
      for(const p of frontier.values()){
        if(!occ.fits(p))continue;
        const [x,,z]=p.pos;
        const peers=neighbors(p).filter(q=>built.has(key(...q))).length;
        let near=14;
        for(const [dx,dz] of dirs){
          for(let d=0;d<near;d++)if(links.has(key(p.exit[0]+d*dx,p.exit[1]+d*dz))){near=d;break}
        }
        const score=hypot(x*.89,(z-1)*1.07)+min(near,14)*.16-.34*peers+hash(x,z)%401*.001;
        if(score<minScore){best=p;minScore=score}
      }
      if(!best)throw Error('没有可达的住宅用地');
      return best;
    }
    function grow(){
      const p=choose(),k=key(p.col,p.row),i=plots.length;
      frontier.delete(k);built.add(k);
      occ.reserve('home',p,{slot:i});
      const {branch,path}=connect(p);
      for(let j=branch.length-1;j>=0;j--)pave(...branch[j],path[j+1],i);
      // Reevaluate only the edges of this home, not the previously built town.
      const pre={...p,i,kind:'home',path,branch,gate:path.at(-1),home:at(p.exit),
        door:[p.pos[0],.121,p.pos[2]+1.672],
        porch:[p.pos[0],.075,p.pos[2]+2.138],
        step:[p.pos[0]-p.side*.87,.043,p.pos[2]+3.285]};
      plots.push(pre);
      for(const q of neighbors(p))offer(...q);
      return pre;
    }
    return {occ,plots,streets,grow};
  }
  const cache=city();
  function locate(index){
    if(!Number.isInteger(index)||index<0)throw Error('无效住址');
    while(cache.plots.length<=index)cache.grow();
    return cache.plots[index];
  }
  function bounds(plots){
    const b={left:-6,right:6,back:-5,front:6};
    for(const p of plots){
      b.left=min(b.left,p.pos[0]-3.3);b.right=max(b.right,p.pos[0]+3.3);
      b.back=min(b.back,p.pos[2]-6.18);b.front=max(b.front,p.pos[2]+4.65);
    }
    b.front=max(b.front,9.85);
    b.cx=(b.left+b.right)/2;b.cz=(b.front+b.back)/2;
    b.w=b.right-b.left;b.h=b.front-b.back;
    return b;
  }


  function town(count=4){
    if(!Number.isSafeInteger(count)||count<1)throw Error('需要住户');
    locate(count-1);
    const plots=cache.plots.slice(0,count),streets=cache.streets.filter(r=>r.born<count);
    const b=bounds(plots),land=field(),props=[];
    land.reserve('square',plaza);land.reserve('pond',pond);
    for(const p of plots)land.reserve('home',p,{slot:p.i});
    for(const r of streets)land.reserve('lane',r,{born:r.born});
    function place(kind,x,z,w=1,h=1,data={}){
      const box={x,z,w,h};
      if(!land.fits(box))return;
      const o=land.reserve(kind,box,data);props.push(o);return o;
    }
    for(const s of [-1,1]){
      const side=s<0?-1:1;
      place('bench',s<0?-6:5,1,2,1,{side});
      place('lamp',s*4,4);
      place('lamp',s*2,7);
      place('flowerbed',s*5,2);
      place('flowerbed',s*4,5);
      place('flowerbed',s*3,7);
      place('shrub',s*2,6);
      place('tree',s*7,-4,1,1,{style:s>0?6:0,size:1.34});
      place('tree',s*9,-4,1,1,{style:s>0?4:6,size:1.28});
      place('tree',s*13,-4,1,1,{style:1,size:1.31});
      place('tree',s*13,5,1,1,{style:6,size:1.18});
      place('tree',s*9,6,1,1,{style:s>0?0:1,size:1.14});
      place('tree',s*6,6,1,1,{style:s>0?5:6,size:.96});
      place('lamp',s*6,-1);
      place('shrub',s*1,-4);place('shrub',s*7,0);
    }
    const nearDoor=(x,z)=>{
      for(let dz=-1;dz<=2;dz++)for(let dx=-2;dx<=2;dx++){
        const entry=land.get(x+dx,z+dz);
        if(entry?.kind==='home'&&abs(plots[entry.slot].exit[1]-z)<1.98)return true;
      }
      return false;
    };
    const large=count>18;
    for(let z=floor(b.back)-4;z<=ceil(b.front)+4;z++)for(let x=floor(b.left)-4;x<=ceil(b.right)+4;x++){
      if(!land.free(x,z)||abs(x)<=4&&z>=-1&&z<=5)continue;
      const u=hash(x,z),R=M.rng(u),pick=R();
      const dist=hypot(x,z-2),border=x<b.left+.6||x>b.right-.6||z<b.back+2.18||z>b.front-.53;
      const outside=border||z<=-4||abs(x)>6&&z<1||abs(x)>10&&z>5||dist>12.8;
      if(!border&&nearDoor(x,z))continue;
      const nextDoor=dirs.some(([dx,dz])=>land.get(x+dx,z+dz)?.kind==='lane');
      if((outside||z>=7&&abs(x)>5)&&pick<(border?.32:.24)&&!nextDoor&&!(abs(x)<2&&z>-10)){
        if(!dirs.some(([dx,dz])=>land.get(x+dx,z+dz)?.kind==='tree')){
          place('tree',x,z,1,1,{style:[0,1,1,2,3,4,4,5,6,7][floor(10*R())],size:.75+R()*(border?.93:.272)});
        }
      }else if(pick<(outside?.48:.102)&&!nextDoor&&dist>5.412)place('shrub',x,z);
      else if(pick>.876&&dist>4.67&&!large)place('flowers',x,z);
      else if(pick>.72&&!large)place('grass',x,z);
      else if(nextDoor&&dist>9&&u%17===0)place('lamp',x,z);
    }
    return {count,plots,streets,bounds:b,props,land};
  }
  return {key,at,mid,center,plaza,pond,dirs,each,hash,field,town,locate,bounds};
})();


export {TownGrid};
