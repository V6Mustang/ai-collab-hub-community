import {M} from './math.mjs';
import {Mesh} from './mesh.mjs';
import {TownStory} from './story.mjs';
import {Terrain} from './terrain.mjs';
import {Homes} from './models.mjs';
import {People} from './residents.mjs';
import {Square} from './square.mjs';
import {Craft} from './craft.mjs';
const Village=(()=>{

  const {PI,TAU,lerp,smooth,clamp,mix,pulse,angle,add,mul,point,trs,rng}=M;
  const {sin,cos,min,max,abs,hypot}=Math;
  const {tint,mixc}=Mesh, {center,lots,world}=TownStory;
  const O=[0,0,0],ivory='#fff4cf',ink='#344e64',honey='#efae5b',wood='#af693e',metal='#475469',gold='#ffca53';
  function workstation(g,a){
    const mat=g.joint(O,()=>{
      g.form(O,0,[1,1,.691],()=>{
        g.cyl(O,.84,.034,a.tone,24,.012);
        g.cyl([0,.018,0],.797,.027,mixc(a.roof,ivory,.31),24,.013);
        g.hoop([0,.033,0],.71,.022,ivory,24,0,5);
      });
    });
    return (tm,state)=>{
      mat.show=state.desk>.012;
      if(mat.show)mat.pose(add(state.pos,[0,.049,0]),0,(.09+.91*state.desk)*state.size);
    };
  }
  function post(g,a){
    const mail=g.joint(O,()=>g.paint(21,()=>{
      g.box([0,0,-.027],[.622,.422,.081],honey,.035);
      g.box(O,[.594,.394,.089],ivory,.038);
      for(const k of [-1,1]){
        g.rod([k*.252,.151,.052],[0,-.036,.057],.015,honey,6);
        g.rod([k*.244,-.158,.053],[k*.08,-.021,.054],.01,honey,5);
        for(let u=0;u<2;u++)g.ball([k*(.309+.047*u),u?.128:.018,0],[.181,.061,.034],ivory,1,1,[0,0,k*(.421+u*.271)]);
      }
      g.cyl([0,-.046,.066],.078,.042,a.tone,10,.007,[PI/2,0,0]);
      g.star([0,-.046,.105],.06,gold,4,0,.016);
    }));
    const dots=Array.from({length:6},(_,i)=>g.joint(O,()=>g.paint(13,()=>{
      if(i%3===1)g.star(O,.078,ivory,4,0,.051);
      else g.ball(O,.034+i*.003,'#ffd167',0);
    })));
    return (tm,t,state,leader,camAng,calm,letter=null)=>{
      const clock=TownStory.mail;
      const u=letter?letter.u:state?(t-state.invited+clock.flight)/clock.flight:0;
      const see=!calm&&u>0&&u<1&&(!!letter||state.invited>0&&!state.asleep&&!leader.asleep);
      mail.show=see;
      if(!see){for(const d of dots)d.show=false;return}
      const from=letter?[0,.654,center[2]]:leader.pos;
      const path=letter?.back?delivery(state.pos,from,camAng):delivery(from,state.pos,camAng);
      // Arrive at the visible hand before folding. The trail finishes first.
      const scale=smooth(u,0,.108)*(1-smooth(u,.885,1));
      mail.show=scale>.006;
      if(mail.show)mail.pose(path.at(u),[-PI/4+.095,camAng,-.181*path.side*cos(u*PI)+.069*sin(u*14)],scale*(1+.158*sin(u*PI)));
      for(let i=0;i<dots.length;i++){
        const q=u-(i+1)*.031,k=smooth(q,0,.102)*(1-smooth(u,.746-i*.01,.957-i*.009))*(1-i*.105);
        const b=dots[i];b.show=k>.037;
        if(b.show)b.pose(path.at(q),[-PI/4,camAng,6*q],k);
      }
    };
  }
  function delivery(a,b,yaw){
    const right=[cos(yaw),0,-sin(yaw)],eye=[sin(yaw)*Math.SQRT1_2,Math.SQRT1_2,cos(yaw)*Math.SQRT1_2];
    const delta=M.sub(b,a),side=clamp(M.dot(delta,right)/.953,-1,1);
    // The card has a sloped depth surface. Push the envelope along the
    // orthographic eye vector. The longest flight can cross a full roof
    // as well as a paper hand. Neither should clip the invitation.
    const palm=(p,s)=>add(add(add(p,mul(right,s*.266)),[0,.654,0]),mul(eye,7.221));
    const A=palm(a,side),B=palm(b,-side);
    // Downhill deliveries take a lower arc than those crossing the back row.
    // Staggered invitations can then fan out without sharing a screen point.
    const downhill=delta[0]*sin(yaw)+delta[2]*cos(yaw);
    const lift=(1.99+.125*hypot(...delta))*(1-.71*smooth(downhill,.62,4.36));
    return {side,at:q=>{
      const f=smooth(q,.006,.933),p=lerp(A,B,f);
      // Descend beside the face and take the last short distance horizontally.
      p[1]+=lift*sin(f*PI)*(1-smooth(f,.475,.857));
      const turn=.47*smooth(f,.508,.79)*(1-smooth(f,.821,.982));
      return add(p,mul(right,-side*turn));
    }};
  }


  function life(g,actions){
    const R=rng(98274);
    for(let i=0;i<4;i++){
      const bird=g.joint(O,()=>{
        g.ball(O,[.068,.058,.159],ivory,1,.56);
        g.rod([0,.024,.122],[0,.028,.231],.038,honey,6,.004);
        for(const k of [-1,1]){
          const wing=g.joint(O,0,()=>{
            g.plaque([k*.149,0,0],[[-k*.152,-.052],[-k*.147,.072],[k*.039,.058],[k*.216,-.162],[k*.037,-.057]],.037,ivory,[-PI/2,0,0]);
          });
          actions.push((t)=>wing.pose(wing.home,[0,0,k*(.265+.484*sin(t*5.35+i))]));
        }
      });
      actions.push((t,night)=>{
        const q=t*.119+i*.055+2.997;
        bird.show=night<.797;
        bird.pose([sin(q)*13.482,2.176+.169*sin(2*q+i)+.35*(i%2),cos(q)*9.822+.37*(i%2)],Math.atan2(cos(q)*13.48,-sin(q)*9.82),1-.76*night);
      });
    }
    for(let i=0;i<31;i++){
      const a=R()*TAU,d=3.56+R()*6.24,x=sin(a)*d,z=cos(a)*d*.662+1.051;
      const glint=g.joint(O,()=>g.paint(13,()=>g.ball(O,.053,'#ffdd70',1)));
      actions.push((t,night)=>{
        const k=(.63+.37*sin(t*2.431+i*3.457))*night;
        glint.show=k>.067;
        if(glint.show)glint.pose([x+.226*cos(t+i),.81+.39*sin(t*.713+i*3.7),z+.37*sin(t*.81+i)],0,k);
      });
    }
    for(let i=0;i<8;i++){
      const x=(i%2?-1:1)*(2.195+R()*5.296),z=R()*6.255-.799;
      const fly=g.joint(O,()=>{
        for(const d of [-1,1]){
          const a=g.joint(O,0,()=>{
            g.ball([.076*d,0,0],[.078,.021,.061],i%2?'#fffaa8':'#ffae70',0);
            g.ball([.059*d,.015,.078],[.048,.018,.045],ivory,0);
          });
          actions.push(t=>a.pose(O,[0,0,d*(.652+.57*sin(t*17+i))]));
        }
      });
      actions.push((t,n)=>{
        fly.show=n<.642;fly.pose([x+sin(t*.747+i),.658+.245*sin(t*2.08+i),z+.636*cos(t*.813+i)],t+i,1-n);
      });
    }
  }
  function festival(g,actions){
    const lights=[[-4,1.635,4],[-2,1.701,7],[2,1.701,7],[4,1.635,4]];
    const cable=g.joint(O,()=>{
      for(let i=0;i<lights.length-1;i++){
        const a=lights[i],b=lights[i+1];
        const sag=(u)=>add(lerp(a,b,u),[0,-.381*sin(u*PI),0]);
        g.tube(Array.from({length:13},(_,j)=>sag(j/12)),.018,'#a57147',5);
        const count=i===1?5:7;
        for(let j=1;j<count;j++){
          g.at(sag(j/count),0,()=>{
            g.cyl([0,-.04,0],.046,.118,metal,7,.006);
            g.paint(11,()=>g.ball([0,-.179,0],[.102,.147,.102],j%2?'#ffc764':'#ff9055',1,.698));
            g.cyl([0,-.325,0],.044,.062,gold,7,.011);
          });
        }
      }
    });
    actions.push((t,n,party)=>{cable.show=party>.027;if(cable.show)cable.pose([0,-1.53*(1-party),0],0,1)});
    const R=rng(8124);
    for(let i=0;i<22;i++){
      const x=(i%2?1:-1)*(2.12+R()*11.531),z=-11.57+R()*20.47;
      const f=R(),c=['#ffb140','#f69542','#ffdf89','#ff896c'][i%4];
      const lamp=g.joint(O,()=>{
        g.paint(11,()=>g.lathe(O,[[-.26,.119],[-.126,.194],[.202,.177],[.234,.13],[.242,0]],c,8,.352));
        g.cyl([0,-.261,0],.124,.046,'#a45028',8,.02);
        g.paint(4,()=>g.ball([0,-.292,0],.068,ivory));
      });
      actions.push((t,n,p,s,at)=>{
        const q=clamp((at-s.finish)/3,.0,1),d=smooth(q,.36*f,.36*f+.629),size=smooth(d,.1,.763)*(.589+f*.41);
        lamp.show=p>0&&size>.036;
        if(lamp.show)lamp.pose([x+sin(t*.717+i)*.47,d*(2.23+f*3.68)+.152*cos(t*1.13+i),z+.214*sin(t+f*23)],[0,t*.237,.17*sin(t+i)],size);
      });
    }
  }

  function welcoming(g,p){
    const particles=Array.from({length:26},(_,j)=>g.joint(O,()=>g.paint(j%2?13:8,()=>{
      if(j%2)g.star(O,.128,j%3?gold:ivory,4,0,.041);
      else g.ball(O,[.323,.226,.29],'#ffe4ac',1);
    })));
    return (u,camAngle)=>{
      for(let j=0;j<particles.length;j++){
        const a=TAU*j/particles.length,star=j%2===1;
        const f=clamp((u-(star?.974:.529)-.19*cos(3*a))/(star?.834:.722));
        const o=particles[j];o.show=f>.007&&f<.998;
        if(o.show){
          const d=1.441+f*1.144;
          o.pose(add(p.pos,[sin(a)*d,star?1.021+2.733*f+.713*sin(a*4):.085+.45*f,cos(a)*d]),[-PI/4,camAngle,j+f*PI],sin(f*PI));
        }
      }
    };
  }
  function create(g,story,newcomer=null){
    g.sunRadius=max(17.5,story.bounds.w*.602,story.bounds.h*.659);
    const arriving=newcomer?.lot;
    const terrain=Terrain.make(g,story.residents.length,arriving),craft=Craft.create(g);
    const dust=arriving?welcoming(g,arriving):null;
    function building(a){
      return g.staged(a.lot===arriving?1:0,()=>{
        return Homes.cottage(g,a);
      });
    }
    const sign=Square.sign(g),anim=[],people=story.residents.map(a=>({
      a,model:People.figure(g,a),building:building(a),desk:workstation(g,a),mail:post(g,a),props:a.enrolled?Square.props(g,a):null
    }));
    // A single additional envelope is shared across the town. It does not
    // disturb overlapping invitations and never carries message text.
    const courier=post(g,{tone:'#287765'});
    life(g,anim);festival(g,anim);
    const result=g.joint([0,1.327,center[2]],0,()=>{
      g.box(O,[.886,.624,.128],ivory,.054);
      for(const k of [-1,1])g.rod([k*.39,.262,.08],[0,-.052,.08],.022,honey);
      g.cyl([0,-.046,.116],.133,.074,'#b84f3d',12,.021,[PI/2,0,0]);
      g.star([0,-.046,.163],.115,gold,5,0,.022);
    });
    function tick(at,time,opts={}){
      const s=opts.run||story,calm=!!opts.calm,tm=calm?1.773:time;
      const camAngle=opts.angle||0,t=at;
      const done=smooth(t,s.finish-.119,s.finish+2.65);
      const party=s.complete?smooth(t,s.finish-.343,s.finish+2.018):0;
      const night=opts.night??(s.complete?done:0);
      const states=s.residents.map(a=>TownStory.person(s,a,t));
      if(arriving){
        const u=opts.moving&&at<0&&!calm?clamp(time,0,2):2;
        g.entry=[arriving.pos[0],u,arriving.pos[2]];
        dust(u,camAngle);
        const joining=states[arriving.i];
        if(u<1.71){
          joining.size=smooth(u,1.12,1.71);
          joining.building=u<1.361;
        }
      }
      const leader=states.find(v=>v.a.id===s.sender);
      const speaking=states.find(a=>a.notice&&a.mode==='meet')||
        (!s.replay&&t>=s.work&&t<s.review&&states.find(a=>a.a.id===s.snapshot.speaker&&!a.hidden));
      const recipient=states.find(e=>e.incoming);
      terrain.tick(tm);
      for(const act of anim)act(tm,night,party,s,t);
      for(let i=0;i<states.length;i++){
        const e=states[i],o=people[i];
        const focus=speaking===e?recipient:speaking;
        if(!s.snapshot.board.individual&&focus&&focus!==e){
          e.gaze=Math.atan2(focus.pos[0]-e.pos[0],focus.pos[2]-e.pos[2]);
        }
        o.props?.(s,e,t,tm,camAngle,calm);
        o.building(tm,e);o.model.tick(tm,e,opts.taps?.[e.a.id]||0,calm,camAngle);o.desk(tm,e);o.mail(tm,t,e,leader,camAngle,calm);
      }
      const letter=opts.letter,person=letter&&states.find(e=>e.a.id===letter.who);
      courier(tm,0,person,null,camAngle,!person||calm,letter);
      sign(s,t,tm,calm);
      const sealed=smooth(t,s.review+.22,s.finish);
      result.show=sealed>.005;
      if(result.show)result.pose([0,1.173+.257*sealed+.087*sin(tm*1.97),center[2]],[-.536,camAngle+.138*sin(tm),.092*sin(tm)],sealed);
      return {states,party,night,typed:craft(s,t,camAngle,calm)};
    }
    return {tick,people};
  }
  // Measured terrain plus marginal cost per front-facing plot. Builder
  // can still grow if new housing styles exceed this initial reservation.
  function buffer(houses){
    const reserve=Math.ceil((272000+houses*46000)/16384)*16384;
    return new Mesh.Builder(reserve);
  }
  return {create,delivery,buffer};

})();

export {Village};
