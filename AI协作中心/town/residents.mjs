import {M} from './math.mjs';
import {TownStory} from './story.mjs';
const PAPER={
 "W": 320,
 "H": 384,
 "rows": [
  {
   "name": "idle0",
   "n": 4,
   "src": "/town/paper/idle0.webp"
  },
  {
   "name": "idle1",
   "n": 4,
   "src": "/town/paper/idle1.webp"
  },
  {
   "name": "idle2",
   "n": 4,
   "src": "/town/paper/idle2.webp"
  },
  {
   "name": "idle3",
   "n": 4,
   "src": "/town/paper/idle3.webp"
  },
  {
   "name": "working0",
   "n": 4,
   "src": "/town/paper/working0.webp"
  },
  {
   "name": "working1",
   "n": 4,
   "src": "/town/paper/working1.webp"
  },
  {
   "name": "working2",
   "n": 4,
   "src": "/town/paper/working2.webp"
  },
  {
   "name": "working3",
   "n": 4,
   "src": "/town/paper/working3.webp"
  },
  {
   "name": "working4",
   "n": 4,
   "src": "/town/paper/working4.webp"
  },
  {
   "name": "working5",
   "n": 4,
   "src": "/town/paper/working5.webp"
  },
  {
   "name": "done0",
   "n": 4,
   "src": "/town/paper/done0.webp"
  },
  {
   "name": "done1",
   "n": 4,
   "src": "/town/paper/done1.webp"
  },
  {
   "name": "shut0",
   "n": 4,
   "src": "/town/paper/shut0.webp"
  },
  {
   "name": "focus0",
   "n": 4,
   "src": "/town/paper/focus0.webp"
  },
  {
   "name": "front0",
   "n": 3,
   "src": "/town/paper/front0.webp"
  },
  {
   "name": "front1",
   "n": 3,
   "src": "/town/paper/front1.webp"
  },
  {
   "name": "front2",
   "n": 3,
   "src": "/town/paper/front2.webp"
  },
  {
   "name": "front3",
   "n": 3,
   "src": "/town/paper/front3.webp"
  },
  {
   "name": "front4",
   "n": 3,
   "src": "/town/paper/front4.webp"
  },
  {
   "name": "front5",
   "n": 3,
   "src": "/town/paper/front5.webp"
  },
  {
   "name": "front6",
   "n": 3,
   "src": "/town/paper/front6.webp"
  },
  {
   "name": "front7",
   "n": 3,
   "src": "/town/paper/front7.webp"
  },
  {
   "name": "rear0",
   "n": 3,
   "src": "/town/paper/rear0.webp"
  },
  {
   "name": "rear1",
   "n": 3,
   "src": "/town/paper/rear1.webp"
  },
  {
   "name": "rear2",
   "n": 3,
   "src": "/town/paper/rear2.webp"
  },
  {
   "name": "rear3",
   "n": 3,
   "src": "/town/paper/rear3.webp"
  },
  {
   "name": "rear4",
   "n": 3,
   "src": "/town/paper/rear4.webp"
  },
  {
   "name": "rear5",
   "n": 3,
   "src": "/town/paper/rear5.webp"
  },
  {
   "name": "rear6",
   "n": 3,
   "src": "/town/paper/rear6.webp"
  },
  {
   "name": "rear7",
   "n": 3,
   "src": "/town/paper/rear7.webp"
  }
 ]
};
// The original hub characters are flat cutouts. No 3D character mesh, bones or
// replacement costume. Only a camera-facing rectangle and the foot position move.
const People=(()=>{
  const {sin,cos,abs,max,min,PI,floor}=Math;
  const {clamp,mix,add}=M;
  const poses={};
  // All Hub participants, including parallel sessions, share their model's
  // character sheets. The standalone demo's placeholder critters are not needed.
  // Keep just the static paper sheets through a quick exit and re-entry.
  // Do not retain a task, a person, scene geometry, a canvas or a GL context.
  // The browser remains free to discard decoded image surfaces under pressure.
  const lifetime=20000;
  let sheets=null,until=0,timer=0;
  function forget(){
    sheets=null;
    clearTimeout(timer);timer=until=0;
    document.removeEventListener('visibilitychange',hide);
    window.removeEventListener('pagehide',forget);
  }
  function hide(){if(document.hidden)forget()}
  function atlas(){
    if(typeof document==='undefined')return decodeSheets();
    const now=performance.now();
    const bypass=document.hidden||globalThis.navigator?.deviceMemory<=2;
    if(sheets&&(bypass||now>=until))forget();
    if(bypass)return decodeSheets();
    if(!sheets){
      const batch=decodeSheets();
      sheets=batch;
      // An older, cancelled load must not evict a more recent success.
      batch.catch(()=>{if(sheets===batch)forget()});
      document.addEventListener('visibilitychange',hide);
      window.addEventListener('pagehide',forget);
    }
    clearTimeout(timer);until=now+lifetime;
    timer=setTimeout(forget,lifetime);
    return sheets;
  }
  async function decodeSheets(){
    const {W,H,rows}=PAPER,extras=[];
    let k=0;
    for(const row of rows){
      poses[row.name]=k;
      k+=row.n;
    }
    // The strip canvas already decodes each sheet as it is copied. Forcing
    // all 30 decodes first also forces a second pass on some browsers.
    const loaded=await Promise.all(rows.map(row=>new Promise((resolve,reject)=>{
      const image=new Image();
      function settle(event){
        image.onload=image.onerror=null;
        if(event.type!=='load'||image.naturalWidth!==row.n*W||image.naturalHeight!==H){
          reject(Error('角色资源不可用 '+row.name));return;
        }
        resolve({n:row.n,image});
      }
      image.onload=image.onerror=settle;
      image.src=row.src;
    })));
    return {W,H,rows:loaded,extras};
  }
  function figure(g,a){
    const i=['codex','claude','gemini','deepseek'].indexOf(a.art||a.id);
    if(i<0)throw Error('Unknown member art');
    const tag=g.joint([0,0,0],()=>{
      g.paint(20,()=>{
        const uv=[[0,1],[1,1],[1,0],[0,0]],verts=[[-.5,0],[.5,0],[.5,1],[-.5,1]],k=g.used;
        for(let j=0;j<4;j++)g.vert([...verts[j],0],[0,0,1],[...uv[j],0]);
        g.face(k,k+1,k+2);g.face(k,k+2,k+3);
      });
    });
    g.feet??=new Float32Array(48);
    const slot=(g.figureCount||0)*3;g.figureCount=(g.figureCount||0)+1;
    g.people=Math.min(16,(g.people||0)+1);
    function tick(tm,state,tap=0,calm=false,camAngle=0){
      tag.show=!state.hidden&&!(state.size<.008);
      if(!tag.show){if(slot<48)g.feet[slot+2]=0;return}
      const {mode,pos,yaw,distance}=state,walking=mode==='walk'||mode==='return',gather=mode==='meet';
      if(mode==='sleep'){
        const breath=calm?0:sin(tm*1.551);
        const h=2.337+.022*breath;
        tag.light=poses.shut0+i;
        tag.pose(pos,[0,0,.066+.008*breath],[h*PAPER.W/PAPER.H,h,1]);
        if(slot<48)g.feet[slot+2]=0;
        return;
      }
      const work=mode==='work'||mode==='review'||mode==='waiting';
      const happy=mode==='done'||tap>.15;
      const ph=calm?0:tm*2.49+a.index*1.38,blink=!calm&&(tm+a.index*.727)%(3.85+.23*a.index)<.115;
      const relative=state.gaze??yaw;
      const back=walking&&cos(yaw-camAngle)<-.39&&state.speed>.02;
      const direction=sin(relative-camAngle);
      const stride=distance*PI/.346;
      const scale=walking?state.speed:0;
      let size=2.131,turn=0,mirror=false,lift=0;
      if(i>=0&&i<3&&(walking||gather)&&tap<.09){
        const step=walking&&!calm?(floor((distance/.691)*8+.5)%8+8)%8:0;
        tag.light=poses[(back?'rear':'front')+step]+i;
        size=i===1?2.24:2.186;
        mirror=(i===2?direction>.1:direction<-.1);
        lift=-.039;
        if(gather)turn=.032*sin(ph*.96)+.033*direction;
      }else{
        const stage=happy?'done'+(floor(ph*1.2)&1):work?blink?'focus0':'working'+floor(ph*2.23)%6:blink?'shut0':'idle'+(floor(ph*.82)&3);
        tag.light=poses[stage]+i;
        if(i===3)size*=.956;
        lift=(!calm&&walking?.192*abs(sin(stride))*scale:0);
        turn=walking&&!calm?sin(stride)*.089*scale:!calm?.014*sin(ph*.59):0;
      }
      const jump=calm?0:(tap*.236+(mode==='done'?max(0,sin(ph*1.321))*.085:0));
      const talk=state.notice&&!work&&!calm;
      if(talk)lift+=.046*max(0,sin(ph*2));
      if(state.incoming&&!calm)turn+=.042*sin(ph*1.5);
      size*=state.size??1;
      const h=size*(1+.014*sin(ph)*(!calm?1:0)+.015*scale);
      const w=h*PAPER.W/PAPER.H;
      const bias=(walking||gather?-.221:-.162)*(state.size??1);
      const xz=[pos[0],pos[1]+jump+lift+bias,pos[2]];
      tag.pose(xz,[0,0,turn+tap*.098],[mirror?-w:w,h,1]);
      if(slot<48){g.feet[slot]=pos[0];g.feet[slot+1]=pos[2];g.feet[slot+2]=(.954-jump-.3*scale)*Math.min(1,state.size??1)}
    }
    return {tick};
  }
  function lineup(g){
    const a=TownStory.catalog.slice(0,4).map(a=>figure(g,a));
    g.paint(1,()=>g.box([0,-.107,0],[40,.2,40],'#a4d274'));
    return t=>a.forEach((v,i)=>v.tick(t,{pos:[(i-1.5)*2.25,0,0],yaw:0,mode:'idle',speed:0,distance:0}));
  }
  return {figure,atlas,lineup};
})();

export {People};
