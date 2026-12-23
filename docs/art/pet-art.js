(() => {
'use strict';
// The offsets are in the original transparent atlas. All parts use a single uniform
// scale. Hands rotate around the cuff, separate from the book or keyboard.
const wardrobe={
 codex:{
  suit:[67,12,477,384],sleeveL:[128,391,420,689],sleeveR:[128,391,420,689],trim:[44,718,458,1003],
  rest:[35,520,352,744],desk:[9,829,344,1049],
  palmL:[14,1210,181,1393],palmR:[184,1210,350,1393]
 },
 claude:{
  suit:[565,5,974,385],sleeveL:[610,396,911,683],sleeveR:[610,396,911,683],trim:[520,689,1010,1017],
  rest:[392,480,693,763],desk:[352,799,717,1057],tool:[411,1103,687,1425]
 },
 gemini:{
  suit:[1055,14,1463,384],sleeveL:[1095,394,1407,683],sleeveR:[1095,394,1407,683],trim:[1069,693,1497,1017],rest:[742,504,1054,760],desk:[722,798,1080,1057],tool:[726,1100,1069,1427]
 }
};
const sheet=k=>['suit','sleeveL','sleeveR','trim'].includes(k)?'sleeves':'costume';
const labels={sleeveL:'左袖',sleeveR:'右袖',trim:'后发或尾巴',suit:'礼服与鞋',rest:'随身物品',desk:'工作台',palmL:'左手',palmR:'右手',tool:'手持工具'};
const P=(d,c,a='')=>`<path d="${d}" fill="${c}" ${a}/>`;
const E=(x,y,w,h,c,a='')=>`<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="${c}" ${a}/>`;
const G=(cl,s,a='')=>`<g class="${cl}" ${a}>${s}</g>`;
const stroke=(c,w=1)=>`stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
const L=(d,c,w)=>P(d,'none',stroke(c,w));
const star=(x,y,r,c='#fff')=>P('M0-1Q.15-.12 1 0Q.12.13 0 1Q-.12.12-1 0Q-.12-.12 0-1Z',c,`transform="translate(${x} ${y}) scale(${r})"`);
function tailor(id,uid,src='',only=''){
 const rects=wardrobe[id];
 const defs='<defs>'+['costume','sleeves'].filter(n=>!only||sheet(only)===n).map(n=>{
   const [w,h]=n==='costume'?[1086,1448]:[1536,1024];
   return `<image id="${uid}${n}" href="${src||'/'+n+'.png'}" width="${w}" height="${h}"/>`
 }).join('')+Object.entries(rects).map(([key,[x,y,r,b,d]])=>`<clipPath id="${uid}cut-${key}" clipPathUnits="userSpaceOnUse">${P(d||`M${x} ${y}H${r}V${b}H${x}Z`,'white')}</clipPath>`).join('')+'</defs>';
 function piece(key,cx,cy,width){
  const [x,y,r,b]=rects[key],scale=width/(r-x);
  return G('fabric-'+key,`<g transform="translate(${cx} ${cy}) scale(${key==='sleeveR'?-scale:scale} ${scale}) translate(${-(r+x)/2} ${-(b+y)/2})"><g clip-path="url(#${uid}cut-${key})"><use href="#${uid}${sheet(key)}"/></g></g>`,`data-cloth="${key}"`);
 }
 return {defs,piece};
}
function accessory(id,key,src,uid='strip'){
 const {defs,piece}=tailor(id,uid+'-'+id+'-',src,key);
 return `<svg xmlns="http://www.w3.org/2000/svg" width="1254" height="1440" viewBox="0 0 1254 1440">${defs}${piece(key,627,720,1050)}</svg>`;
}
function title(id,key){
 const display={trim:id==='claude'?'后发':'尾巴',rest:{codex:'热可可',claude:'精装书',gemini:'毛线球'}[id],desk:{codex:'笔记本电脑',claude:'摊开的书',gemini:'星图'}[id],tool:id==='claude'?'羽毛笔':'放大镜'};
 return display[key]||labels[key];
}
function draw(id,scope='desk'){
 const dragon=id==='codex',cat=id==='gemini',lady=id==='claude';
 const ink=dragon?'#47305c':cat?'#302056':'#602d3d';
 const uid=scope+'-'+id+'-', {defs,piece}=tailor(id,uid);
 const light=dragon?'#d5b1ff':cat?'#fda7f6':'#ffd166';
 const tail=G(lady?'rear-hair':'tail',lady?piece('trim',78,109.3,118):piece('trim',118,dragon?139:135,dragon?60:59));
 const suit=G('lower',piece('suit',78,143.7,lady?74.7:75.6));
 const arms=G('sleeves',G('sleeve-left',piece('sleeveL',57.4,134.3,25.6))+G('sleeve-right',piece('sleeveR',98.6,134.3,25.6)));
 const head=window.PetParts.head(id,uid);
 const steam=G('steam',L('M74 131C68 125 80 124 74 119M82 129C89 125 77 124 84 118','#ac8acb',.95));
 const emblem=G('glimmer',star(79,143,4)+star(75,140,1.4));
 const rest=G('rest-item',G(dragon?'tea':cat?'yarn':'restbook',piece('rest',78,142,dragon?37:cat?38:36)+(dragon?steam:'')+emblem));
 const keyboard=()=>G('tap-paw',piece('palmL',64,131.2,15.5))+G('mirror',G('tap-paw',piece('palmR',92,131.2,15.5)))+
   G('laptop',piece('desk',78,150.7,46.5)+G('glimmer',star(78.5,148.5,4.3))+G('process',L('M69 158.2H87','#6c5298',1.5)+L('M69 158.2H87','#f7efff',1.25)));
 const read=()=>G('book',piece('desk',78,145.5,50))+(lady?
   G('writing',L('M82 143Q84 141 85 143T88 142T91 144T94 142M82 146Q84 144 86 146L90 145','#92594c',.62))+
   G('quill',piece('tool',100.2,130.2,29)):
   G('discovery',star(67,141,5)+star(90,145,3.2))+
   G('lens',piece('tool',92,133,40)+G('glimmer',star(80,122,3.3))));
 const work=G('work-item',dragon?keyboard():read());
 const signal=dragon?L('M21 125L16 130L21 135M32 125L37 130L32 135M29 123L25 137','#634b9b',2.1):
   lady?L('M125 128L130 133L140 122','#b47127',2.2):star(26,128,7,'#ae81e8')+star(26,128,4,'#fff7bd');
 const effects=G('work-effects',G('codes',E(lady?132:26,lady?127.5:129,14.1,10.5,'#fffcfff2',stroke(ink,1.05))+signal)+G('idea',star(135,59,6,'#ffbd57')+star(135,59,3)+star(144,52,3,light)));
 const badge=(type,art)=>G('symbol symbol-'+type,art);
 const extras=badge('waiting',E(132,50,11,11,'#fffdfa',stroke(ink,1.25))+L('M132 42V50L138 54',ink,2))+
 badge('paused',E(132,50,11,11,'#fff1be',stroke(ink,1.25))+L('M129 46V54M135 46V54',ink,2.8))+
 badge('error',E(132,50,11,11,'#ffdedb',stroke(ink,1.25))+L('M132 43V51','#b73939',2.7)+E(132,56,1.7,1.7,'#b73939'))+
 badge('offline',L('M126 50H136L126 60H136M138 38H145L138 45H145','#8178a5',2.7))+
 badge('celebrate',G('confetti-a',star(16,63,10,'#ffae15')+star(126,33,10,light))+G('confetti-b',star(140,56,7,'#fa91bf')+star(26,23,6,light))+P('M78 17C68 12 69 3 78 8C87 3 88 12 78 17','#ff7799',stroke('#a44b79',1.1)));
 return `<svg viewBox="0 0 156 184" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" fill="none" stroke="none" stroke-linecap="round" stroke-linejoin="round">${defs}${E(78,174,47,6.5,'#413163','opacity=".16" class="floor"')}${G('bounce',tail+G('pet-upper',head+suit+arms+rest+work+effects))}${extras}</svg>`
}
// The desk, magnified inspector and offline gallery share a per-character cycle.
// A reaction never changes the task state, even when the last click is interrupted.
const reactions=Object.freeze(['smile','wink','star']);
const timings={smile:1450,wink:1230,star:1600};
const turns=new WeakMap(),running=new WeakMap();
function cancel(el){
 const job=running.get(el);
 if(job!==undefined)clearTimeout(job);
 running.delete(el);
 el.classList.remove('boop');
 delete el.dataset.reaction;
}
function respond(el,requested){
 const id=el.dataset.id;
 const order=turns.get(el)||Object.create(null);
 const index=reactions.includes(requested)?reactions.indexOf(requested):order[id]||0;
 const pose=reactions[index];
 order[id]=(index+1)%reactions.length;
 turns.set(el,order);
 cancel(el);
 el.classList.remove('fidget');
 void el.offsetWidth;
 el.dataset.reaction=pose;
 el.classList.add('boop');
 const job=setTimeout(()=>{if(running.get(el)===job)cancel(el)},timings[pose]);
 running.set(el,job);
 return pose;
}
window.PetArt=Object.freeze({draw,accessory,labels,sheet,title,keys:id=>Object.keys(wardrobe[id]),respond,cancel,reactions});
})();
