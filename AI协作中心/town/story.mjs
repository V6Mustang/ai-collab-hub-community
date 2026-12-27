import {M} from './math.mjs';
import {Mesh} from './mesh.mjs';
import {TownGrid} from './grid.mjs';
const TownStory=(()=>{
  const {sin,cos,atan2,hypot,PI}=Math;
  const {smooth,mix,lerp,angle,clamp,add,sub,mul,ramp,pulse,point,trs}=M;

  const {center}=TownGrid;
  const mail={
    invite:(i,n=4)=>.241+(i-1)*Math.min(.308,2.36/Math.max(1,n-2)),
    flight:1.334
  };
  const kinds=[
    {id:'code',name:'代码',color:'#2f9f94',symbol:'code'},
    {id:'text',name:'文字',color:'#eb8747',symbol:'text'},
    {id:'image',name:'图片',color:'#a17bdb',symbol:'image'},
    {id:'list',name:'清单',color:'#408bd6',symbol:'list'}
  ];
  function world(lot,x=0,y=0,z=0){return point(trs(lot.pos,lot.yaw),[x,y,z])}
  // Up is north. Pick the closest rotation of an ordered seating ring so
  // people arriving on the same road can fan out instead of crossing the desk.
  const az=p=>Math.atan2(p[0],center[2]-p[2]);
  const wrap=r=>Math.atan2(sin(r),cos(r));
  function seats(members){
    const n=members.length,seats=new Map();
    const dir=a=>angle(az(TownGrid.at(a.lot.gate)),az(a.lot.home),.293);
    const list=members.slice().sort((a,b)=>dir(a)-dir(b));
    if(n<=6){
      // With fewer than four workers, balance the table even if the
      // selected homes all approach from the same side.
      const spots=n===1?[[-.96,0,-.16]]:
        n===2?[[-2.454,0,1.546],[2.454,0,1.546]]:
        n===3?[[-2.626,0,2.866],[0,0,-.539],[2.626,0,2.866]]:
        [[-2.024,0,-.08],[2.024,0,-.08],[-3.032,0,3.128],[3.032,0,3.128],[-1.19,0,4.947],[1.19,0,4.947]];
      for(const a of list.slice().sort((a,b)=>a.address-b.address)){
        const score=p=>Math.abs(wrap(az(p)-dir(a)))+(a.lot.row>0&&p[2]<4?.69:0);
        spots.sort((a,b)=>score(a)-score(b));
        seats.set(a.id,{seat:spots.shift(),size:n>4?.924:1});
      }
      return seats;
    }
    // Interleave the rings in angular order before matching entrances. A
    // slice of the roster must never be assigned an entire opposite ring.
    const rings=Math.max(1,Math.ceil(Math.sqrt(n/13)));
    const total=rings*(rings+1)/2,all=[];
    for(let layer=0;layer<rings;layer++){
      const count=layer===rings-1?n-all.length:Math.round(n*(rings-layer)/total);
      const k=rings===1?1:1-layer/(rings-1)*.417;
      const size=Math.min(.868,8.868/count*k,rings===1?1:1.1/rings);
      for(let i=0;i<count;i++){
        const a=(i+.5)/count*2*PI-PI;
        const edge=rings===1&&n>=11&&cos(a)<0&&Math.abs(sin(a))>.5;
        const seat=[(edge?3.476:3.481)*sin(a)*k,0,2-(edge?2.868:3.153)*cos(a)*k];
        all.push({seat,size,a:az(seat)});
      }
    }
    all.sort((a,b)=>a.a-b.a);
    const directions=list.map(dir);
    let best=Infinity,offset=0;
    for(let j=0;j<n;j++){
      let score=0;
      for(let i=0;i<n&&score<best;i++){
        const delta=Math.abs(all[(i+j)%n].a-directions[i]);
        score+=Math.min(delta,2*PI-delta)**2;
      }
      if(score<best){best=score;offset=j}
    }
    list.forEach((a,i)=>seats.set(a.id,all[(i+offset)%n]));
    return seats;
  }
  function prepare(p,seat,size=1){
    const lot={...p,seat,size},way=p.path.map(TownGrid.at);
    const last=way.at(-1),from=az(last),turn=wrap(az(seat)-from),count=Math.ceil(Math.abs(turn)/.36);
    for(let j=1;j<count;j++){
      const a=from+turn*j/count;
      way.push([sin(a)*2.857,0,2-cos(a)*2.857]);
    }
    way.push(seat);
    const pts=[way[0]],distances=[0];
    let length=0;
    function append(q){
      const delta=hypot(...sub(q,pts.at(-1)));
      if(delta<.00001)return;
      length+=delta;pts.push(q);distances.push(length);
    }
    for(let j=1;j<way.length-1;j++){
      const a=lerp(way[j],way[j-1],.421),b=lerp(way[j],way[j+1],.421);
      append(a);
      for(let k=1;k<=6;k++){
        const f=k/6;
        append(lerp(lerp(a,way[j],f),lerp(way[j],b,f),f));
      }
    }
    append(seat);lot.length=length;lot.points=pts;
    lot.at=f=>{
      const d=clamp(f)*length;
      let a=0,b=pts.length-1;
      while(b>a+1){const m=(a+b)>>1;if(distances[m]<d)a=m;else b=m}
      return lerp(pts[a],pts[b],(d-distances[a])/(distances[b]-distances[a]));
    };
    return lot;
  }
  const lots=Array.from({length:4},(_,i)=>TownGrid.locate(i));
  const catalog=[
    {id:'codex',name:'Codex',house:'白龙工坊',kind:'workshop',tone:'#117e73',roof:'#4abcae',hair:'#f7f0ff',eye:'#aa67cf',role:'规划与整合',prop:'laptop'},
    {id:'claude',name:'Claude',house:'橡木书屋',kind:'books',tone:'#ac502b',roof:'#ea7441',hair:'#b94d32',eye:'#af612b',role:'内容撰写',prop:'book'},
    {id:'gemini',name:'Gemini',house:'星猫天文台',kind:'stars',tone:'#7051ab',roof:'#9382dc',hair:'#9782e7',eye:'#ad70d1',role:'视觉设计',prop:'easel'},
    {id:'deepseek',name:'DeepSeek',house:'鲸湾小屋',kind:'whale',tone:'#2269aa',roof:'#539de3',hair:'#497acb',eye:'#3069b6',role:'信息核对',prop:'ledger',preview:true},
  ].map((a,i)=>({...a,lot:lots[i],index:i,address:i,work:i}));
  // Shared entrances are narrow. Among arrivals using the same entrance,
  // the earliest walkers fill the seats farthest from that entrance first.
  function entrances(order,positions){
    const gates=new Map();
    const byETA=(a,i)=>a.lot.path.length*.416+(i===0?1.67:mail.invite(i,order.length)+mail.flight+.63);
    order.forEach((a,i)=>{
      const key=a.lot.gate.join();
      if(!gates.has(key))gates.set(key,[]);
      gates.get(key).push({a,eta:byETA(a,i)});
    });
    for(const group of gates.values()){
      if(group.length<2)continue;
      const at=TownGrid.at(group[0].a.lot.gate);
      const d=p=>hypot(...sub(p.seat,at));
      const spots=group.map(({a})=>positions.get(a.id)).sort((a,b)=>d(b)-d(a));
      group.sort((a,b)=>a.eta-b.eta).forEach(({a},i)=>positions.set(a.id,spots[i]));
    }
  }
  function sequence(trips,n,reverse){
    // Reserve walking space once when the project is assembled. Rendering
    // directly samples these times, including while paused or seeking back.
    const list=[...trips.values()].sort((a,b)=>reverse?b.arrive-a.arrive:a.arrive-b.arrive);
    const gap=n<=6?1.058:n<=12?.945:Math.max(.428,10.24/n);
    const tracks=[];
    for(const actor of list){
      const start=reverse?0:actor.depart;
      const steps=Math.max(1,Math.round(actor.travel*14));
      const samples=Array.from({length:steps+1},(_,i)=>actor.route.at(reverse?1-stride(i/steps):stride(i/steps)));
      const competitors=tracks.filter(c=>c.actor.route.gate.join()===actor.route.gate.join()||
        Math.abs(wrap(az(c.actor.route.seat)-az(actor.route.seat)))<1.562);
      const delay=reverse?.043*tracks.length:0;
      let chosen=delay,score=-1;
      for(let tryAt=0;tryAt<(n<=24?49:11);tryAt++){
        const shift=delay+tryAt/14;
        let distance=gap*gap;
        for(const c of competitors){
          const offset=Math.round((start+shift-c.start)*14);
          const lo=reverse?Math.min(-offset,0):Math.max(-offset,0);
          const hi=reverse?Math.min(steps,c.samples.length-offset-1):Math.max(steps,c.samples.length-offset);
          for(let j=lo;j<=hi;j++){
            const idx=j+offset;
            const p=samples[j<=0?0:j>=steps?steps:j],q=c.samples[idx<=0?0:idx>=c.samples.length?c.samples.length-1:idx];
            const dx=p[0]-q[0],dz=(p[2]-q[2])*.837;
            distance=Math.min(distance,dx*dx+dz*dz);
            if(distance<score)break;
          }
          if(distance<score)break;
        }
        if(distance>score){chosen=shift;score=distance}
        if(score>=gap*gap)break;
      }
      if(reverse)actor.leave=chosen;
      else {actor.depart+=chosen;actor.arrive+=chosen}
      tracks.push({actor,start:start+chosen,samples});
    }
  }
  // Siblings keep their original paper character and workshop silhouette.
  // Their colour follows the stable seat, even if invitation order changes.
  const accents=[['#943e5d','#df8297'],['#434e9a','#8989d1'],['#775011','#dfac4a'],['#44652c','#92bb66'],['#245f84','#66abc9']];
  function residents(snapshot){
    const street=snapshot.street||catalog.map(a=>({id:a.id}));
    const homes=street.map(({id},index)=>{
      const art=id.split('-')[0],template=catalog.find(a=>a.id===art);
      const peer=snapshot.members.find(p=>p.id===id);
      const palette=accents[(Number(id.split('-')[1])||2)-2]||accents[index%accents.length];
      const base=index<4?template:{...template,id,name:template.name+' · '+id.split('-')[1],index,address:index,
        lot:TownGrid.locate(index),tone:palette[0],roof:palette[1]};
      return {...base,art,offline:snapshot.network[art]===false,...peer,enrolled:!!peer};
    });
    return homes;
  }

  // One slot per received response. A pass is a turn without a card. Incomplete tasks have a finite hold
  // point, but no ending. Only a confirmed success creates a homeward trip.
  function make(snapshot,replay=false,previous=null,elapsed=0){
    const people=residents(snapshot);
    const lead=snapshot.leader||snapshot.members[0].id;
    const order=[lead,...snapshot.members.map(p=>p.id).filter(id=>id!==lead)].map(id=>people.find(a=>a.id===id));
    // The project chair sends invitations even when it has no work seat.
    // The member responsible for the final summary may be someone else.
    const sender=snapshot.chair||lead;
    const n=order.length,trips=new Map();
    // A reply changes the handoff and return times, but a new walk through
    // the square is needed only when homes, seating or invitation order change.
    const sameRoute=previous&&previous.snapshot.key===snapshot.key&&previous.sender===sender&&
      previous.order.length===n&&order.every((a,i)=>a.id===previous.order[i].id&&a.lot===previous.order[i].lot);
    if(sameRoute){
      for(const [key,{i,invited,depart,travel,arrive,route,leave}] of previous.trips)
        trips.set(key,{i,invited,depart,travel,arrive,route,leave});
    }else{
      const positions=seats(order);
      const guests=n+Number(!order.some(a=>a.id===sender));
      let envelope=0;
      entrances(order,positions);
      order.forEach((a,i)=>{
        const {seat,size}=positions.get(a.id),route=prepare(a.lot,seat,size);
        const invited=a.id!==sender?mail.invite(++envelope,guests)+mail.flight:0;
        const depart=invited?invited+.63:(n===1?.42:1.67);
        const travel=Math.min(15,1.07+route.length*.41);
        trips.set(a.id,{i,invited,depart,travel,arrive:depart+travel,route});
      });
      sequence(trips,n,false);sequence(trips,n,true);
    }
    const meet=Math.max(...[...trips.values()].map(t=>t.arrive+.54)),work=meet+.93,send=work+.94;
    const spacing=2.31;
    const counts=[0,0,0,0],last=[-99,-99,-99,-99];
    // Keep response counts and evidence separate. A receiving step can be
    // confirmed well after the sender has spoken. Append its folder cue at
    // receipt time, including when one sender has several recipients.
    const throws=[],timeline=[],cues=[];
    let latestFiles=null;
    function schedule(item,ordinal){
      const trip=trips.get(item.who);
      const start=send+timeline.length*spacing+.26;
      const target=trips.get(item.target);
      const land=start+1.17;
      if(!item.confirmation)trip.lastLand=land;
      const direct=target&&(replay||!order[trip.i].offline&&!order[target.i].offline);
      const noFlight=item.stage==='pass'||item.sentOriginal&&!item.text&&item.stage!=='plan'||!replay&&(order[trip.i].offline||target&&!direct);
      const personal=!!snapshot.board?.individual&&!target&&!item.confirmation;
      if(!personal&&!target&&!noFlight){counts[item.type]++;last[item.type]=land}
      const move={id:item.who,key:item.key,seat:trip.route.seat,size:trip.route.size*(order.length>4?.785:1),type:item.type,stage:item.stage,start,land,slot:start,final:true,
        target:item.target,toSeat:direct?target.route.seat:null,route:personal?'personal':item.route,noFlight:!!noFlight,ordinal,
        material:item.material,takeover:item.takeover,updates:item.updates,patched:!!(item.patches||item.retries),
        source:item.confirmation,quantity:item.quantity,counts:counts.slice(),last:last.slice(),
        files:item.files||[],archiveKind:item.archiveKind};
      if(move.files.length)latestFiles=move;
      timeline.push(move);
      return move;
    }
    for(const [ordinal,item] of snapshot.receipts.entries()){
      // The first cue is the original reply. Each subsequent cue is only a
      // confirmation and cannot increase totals or the number of tray cards.
      const reply=item.route==='file'||item.route==='multiple'?{...item,route:undefined,target:undefined}:item;
      cues.push({item:reply,ordinal});
      for(const f of item.inbound||[]){
        if(f.who===item.who||!trips.has(f.who))continue;
        cues.push({item:{who:f.who,target:item.who,stage:'receive',route:'file',type:1,confirmation:f.source,
          key:'file/'+f.source+'/'+item.key,quantity:f.quantity,files:f.files},ordinal});
      }
    }
    // When a confirmation arrives late, never replay an unrelated reply
    // whose animation already started. Archived replays use canonical order.
    const pending=new Map(cues.map(c=>[c.item.key,c]));
    function emit(c){
      const move=schedule(c.item,c.ordinal);
      if(!c.item.confirmation)throws.push(move);
      pending.delete(c.item.key);
    }
    if(!replay&&previous&&!previous.replay&&previous.snapshot.key===snapshot.key){
      for(const prior of previous.timeline){
        if(prior.start-.26>elapsed)break;
        const cue=pending.get(prior.key);
        if(cue)emit(cue);
      }
    }
    for(const cue of pending.values())emit(cue);
    const hold=send+timeline.length*spacing;
    const complete=snapshot.complete;
    const review=complete?hold:1e6,finish=review+1.84,back=finish+1.85;
    let end=0;
    for(const trip of trips.values()){
      trip.back=back+trip.leave;
      trip.enter=trip.back+trip.travel+.669;
      end=Math.max(end,trip.enter+.85);
    }
    const bounds=TownGrid.bounds(people.map(a=>a.lot));
    const cap=complete?end:snapshot.started?hold:0;
    if(snapshot.archive&&!complete)end=cap;
    return {latestFiles,residents:people,order,leader:order[0],lead,sender,trips,meet,work,send,throws,timeline,hold,review,finish,
      back,end,cap,bounds,complete,snapshot,replay,spacing};
  }
  // Fixed spacing lets seeking, labels and pooled props share a single time
  // lookup, independent of the length of the conversation.
  function slot(s,t){
    return s.timeline[Math.floor((t-s.send)/s.spacing+1e-8)];
  }
  function stride(t){
    const f=.115;
    if(t<f)return t*t/(2*f*(1-f));
    if(t>1-f)return 1-stride(1-t);
    return (t-.5*f)/(1-f);
  }
  function person(s,a,t){
    const trip=s.trips.get(a.id),enrolled=!!trip;
    const {route:l=a.lot,i=-1,depart,arrive,back,enter,invited}=trip||{};
    const lead=i===0,porch=l.step;
    const asleep=a.offline&&!s.replay;
    let mode='idle',pos=porch,yaw=l.pos[0]<0?.255:-.255,speed=0,distance=0,door=0,desk=0,notice=null,incoming=null,size=1;
    let hidden=!enrolled||asleep;
    if(enrolled&&!asleep&&t>=0){
      const toward=l.at(.085),front=atan2(toward[0]-l.home[0],toward[2]-l.home[2]);
      const table=atan2(center[0]-l.seat[0],center[2]-l.seat[2]);
      door=Math.max(pulse(t,depart-.86,depart+.39,.31),pulse(t,enter-1.06,enter+.447,.32));
      size=mix(1,l.size,smooth(t,depart,arrive)*(1-smooth(t,back,enter)));
      if(t<depart){
        mode='invited';
        const step=smooth(t,invited?invited+.055:depart-.713,depart);
        yaw=angle(yaw,front,smooth(t,depart-.57,depart));
        pos=lerp(porch,l.home,step);speed=.73*sin(PI*step);distance=hypot(...sub(porch,l.home))*(step-1);
      }else if(t<arrive||t>=back&&t<enter-.669){
        const rev=t>=back,q=rev?ramp(t,back,enter-.669):ramp(t,depart,arrive);
        const u=rev?1-stride(q):stride(q),v=l.at(u-.025),w=l.at(u+.025);
        const dir=atan2(w[0]-v[0],w[2]-v[2])+(rev?PI:0);
        pos=l.at(u);
        yaw=rev?angle(angle(table,dir,smooth(q,0,.108)),PI,smooth(q,.88,1)):angle(dir,table,smooth(q,.87,1));
        speed=smooth(q,0,.13)*(1-smooth(q,.87,1));distance=(rev?1-u:u)*l.length;
        mode=rev?'return':'walk';
      }else if(t>=arrive&&t<back){
        mode='meet';pos=l.seat;yaw=table;
        const current=slot(s,t);
        const flash=current&&!current.noFlight&&t>=current.start-.24&&t<current.land+.52?current:null;
        const last=trip.lastLand<=t;
        if(t>=s.finish)mode='done';
        else if(t>=s.review&&lead)mode='review';
        else if(flash?.id===a.id){mode='meet';notice=flash}
        else if(flash?.target===a.id){mode='meet';incoming=flash}
        else if(t>=s.work){
          const wait=!s.replay&&(a.standby||['queued','waiting','paused','stopped','error','interrupted'].includes(a.status)||
            ['listen','quota','confirm','receiving','depends','handoff'].includes(a.cue));
          mode=wait?'idle':last&&(s.replay||a.status==='done')?'sent':'work';
        }
        if(mode==='work'||mode==='review'||mode==='sent'||notice||incoming){
          desk=smooth(t,s.work-.22,s.work+.47)*(1-smooth(t,s.finish-.33,s.finish+.32));
        }
      }else{
        const k=smooth(t,enter-.669,enter);
        pos=lerp(l.home,l.door,k);speed=1-k;distance=l.length+1.42*k;
        hidden=t>=enter;size=1-smooth(k,.37,1);yaw=PI;
        mode=hidden?'home':'return';
      }
    }
    const near=hypot(pos[0]-center[0],pos[2]-center[2]);
    const surface=.031+.066*smooth(near,3.813,3.402);
    if(pos[1]<surface)pos=[pos[0],surface,pos[2]];
    return {a,mode,pos,yaw,speed,distance,door,desk,lead,notice,incoming,invited:invited||0,depart,arrive,back,enter,rank:i,enrolled,hidden,size,asleep};
  }
  return {lots,catalog,world,center,make,person,slot,mail,prepare,seats,kinds};
})();
export {TownStory};
