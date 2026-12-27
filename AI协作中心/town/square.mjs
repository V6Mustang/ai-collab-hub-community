import {M} from './math.mjs';
import {Mesh} from './mesh.mjs';
import {TownStory} from './story.mjs';
const Square=(()=>{
 const {cos,sin,PI}=Math,{add,mul,dot,sub,smooth,lerp}=M;
 const O=[0,0,0],cream='#fff1c7',brown='#894729',gold='#fcb842',green='#216654',white='#fff9e5',purple='#915da6';
 const right=yaw=>[cos(yaw),0,-sin(yaw)];
 const eye=yaw=>[.7071*sin(yaw),.7071,.7071*cos(yaw)];
 const across=(seat,yaw)=>dot(sub(seat,TownStory.center),right(yaw))>0?1:-1;
 const kiosk=[0,.58,3.21];
 // One shared noticeboard at the nearest edge of the square. Every state
 // reuses these pieces, including updates received while a visitor is inside.
 function sign(g){
   const frame=g.joint(O,()=>g.paint(21,()=>{
     for(const side of [-1,1]){
       g.box([side*.513,-.338,-.059],[.113,.61,.102],brown,.023);
       g.box([side*.513,-.516,-.05],[.221,.081,.145],'#bc8051',.026);
     }
     g.box(O,[1.37,.726,.142],brown,.066);
     g.box([0,.008,.057],[1.272,.63,.075],'#e4a05d',.036);
     g.box([0,.325,.019],[1.529,.115,.228],'#ad5b34',.041);
     for(const k of [-1,1]){
       g.box([k*.258,0,.112],[.416,.444,.036],k===1?'#ffe3a4':white,.016,[0,0,.087*k]);
       for(let i=0;i<3;i++)g.box([k*.258,.06-i*.088,.143],[i===2?.168:.27,.029,.022],k===1?brown:green,.009);
       g.ball([k*.258,.183,.162],.047,k===1?green:'#cc6347',1);
     }
     g.ball([-.691,-.129,0],[.138,.075,.061],'#608b54',1,1,[0,0,-.48]);
     g.ball([-.633,-.084,.085],[.069,.153,.061],'#8cad54',1,1,[0,0,.183]);
   }));
   const seal=g.joint(O,()=>g.paint(21,()=>{
     g.cyl(O,.156,.052,green,16,.012,[PI/2,0,0]);
     g.rod([-.081,.003,.045],[-.015,-.058,.045],.024,white);
     g.rod([-.015,-.058,.045],[.093,.068,.045],.024,white);
   }));
   const flag=g.joint(O,()=>g.paint(21,()=>{
     g.cyl(O,.19,.058,'#b54925',16,.012,[PI/2,0,0]);
     g.cyl([0,0,.018],.157,.056,'#ffce67',16,.012,[PI/2,0,0]);
     g.box([0,.04,.064],[.043,.123,.031],brown,.012);
     g.ball([0,-.075,.064],.027,brown,1);
   }));
   return (s,t,tm,calm)=>{
     const d=s.snapshot,attention=d.board.issues.length||d.facts.openQuestions;
     frame.pose(kiosk,[-.43,0,0],.96);
     flag.show=!!attention;
     seal.show=!attention&&s.complete&&t>=s.finish;
     if(flag.show)flag.pose(add(kiosk,[.572,.24+(calm?0:.043*sin(tm*3)),.153]),[-.69,0,-.108]);
     if(seal.show)seal.pose(add(kiosk,[.565,.246,.153]),[-.69,0,0]);
   };
 }
 // Portfolios sit just outside the worker's own hand. The projection used
 // for the destination is identical to the one used for the moving card.
 function deskPoint(seat,yaw,size=1){
   return add(add(add(seat,mul(right(yaw),1.016*across(seat,yaw)*size)),[0,.37*size,0]),mul(eye(yaw),3.46));
 }
 function fileArc(item,u,yaw){
   const seat=item.seat,sgn=across(seat,yaw),scale=item.size||1;
   const origin=add(add(add(seat,mul(right(yaw),sgn*.314*scale)),[0,.86*scale,0]),mul(eye(yaw),4.22));
   const end=deskPoint(seat,yaw,scale),q=smooth(u,0,.962);
   const arc=add(lerp(origin,end,q),mul(right(yaw),sgn*.28*sin(PI*q)*scale));
   arc[1]+=(.98*sin(PI*q)+.072*q)*scale;
   return arc;
 }
 function props(g,a){
   const color=a.tone,edge=Mesh.mixc(a.roof,cream,.33);
   const folder=g.joint(O,()=>g.paint(21,()=>{
     g.box([0,0,-.035],[.72,.55,.1],color,.042);
     g.box([-.158,.286,-.034],[.32,.122,.097],color,.033);
     g.box([0,.02,.022],[.616,.445,.056],white,.023);
     g.box([0,-.076,.081],[.746,.402,.091],edge,.043);
     g.box([0,-.092,.142],[.436,.194,.034],color,.015);
     g.box([-.017,-.088,.17],[.247,.044,.032],cream,.012);
   }));
   const seal=g.joint(O,()=>g.paint(21,()=>{
     g.cyl(O,.145,.07,'#ca5833',12,.015,[PI/2,0,0]);
     g.star([0,0,.046],.115,gold,5,0,.029);
   }));
   const book=g.joint(O,()=>g.paint(21,()=>{
     for(const side of [-1,1]){
       g.box([.22*side,0,0],[.455,.62,.085],green,.034,[0,side*.103,0]);
       g.box([.195*side,.033,.056],[.38,.55,.057],white,.023,[0,side*.107,0]);
       for(let i=0;i<4;i++)g.box([.191*side,.171-.092*i,.105],[i===3?.183:.265,.027,.022],i?'#698978':brown,.008);
     }
     g.box([.306,-.22,.111],[.07,.273,.021],'#cb6241',.008);
   }));
   const photo=g.joint(O,()=>g.paint(21,()=>{
     g.box(O,[.878,.707,.081],purple,.039);
     g.box([0,0,.057],[.815,.648,.049],white,.023);
     g.box([0,.038,.092],[.714,.474,.032],'#78bce6',.015);
     g.cyl([.166,.129,.122],.075,.032,gold,12,.01,[PI/2,0,0]);
     g.tri([-.345,-.181,.123],[-.135,.158,.123],[.164,-.181,.123],'#41746b',[0,0,1]);
     g.tri([-.1,-.19,.144],[.104,.02,.144],[.34,-.19,.144],'#98c16a',[0,0,1]);
   }));
   const lens=g.joint(O,()=>g.paint(21,()=>{
     g.cyl(O,.128,.06,'#375663',14,.018,[PI/2,0,0]);
     g.cyl([0,0,.038],.092,.052,'#c4eefa',14,.014,[PI/2,0,0]);
     g.rod([.082,-.086,.02],[.222,-.234,.02],.039,brown,8);
     g.ball([-.031,.039,.066],.031,white,0);
   }));
   const key=g.joint(O,()=>g.paint(21,()=>{
     g.cyl([-.193,.035,.01],.191,.076,brown,12,.017,[PI/2,0,0]);
     g.cyl([-.193,.035,.043],.171,.061,gold,12,.012,[PI/2,0,0]);
     g.cyl([-.196,.035,.08],.069,.028,purple,10,.008,[PI/2,0,0]);
     g.box([.154,.041,0],[.477,.107,.094],'#ec9f30',.03);
     for(const x of [.21,.339])g.box([x,-.058,0],[.088,.193,.095],gold,.027);
   }));
   const alert=g.joint(O,()=>g.paint(21,()=>{
     g.box(O,[.08,.705,.073],brown,.027);
     g.box([.184,.176,.042],[.48,.396,.061],'#ba522e',.03);
     g.box([.185,.224,.087],[.058,.151,.026],white,.012);
     g.ball([.185,.084,.101],.037,white,1);
     g.ball([0,.409,0],.067,gold,1);
   }));
   return (s,state,t,tm,yaw,calm)=>{
     for(const part of [folder,seal,book,photo,lens,key,alert])part.show=false;
     if(state.hidden||!state.enrolled||t<s.work-.11||t>=s.finish)return;
     const p=state.a,trip=s.trips.get(p.id),slot=TownStory.slot(s,t);
     const own=slot?.id===p.id?slot:null;
     const hasIssue=!s.replay&&p.check;
     const changed=s.replay?own?.takeover||own?.updates||own?.patched:
       p.updated||p.replaced||p.retries||p.patches;
     const evidence=s.replay?own?.material:p.reading;
     const size=state.size*(s.order.length>4?.785:1);
     const side=across(state.pos,yaw);
     const k=calm?0:sin(tm*2.14+state.rank);
     const visible=calm?1:smooth(t,s.work-.11,s.work+.28)*(1-smooth(t,s.finish-.41,s.finish));
     if(visible<.005)return;
     const pose=deskPoint(trip.route.seat,yaw,size);
     const angle=[-PI/4,yaw,-.093*side];
     if(s.snapshot.board.individual){
       const land=trip.lastLand;
       folder.show=true;
       folder.pose(pose,angle,size*visible);
       if(land!=null&&t>=land){
         const scale=calm?1:smooth(t,land,land+.242);
         seal.show=scale>.03;
         if(seal.show)seal.pose(add(add(pose,mul(eye(yaw),.25)),[0,-.074,0]),angle,size*visible*scale);
       }
     }
     if(state.notice||state.incoming)return;
     const hand=add(add(pose,[0,(.743+.049*k)*size,0]),mul(eye(yaw),.32));
     if(hasIssue){alert.show=true;alert.pose(hand,angle,visible*size);return}
     if(evidence&&(evidence.images||evidence.pages?.length||evidence.full||evidence.verified)){
       const panel=evidence.images?photo:book;
       panel.show=lens.show=true;panel.pose(hand,angle,visible*size);
       lens.pose(add(add(hand,mul(eye(yaw),.31)),mul(right(yaw),(.07+.178*k)*size)),angle,visible*size);
     }else if(changed){
       key.show=true;key.pose(hand,[-PI/4,yaw,-.48+.119*k],visible*size);
     }
   };
 }
 return {kiosk,sign,props,fileArc,deskPoint};
})();
export {Square};
