import {M} from './math.mjs';
import {Mesh} from './mesh.mjs';
import {Square} from './square.mjs';
import {TownStory} from './story.mjs';
const Craft=(()=>{
  const {PI,TAU,smooth,mix,clamp,lerp,add,mul}=M;
  const {cos,sin}=Math, {kinds}=TownStory;
  const O=[0,0,0],paper='#fff7da',gold='#ffc35c',ink='#48546a';
  const trayPoint=i=>[i===0||i===1?-.426:.426,.93,i%2===0?1.642:2.358];
  // Face normal +Z. The same raised symbols appear both on the incoming
  // miniature and on the top sheet in each receptacle.
  function card(g,i){
    const {color:c}=kinds[i],front=[0,0,1];
    const stroke=(x,y,a,b,r,k=c)=>g.rod([x,y,.077],[a,b,.077],r,k,8,r,true);
    const mark=(u,v,w,h,k,z=.075)=>g.box([u,v,z],[w,h,.024],k,.011);
    g.box([0,.001,-.011],[1.036,.845,.114],c,.054);
    g.box([0,0,.031],[.943,.767,.06],paper,.028);
    switch(i){
    case 0:
      mark(0,0,.822,.641,'#225863');
      for(const s of [-1,1]){
        for(const k of [-1,1])g.rod([s*.322,0,.11],[s*.166,k*.146,.11],.032,'#bafedf',8,.032,true);
      }
      g.rod([-.086,-.218,.11],[.086,.218,.11],.035,'#ffda57',8,.035,true);
      break;
    case 1:
      mark(-.187,.162,.317,.073,c);mark(-.187,.017,.082,.324,c);
      mark(.177,.142,.285,.042,'#ae664c');mark(.177,.003,.285,.042,'#ae664c');
      mark(0,-.236,.702,.051,'#ae664c');
      break;
    case 2:
      mark(0,.042,.797,.541,'#80c3e9');
      g.cyl([.211,.151,.109],.081,.024,'#ffdf75',14,.011,[PI/2,0,0]);
      g.tri([-.39,-.226,.117],[-.138,.21,.117],[.243,-.226,.117],'#44776e',front);
      g.tri([-.207,.09,.118],[-.138,.21,.118],[-.031,.09,.118],paper,front);
      g.tri([-.094,-.226,.123],[.156,.052,.123],[.394,-.226,.123],'#8fc948',front);
      mark(.222,-.305,.175,.037,c);
      break;
    case 3:
      mark(0,.341,.37,.113,'#eaac44');
      for(let j=0;j<3;j++){
        const y=.166-j*.165;
        mark(.109,y,.4,.038,ink);
        stroke(-.329,y,-.267,y-.054,.022);stroke(-.267,y-.054,-.179,y+.075,.023);
      }
    }
  }
  function arc(item,u,yaw){
    const eye=[sin(yaw)*Math.SQRT1_2,Math.SQRT1_2,cos(yaw)*Math.SQRT1_2],right=[cos(yaw),0,-sin(yaw)];
    const screenX=M.dot(M.sub(item.seat,TownStory.center),right),side=screenX<0?1:-1;
    const rear=M.dot(M.sub(TownStory.center,item.seat),eye)>.56;
    const from=add(item.seat,add([0,1.044,0],mul(right,side*.35)));
    const k=smooth(u,.012,.978),v=4*u*(1-u);
    const p=lerp(from,trayPoint(item.type),k);
    p[1]+=(rear?1.22:item.final?1.217:1.461)*v;
    const curve=side*v*(rear?.739:.824)*(1.24-.54*u);
    // The orthographic eye offset keeps a card in front of the paper hand.
    return add(add(p,mul(eye,1.43*(1-smooth(u,.59,.959)))),mul(right,curve));
  }
  // The same orthographic depth offset at both hands avoids z-fighting
  // against the thin characters, desks and scenery as the card shrinks.
  function directArc(item,u,yaw){
    const eye=[sin(yaw)*Math.SQRT1_2,Math.SQRT1_2,cos(yaw)*Math.SQRT1_2];
    const right=[cos(yaw),0,-sin(yaw)],delta=M.sub(item.toSeat,item.seat);
    const side=clamp(M.dot(delta,right)/.94,-1,1);
    const a=add(item.seat,mul(right,.46*side)),b=add(item.toSeat,mul(right,-.46*side));
    const k=smooth(u,0,.945),v=sin(PI*k),p=lerp(a,b,k);
    // Stay below the rear seat's nameplate on a cross-table throw.
    p[1]+=.767+v*(.932+.134*smooth(Math.abs(delta[2]),.3,3.6));
    const turn=Math.abs(side)<.6?.92*side+.823:-.113*side;
    return add(add(p,mul(eye,6.81)),mul(right,v*turn));
  }
  function reviewNote(g){
    g.box(O,[1.066,.872,.101],'#8352a7',.05);
    g.box([0,.014,.048],[.938,.748,.052],paper,.024);
    for(const z of [.159,-.013,-.185])g.box([-.125,z,.086],[z>0?.463:.335,.056,.022],'#b68ecc',.01);
    const pencil=(u,v,r,c,r2=r)=>g.rod([.035+u,-.274+u,.15],[.035+v,-.274+v,.15],r,c,9,r2,true);
    pencil(0,.091,.015,ink,.059);pencil(.087,.414,.071,gold);
    pencil(.41,.482,.075,'#ed786a');pencil(.393,.431,.076,'#ffedd1');
    g.box([-.06,.35,.083],[.284,.151,.043],'#e99c51',.016);
  }
  function parcel(g){
    g.box([0,-.005,-.06],[1.053,.736,.121],'#28736e',.054);
    g.box([-.256,.359,-.06],[.492,.165,.112],'#28736e',.049);
    g.box([.02,.061,.019],[.91,.612,.073],paper,.03);
    g.box([0,-.094,.089],[1.074,.619,.108],'#3d9d8d',.048);
    g.box([.028,-.066,.167],[.647,.338,.06],paper,.029);
    g.rod([-.159,-.064,.221],[-.054,-.161,.221],.033,'#19705d',8,.033,true);
    g.rod([-.054,-.161,.221],[.16,.021,.221],.033,'#19705d',8,.033,true);
  }
  function speakingProp(g){
    g.rod([0,-.302,0],[0,.009,0],.071,'#764736',10,.107);
    g.ball([0,.113,0],[.173,.202,.173],gold,1);
    for(const y of [.071,.146])g.rod([-.139,y,.13],[.139,y,.13],.021,'#a46834',8);
    g.box([0,-.048,.075],[.225,.084,.096],paper,.031);
  }
  function create(g){
    const bins=kinds.map(({color},i)=>{
      const p=trayPoint(i);
      g.at([p[0],.806,p[2]],0,()=>{
        g.box(O,[.779,.052,.625],color,.024);
        for(const s of [-1,1]){
          g.box([s*.374,.052,0],[.051,.128,.618],color,.022);
          g.box([0,.052,s*.3],[.735,.128,.047],color,.021);
        }
        g.box([0,.061,.331],[.239,.066,.014],paper,.006);
        g.box([0,.031,0],[.682,.03,.54],Mesh.tint(color,.687),.01);
      });
      const stack=g.joint(p,()=>{
        g.box([0,-.038,0],[.615,.071,.5],paper,.023);
        g.form([0,.014,0],[-PI/2,0,0],.572,()=>g.paint(21,()=>card(g,i)));
      });
      const spangles=Array.from({length:7},(_,k)=>g.joint(O,()=>g.paint(13,()=>g.star(O,k%2?.06:.102,k%3?gold:paper,4,0,.034))));
      return {p,stack,spangles};
    });
    // Only one receipt can be in flight. Retain one model per category.
    const flights=kinds.map((kind,i)=>g.joint(O,()=>g.paint(21,()=>card(g,i))));
    const folder=g.joint(O,()=>g.paint(21,()=>parcel(g)));
    const review=g.joint(O,()=>g.paint(21,()=>reviewNote(g)));
    const trail=Array.from({length:11},(_,i)=>g.joint(O,()=>g.paint(13,()=>{
      if(i%4===2)g.star(O,.095,gold,4,0,.047);
      else g.ball(O,.048,i%2?paper:gold,0);
    })));
    const mic=g.joint(O,()=>g.paint(21,()=>speakingProp(g)));
    const empty={counts:[0,0,0,0],last:[-99,-99,-99,-99]};
    return function tick(s,t,yaw,calm){
      const turn=TownStory.slot(s,t);
      const landed=t>=s.hold?s.timeline.at(-1):turn&&t>=turn.land?turn:TownStory.slot(s,t-s.spacing);
      const {counts,last}=landed||empty;
      const live=turn&&!turn.noFlight&&t>=turn.start&&t<turn.land?turn:null;
      let filePose=null;
      folder.show=review.show=mic.show=false;
      for(const p of flights)p.show=false;
      for(const p of trail)p.show=false;
      if(live){
        const item=live,i=item.type,u=clamp((t-item.start)/(item.land-item.start));
        const v=sin(PI*u),spin=(item.seat[0]<0?1:-1)*v*(.182+.09*cos(u*6.28));
        const obj=item.route==='review'&&item.toSeat?review:item.route==='file'&&item.toSeat?folder:flights[i];
        if(item.route==='personal'){
          const rate=calm?.65:smooth(u,0,.15)*(1-smooth(u,.787,1));
          obj.show=rate>.006;
          if(obj.show)obj.pose(filePose=Square.fileArc(item,calm?.51:u,yaw),[-PI/4,yaw,calm?0:spin],rate*item.size*(.64+.17*v));
        }else if(item.toSeat){
          const k=calm?.71:smooth(u,0,.149)*(1-smooth(u,.831,1))*(.644+.424*v);
          obj.show=k>.009;
          if(obj.show)obj.pose(filePose=directArc(item,calm?1:u,yaw),[-PI/4,yaw,calm?0:spin],k);
          if(!calm)for(let j=0;j<trail.length;j++){
            const at=u-(j+1)*.037,scale=smooth(at,0,.14)*(1-smooth(u,.715,.974))*(1-.063*j);
            const dot=trail[j];dot.show=scale>.042;
            if(dot.show)dot.pose(directArc(item,at,yaw),[-PI/4,yaw,at*4],scale);
          }
        }else{
          const k=smooth(u,.681,1);
          obj.show=!calm||u>.422;
          const reverse=['post','note','decision'].includes(item.archiveKind);
          if(obj.show)obj.pose(filePose=calm?trayPoint(i):arc(item,reverse?1-u:u,yaw),calm?[-PI/2,0,0]:[mix(-PI/4,-PI/2,k)+.114*v,mix(yaw,0,k),spin],calm?.571:mix(.571,.955,v)*(.24+.76*smooth(u,0,.184)));
        }
      }
      if((turn?.toSeat||turn?.route==='personal')&&!turn.noFlight&&!calm&&t>=turn.land&&t<turn.land+.524){
        const v=(t-turn.land)/.524,p=turn.route==='personal'?Square.fileArc(turn,1,yaw):directArc(turn,1,yaw);
        for(let j=0;j<7;j++){
          const q=trail[j],a=j*TAU/7,k=.184+.576*v;
          q.show=v>0;
          q.pose(add(p,[k*sin(a),.175+.608*v+k*cos(a),0]),[-PI/4,yaw,.7*v+j],1.4*sin(PI*v));
        }
      }
      if(s.snapshot.mode==='chat'&&turn?.route!=='file'&&t>=s.work&&t<s.review){
        const id=turn?.id||(!s.replay&&s.snapshot.speaker);
        const person=id&&s.order.find(p=>p.id===id);
        if(person&&(s.replay||!person.offline)){
          const seat=s.trips.get(id).route.seat;
          const side=seat[0]>0?-1:1;
          const p=add(seat,[side*.583,.928+(calm?0:.043*sin(t*5)),0]);
          const eye=[sin(yaw)*Math.SQRT1_2,Math.SQRT1_2,cos(yaw)*Math.SQRT1_2];
          mic.show=true;mic.pose(add(p,mul(eye,3.16)),[-PI/4,yaw,-side*.281],1);
        }
      }
      bins.forEach(({p,stack,spangles},i)=>{
        const since=t-last[i],r=clamp(since/.615);
        const bump=calm?0:Math.sin(r*PI)*(1-r);
        stack.show=counts[i]>0&&t<s.finish;
        if(stack.show){
          const k=smooth(t,s.review+.411,s.finish);
          stack.pose(lerp(add(p,[0,.141*bump,0]),[0,1.301,2],k),.035*sin(counts[i]*2.73)+k*PI,(1+.18*bump)*(1-.987*k));
        }
        for(let j=0;j<spangles.length;j++){
          const q=spangles[j];q.show=!calm&&r>0&&r<1;
          if(q.show){
            const a=j*TAU/7,d=.247+.517*r;
            q.pose(add(p,[d*sin(a),.184+.732*r+.144*sin(a*2),d*cos(a)]),[-PI/4,yaw,.6*r+j],sin(PI*r));
          }
        }
      });
      const files=live?.files?.length&&filePose?live:t>=s.hold?s.latestFiles:landed?.files?.length?landed:null;
      const anchor=files&&(files===live?filePose:t>=s.finish?[0,1.18,2]:trayPoint(files.type));
      return {live,counts,files,anchor};
    };
  }
  return {create,arc,directArc,card,trayPoint};
})();

export {Craft};
