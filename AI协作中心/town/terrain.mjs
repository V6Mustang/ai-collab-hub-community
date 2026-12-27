import {M} from './math.mjs';
import {Mesh} from './mesh.mjs';
import {TownGrid} from './grid.mjs';
import {TownStory} from './story.mjs';
const Terrain=(()=>{

  const {PI,TAU,mix,clamp,lerp,add,sub,mul,unit,smooth,rng,trs,point}=M;
  const {sin,cos,abs,max,min,hypot,sqrt}=Math;
  const {tint,mixc}=Mesh;
  const O=[0,0,0],cream='#fff1c7',brown='#845433',wood='#c58b55',honey='#e8af66',ink='#506069',grass='#a6d575';
  const {center}=TownStory;

  const up=[0,1,0];
  function patch(g,l,n,r,s,c,y=0){g.quad([l,y,n],[l,y,s],[r,y,s],[r,y,n],c,up)}
  // The lake is a single reserved clearing in an unbroken meadow. The four
  // exterior strips meet the irregular shore at an exact rectangle.
  function meadow(g,block,animate){
    const cut=6.5,cz=12,rz=4.5,L=Math.max(94,block.bounds.w*2.3,block.bounds.h*2.3);
    g.paint(1,()=>{
      patch(g,-L,-L,L,cz-rz,grass);patch(g,-L,cz+rz,L,L,grass);
      patch(g,-L,cz-rz,-cut,cz+rz,grass);patch(g,cut,cz-rz,L,cz+rz,grass);
    });
    const N=72;
    const shape=(i,d,h)=>{
      const a=i*TAU/N,x=sin(a),z=cos(a),k=.956+.036*sin(3*a+.52)+.033*cos(5*a+.035)+.026*sin(8*a);
      if(d===0){const m=1/max(abs(x),abs(z));return [x*cut*m,0,cz+z*rz*m]}
      return [x*5.925*k*d,h,cz+z*3.984*k*d];
    };
    const rings=[[0,0,grass,1],[1.035,0,'#99c961',1],[.993,-.05,'#d9be71',0],[.966,-.173,'#ebcd8e',0],[.921,-.252,'#f2d9a2',0],[.854,-.893,'#5dcbbd',0]];
    for(let i=0;i<N;i++){
      for(let j=0;j<rings.length-1;j++){
        const [d,h,c,mode]=rings[j],[e,y]=rings[j+1];
        g.paint(mode,()=>g.quad(shape(i,d,h),shape(i+1,d,h),shape(i+1,e,y),shape(i,e,y),c));
      }
      g.paint(2,()=>g.tri([0,-.478,cz],shape(i,.936,-.478),shape(i+1,.936,-.478),'#63c7d3',up));
    }
    const R=rng(9124);
    for(let i=0;i<31;i++){
      const q=R()*N,p=shape(q,.958,-.197);
      if(abs(p[0])<1.12||i%3===0)continue;
      const s=.138+R()*.242;
      g.ball(p,[s*1.175,s,s],i%2?'#b8bb9e':'#dccba9',1,.32,R()*PI);
      for(let j=-1;j<2;j++){
        const a=add(p,[j*.097,-.094,.19]);
        const b=add(a,[j*.081,.44+.25*R(),.028]);
        g.rod(a,b,.015,'#77a845',5);g.cyl(b,.044,.153,'#af7138',7,.019);
      }
    }
    for(const [x,z] of [[2.382,9.613],[-3.532,13.426],[4.375,12.554],[-3.916,10.604]]){
      const leaf=g.joint([x,-.408,z],()=>{
        for(let i=0;i<4;i++){
          const a=i*1.92,r=i?.206:.278;
          g.cyl(i?[.477*cos(a),0,.375*sin(a)]:O,r,.036,i%2?'#66c384':'#8ad16c',9,.018);
        }
        for(let j=0;j<6;j++)g.at([0,.06,0],j*TAU/6,()=>g.ball([.086,0,0],[.1,.063,.056],'#ffcbd7',1,1,[0,0,.49]));
        g.ball([0,.111,0],.067,'#ffcd62',1);
      });
      animate.push(t=>leaf.pose([x,-.409+.019*sin(t+x),z],.045*t+.23*x));
    }
    g.at([0,0,-1.091],()=>dock(g));
    boat(g,[-2.01,-.616,10.192],.358,.83,'#5e9ed5',animate,4);
    boat(g,[2.922,-.62,12.03],-.55,.713,'#e98950',animate,3,false);
    for(let i=0;i<3;i++){
      const duck=g.joint(O,()=>{
        g.ball([0,.114,0],[.237,.148,.149],cream,1);
        g.ball([.159,.244,0],.144,'#fff4cc',1);
        g.ball([.29,.221,0],[.113,.043,.067],'#ff9d34',1);
        for(const s of [-1,1]){
          g.ball([.197,.267,s*.13],.022,ink,0);
          g.ball([-.063,.128,.126*s],[.143,.084,.055],'#ffdda2',1);
        }
      });
      animate.push(t=>{const a=.237*t-.354*i;duck.pose([-.552+1.913*sin(a),-.431+.032*sin(t*3+i),13.385+.713*cos(a)],Math.atan2(.713*sin(a),1.913*cos(a)),i?.641:.98)});
    }
  }
  function trunk(g,R,x,z,size,style=0,y=0){
    const C=['#7ebe53','#51b380','#7ccd70','#83c767','#5fa669','#bbd357','#faadad','#f2ce72'];
    const c=C[style],shade=tint(c,.79);
    g.form([x,y,z],R()*TAU,size,()=>{
      g.lathe(O,[[0,.14],[.17,.108],[.66,.075],[1.4,.032]],'#936144',8,.36);
      if(style===1||style===4){
        for(let i=0;i<3;i++){
          const r=.62-i*.097,H=.47+i*.43;
          g.paint(12,()=>g.lathe([0,H,0],[[0,.01],[0,r*.79,.81],[.08,r,.95],[.19,r*.97],[.58,r*.54],[.85,r*.187],[.918,.018]],tint(c,.83+.117*i),9,.44,i*.49));
        }
      }else{
        const tall=style===5;
        g.rod([0,.52,0],[.33,1.2,0],.074,brown,7,.039);
        g.rod([0,.61,0],[-.4,1.12,.2],.074,brown,7,.039);
        g.paint(12,()=>{
          if(tall)g.ball([0,1.47,0],[.47,1.12,.5],c,1,.36);
          else{
            g.ball([0,1.39,0],[.858,.86,.78],c,1,.52,1.26);
            g.ball([-.42,1.30,.16],[.53,.59,.61],tint(c,.93),1,.35);
            g.ball([.41,1.23,-.076],[.586,.53,.62],tint(c,.9),1,.41);
            g.ball([-.13,1.91,-.022],[.65,.55,.636],tint(c,1.065),1,.38);
          }
        });
        if(style===0||style===6){
          for(let i=0;i<9;i++){
            const a=i*2.38,k=.75+.14*R();
            const j=[sin(a)*k,1.15+R()*.8,cos(a)*k];
            g.ball(j,style===0?.105:.081,style===0?'#f48a49':'#ffdfcf',0,.6);
            if(!style)g.ball(add(j,[.022,.082,0]),[.067,.036,.041],'#457b48',0);
          }
        }
      }
    });
  }
  function bush(g,R,x,z,q,y=0){
    const col=['#76c36a','#699e4c','#4ea66c','#98c945','#4ca87b'][Math.floor(R()*5)];
    g.ball([x,y+.32*q,z],[.55*q,.487*q,.548*q],col,1,.46,R()*3);
    for(const u of [-1,1])g.ball([x+u*.358*q,y+.234*q,z+.106*q],[.358*q,.291*q,.365*q],tint(col,u===1?.94:1.12),0,.36);
  }
  function flower(g,p,s,c,tall=true){
    g.form(p,p[0]*2,s,()=>{
      if(tall){
        g.rod(O,[0,.24,0],.016,'#60a343',5);
        g.ball([.03,.125,.009],[.082,.036,.044],'#67ae46',0,1,[0,0,.5]);
      }
      g.at([0,tall?.24:.084,0],[.82,0,0],()=>{
        for(let i=0;i<5;i++){const a=i*TAU/5;g.ball([cos(a)*.067,sin(a)*.067,0],[.065,.061,.038],c,0,1)}
        g.ball([0,0,.038],.049,'#f9b938',0,1);
      });
    });
  }


  function fence(g,A,B,N=4,s=1,c='#f5da9a'){
    const step=mul(sub(B,A),1/N);
    for(let i=0;i<=N;i++){
      const p=add(A,mul(step,i)),h=.54*s;
      g.box(add(p,[0,h*.49,0]),[.128*s,h,.128*s],c,.017);
      g.lathe(add(p,[0,h,0]),[[0,.098],[.082,.042],[.097,.002]],tint(c,1.04),4,.4,PI/4);
    }
    for(const y of [.19,.396])g.beam(add(A,[0,y*s,0]),add(B,[0,y*s,0]),.082*s,tint(c,.935),.076*s,.01);
  }
  function bench(g,x,z,yaw,s=1){
    g.form([x,0,z],yaw,s,()=>{
      for(const u of [-.54,.54]){
        for(const a of [-.18,.18])g.box([u,.18,a],[.107,.36,.111],brown,.01);
        g.box([u,.48,-.235],[.082,.76,.087],brown,.008,[-.13,0,0]);
        g.box([u,.304,0],[.125,.1,.54],brown);
      }
      for(let i=0;i<3;i++)g.box([0,.393,-.185+i*.185],[1.45,.08,.166],wood,.015);
      for(let i=0;i<2;i++)g.box([0,.61+i*.173,-.247-i*.023],[1.45,.144,.069],honey,.018,[-.13,0,0]);
    });
  }
  function lamp(g,x,z,s=1){
    g.form([x,0,z],0,s,()=>{
      g.lathe(O,[[0,.156],[.10,.149],[.15,.107],[.24,.09],[.29,.046],[1.025,.038],[1.09,.178],[1.14,.178]],'#395361',10);
      g.cyl([0,.81,0],.064,.054,honey,10);
      g.paint(3,()=>g.lathe(O,[[1.14,.125],[1.46,.166]],'#ffda80',8));
      g.lathe(O,[[1.43,.211],[1.476,.23],[1.616,.098],[1.64,.028]],'#3d6270',8);
      for(let i=0;i<4;i++){
        const a=i*PI/2+PI/4;
        g.rod([sin(a)*.124,1.106,cos(a)*.124],[sin(a)*.168,1.48,cos(a)*.168],.014,ink,5);
      }
      g.ball([0,1.671,0],.061,honey,1);
    });
  }
  function trail(g,pts,r,color,y=.025){
    // Cross-sections of a continuous ribbon avoid coplanar overlaps at the bends.
    g.paint(10,()=>{
      const base=g.used;
      for(let i=0;i<pts.length;i++){
        const tangent=unit(sub(pts[min(i+1,pts.length-1)],pts[max(i-1,0)]));
        const delta=[tangent[2],0,-tangent[0]];
        const w=Array.isArray(r)?r[i]:r;
        const k=base+i*4;
        for(const j of [-1,-.887,.887,1]){
          const p=add(pts[i],mul(delta,w*j));
          p[1]=abs(j)>.99?.009:y;
          g.vert(p,[0,1,0],color,abs(j)>.99?.935:1);
        }
        if(i)for(let j=0;j<3;j++){
          g.face(k-4+j,k+j,k+j+1);g.face(k-4+j,k+j+1,k-3+j);
        }
      }
    });
  }

  function roads(g,R,block,arriving){
    const sand='#eed19b';
    // Every shared segment is paved once. Half-cell seams touch exactly.
    const building=new Map();
    if(arriving)arriving.branch.forEach(([x,z],i,branch)=>building.set(TownGrid.key(x,z),2+Math.round((1-(i+1)/branch.length)*62)));
    for(const c of block.streets){
      const {x,z}=c;
      g.staged(building.get(TownGrid.key(x,z)),()=>{
        const [n,e,s,w]=[[0,-1],[1,0],[0,1],[-1,0]].map(([dx,dz])=>{
          const other=block.land.get(x+dx,z+dz);
          return other&&(other.kind==='lane'||other.kind==='square'||(dz<0&&other.kind==='home'&&block.plots[other.slot].exit[0]===x));
        });
        const l=x-(w?.5:.697),r=x+(e?.5:.697),a=z-(n?.5:.697),b=z+(s?.5:.697);
        g.paint(10,()=>{
          patch(g,l,a,r,b,sand,.027);
          if(!w)patch(g,l-.071,a,l,b,'#daba7e',.016);
          if(!e)patch(g,r,a,r+.071,b,'#daba7e',.016);
          if(!s)patch(g,l,b,r,b+.071,'#debd7c',.016);
          if(!n)patch(g,l,a-.071,r,a,'#debd7c',.016);
        });
        const F=rng(TownGrid.hash(x,z,53203)),tall=!!(n||s)&&(!w&&!e||F()>.5);
        if(F()>.23)g.box([x+.104*(F()-.5),.033,z+.084*(F()-.5)],tall?[.679,.033,.371]:[.408,.033,.762],F()<.52?'#f6deab':'#f6d5a1',.014,.106*(F()-.5));
        if(block.count<22)for(let j=0;j<4;j++){
          const v=(j%2?1:-1)*(.368+.176*F()),d=F()*.893-.446;
          g.cyl([x+(tall?v:d),.034,z+(tall?d:v)],.031+.05*F(),.017,j%3?'#dbb57b':'#ffedba',6);
        }
      });
    }
    const gates=new Set();
    for(const p of block.plots){
      const [x,z]=p.exit;
      g.staged(p===arriving?65:0,()=>{
        trail(g,[[x,0,z-1.626],[x,0,z-.459]],.729,sand,.026);
        g.box([x,.048,z-.866],[1.068,.048,.367],'#ffe7b5',.018);
      });
      const code=p.gate.join();
      if(gates.has(code))continue;
      gates.add(code);
      const a=TownGrid.at(p.gate),d=unit(sub(center,a)),prior=TownGrid.at(p.path.at(-2)),m=unit(sub(a,prior));
      trail(g,[add(a,mul(m,-.706)),add(a,mul(m,-.183)),add(a,mul(d,.284)),add(a,mul(d,1.616))],.702,sand,.032);
    }
    trail(g,[[0,0,4.538],[0,0,6.42],[0,0,8.271]],[.94,.889,1.069],sand,.031);
    for(let i=0;i<6;i++){
      const q=[-.401+.811*(i%2),.051,6.022+Math.floor(i/2)*.721+.066*(i%2)];
      g.box(q,[.683,.05,.517],i%2?'#ffdeae':'#f9dbad',.022,R()*.1-.05);
    }
    g.at(center,()=>{
      const rad=3.568;
      g.cyl([0,.035,0],rad,.073,'#cc9f69',64,.026);
      g.paint(10,()=>g.cyl([0,.063,0],rad-.093,.066,'#f6dca8',64,.018));
      for(let i=0;i<48;i++){
        const a=i/48*TAU;
        g.at(O,a,()=>g.box([0,.085,rad-.235],[.406,.083,.274],['#fff0c5','#f4c991','#ffdca7','#ffe4b9'][i%4],.034));
      }
      g.hoop([0,.098,0],rad-.475,.029,'#dfaf6b',64);
      g.hoop([0,.1,0],1.419,.041,'#e7b46a',52);
      for(let i=0;i<8;i++){
        g.at([0,.102,0],i*PI/4,()=>{
          const d=i%2?2.133:2.718;
          g.tri([0,0,d],[-.31,0,1.171],[0,0,1.269],'#dfaa71',up);
          g.tri([0,0,d],[.31,0,1.171],[0,0,1.269],'#fff4c7',up);
          g.cyl([0,.003,2.894],.069,.01,'#ffeebd',8);
        });
      }
      g.lathe(O,[[.098,.562],[.19,.583],[.254,.414],[.51,.323],[.646,.8],[.66,1.026]],'#905239',18,.42);
      g.cyl([0,.264,0],.446,.079,honey,16,.017);
      g.cyl([0,.68,0],1.196,.164,'#a96b41',32,.052);
      g.cyl([0,.759,0],1.152,.078,'#ecb568',32,.028);
      g.hoop([0,.796,0],1.069,.021,'#ffe4a4',36);
    });
  }
  function dock(g){
    g.at([0,0,9.11],()=>{
      for(let i=0;i<13;i++){
        const x=i>8?.41:0;
        g.box([x,-.03,.27*i],[i>8?3.32:1.79,.159,.247],['#b97645','#d69c61','#c28a51','#d29a5c'][i%4],.021);
        for(const u of [-.67,.67])g.cyl([u,.052,.27*i],.028,.016,brown,6);
      }
      for(const x of [-.665,.665])g.box([x,-.232,1.62],[.167,.31,3.55],brown);
      for(const x of [-.861,.861]){
        for(const i of [0,1,2,3]){
          const p=[i===3?x<0?-1.136:1.92:x,-.41,i*1.053];
          g.cyl(p,.109,1.72,'#955b39',9,.026,0,.21);
          g.cyl(add(p,[0,.826,0]),.135,.108,'#e2ad71',9,.008);
          for(let j=0;j<2;j++)g.hoop(add(p,[0,.71-j*.059,0]),.117,.029,'#f2dda6',8,0,5);
        }
        for(let j=0;j<2;j++)g.tube(Array.from({length:8},(_,i)=>[x,.296-.123*sin(i*PI/7),j*1.053+i*1.053/7]),.029,'#f3d393',6);
      }
      g.box([1.51,.268,2.56],[.538,.463,.525],wood,.025,.11);
      g.box([1.51,.511,2.56],[.582,.068,.56],honey,.012,.11);
      g.hoop([-.654,.305,2.44],.243,.081,'#e45c35',16,[PI/2,.54,0]);
    });
  }
  function boat(g,p,rot,scale,hue,animate,seed,sail=true){
    const hull=[[-1.04,0],[-.67,-.45],[.73,-.45],[1.12,0]];
    const j=g.joint(p,rot,()=>{
      g.form(O,0,scale,()=>{
        g.plaque([0,.313,0],hull,.623,'#934f37');
        g.plaque([0,.353,.003],hull.map(([x,y])=>[x,y*.72]),.662,hue);
        g.box([.041,.346,0],[1.945,.105,.749],cream,.051);
        g.box([.041,.403,0],[1.635,.054,.579],wood,.026);
        g.box([-.277,.45,0],[.235,.071,.64],honey,.02);
        if(sail){
          g.rod([0,.39,0],[0,2.08,0],.042,brown,9,.025,true);
          g.plaque([0,.535,0],[[.052,1.353],[.732,0],[.085,0]],.046,'#fef2ce');
          g.plaque([0,.576,0],[[-.095,1.19],[-.793,.045],[-.065,0]],.043,hue);
          g.plaque([0,1.93,0],[[0,.158],[-.403,.075],[0,-.04]],.049,'#ed6847');
        }else{
          for(const z of [-.432,.432])g.rod([-.58,.446,z],[.867,.234,1.45*z],.038,honey,6,.059,true);
          g.box([.409,.535,0],[.32,.24,.345],hue,.053);
        }
      });
    });
    animate.push(t=>j.pose([p[0]+.11*sin(.65*t+seed),p[1]+.042*sin(t*1.52+seed),p[2]+.108*cos(t*.81+seed)],[.06*sin(t*.84+seed),rot+.061*cos(t*.44+seed),.045*sin(t+seed)]));
  }
  function farHouse(g,p,yaw,s,c,wind,animate){
    g.form(p,yaw,s,()=>{
      if(!wind){
        g.box([0,.585,0],[1.6,1.18,1.25],cream,.065);
        g.plaque([0,1.11,0],[[-.786,0],[.786,0],[0,.706]],1.23,cream);
        for(const u of [-1,1]){
          g.box([u*.443,1.455,0],[1.27,.18,1.602],c,.041,[0,0,-u*.711]);
          g.box([u*.48,.66,.646],[.31,.407,.063],'#75a4aa',.025);
        }
        g.arch([0,0,.665],.376,.827,.105,wood);
        g.box([.51,1.58,-.23],[.212,.714,.24],brown,.034);
      }else{
        g.lathe(O,[[0,.815],[2.517,.589],[2.612,.736]],'#fff1c9',12,.22);
        g.lathe(O,[[2.453,.887],[2.55,.925],[3.136,.217],[3.241,.028]],c,12,.25);
        g.cyl([0,1.054,0],.786,.187,honey,12,.029);
        g.arch([0,0,.801],.472,.92,.097,wood);
        g.arch([0,1.31,.746],.334,.51,.061,'#6294ad');
        const blade=g.joint([0,2.365,1.013],0,()=>{
          for(let i=0;i<4;i++){
            g.at(O,[0,0,i*PI*.5],()=>{
              g.box([0,.844,0],[.071,1.71,.078],brown,.008);
              g.box([-.149,1.087,0],[.248,1.204,.072],'#fff5cd',.017);
              g.box([-.149,1.543,0],[.251,.124,.079],c,.008);
            });
          }
          g.ball([0,0,.082],.187,honey);
        });
        animate.push(t=>blade.pose(blade.home,[0,0,t*.337+.64]));
      }
    });
  }
  function lighthouse(g,p,yaw,s){
    g.form(p,yaw,s,()=>{
      for(let i=0;i<5;i++){
        const y=i*.56,r=.79-i*.056;
        g.lathe(O,[[y,r],[y+.56,r-.056]],i%2?'#fa7552':cream,16,.77);
      }
      g.cyl([0,2.891,0],.814,.192,'#3b6678',16,.053);
      g.hoop([0,3.327,0],.716,.036,ink,16);
      g.paint(4,()=>g.cyl([0,3.397,0],.416,.879,'#ffdd7e',14));
      for(let j=0;j<10;j++){
        g.at(O,j*TAU/10,()=>{
          g.box([0,3.143,.709],[.046,.436,.045],ink);
          g.box([0,3.403,.425],[.052,.937,.06],ink);
        });
      }
      g.lathe(O,[[3.782,.634],[3.872,.659],[4.23,.237],[4.29,.052]],'#db5648',16,.49);
      g.rod([0,4.29,0],[0,4.674,0],.032,ink);
      g.plaque([0,4.546,0],[[0,.12],[.444,.016],[0,-.135]],.043,'#ffcc51');
      g.arch([0,0,.763],.444,.923,.082,'#427e8f');
      g.arch([0,1.927,.596],.248,.464,.082,'#427e8f');
    });
  }

  function fir(g,x,z,q,s){
    const c=['#8fca5d','#57b280','#78c772','#93ce72','#65ad71','#b1ce62','#faacaf','#f4ce6b'][s];
    g.rod([x,0,z],[x,.93*q,z],.102*q,brown,6,.064*q);
    if(s===1||s===4)g.lathe([x,0,z],[[.421*q,.688*q],[1.215*q,.359*q],[1.178*q,.49*q],[2.526*q,.05*q]],c,7,.266);
    else g.ball([x,1.261*q,z],[.83*q,1.04*q,.831*q],c,1,.62,.614);
  }
  function outskirts(g,block,animate){
    const b=block.bounds,R=rng(7025);
    for(const k of [-1,1]){
      const edge=k<0?b.left:b.right;
      farHouse(g,[edge-k*2.288,0,b.back-2.262],-k*.28,1.412,k<0?'#e17542':'#468e96',k<0,animate);
      farHouse(g,[edge+1.923*k,0,b.back+3.523],-k*.45,1.201,k<0?'#9bc96c':'#e57849',false,animate);
      if(k>0)lighthouse(g,[edge+2.729*k,0,b.front-4.821],-k*.35,1.021);
      for(let i=0;i<14;i++){
        const x=edge+k*(6+R()*10),z=mix(b.back-5,b.front+9,i/13);
        g.ball([x,-.75,z],[4.71+R()*3.267,1.872+R()*3.4,3+R()*3.74],i%2?'#8dc973':'#78ba89',1,.67,R()*PI);
      }
      for(let j=0;j<11;j++){
        const x=mix(b.left-3,b.right+5,j/10);
        g.ball([x,-.93,(k<0?b.back:b.front)+k*(10+R()*8)],[5+R()*5.63,2.3+R()*3.44,4.51+R()*3.182],j%2?'#91c76c':'#74bc7c',1,.68,R()*PI);
      }
    }
    for(let i=0;i<275;i++){
      const x=mix(b.left-16,b.right+16,R()),z=mix(b.back-17,b.front+17,R());
      if(x>b.left-4&&x<b.right+4&&z>b.back-4&&z<b.front+4)continue;
      fir(g,x,z,1.039+R()*1.66,~~(R()*6));
    }
  }
  function plant(g,R,block){
    const garden=['#fffadc','#fff2e6','#ffd44c','#ff8864','#ffb886'];
    const {props}=block;
    function flowers(x,z,amount,scale=.8){
      for(let j=0;j<amount;j++)flower(g,[x+.79*(R()-.5),.008,z+.624*(R()-.5)],scale*(.636+.63*R()),garden[Math.floor(R()*garden.length)],j%3!==2);
    }
    for(const cell of props){
      const [x,,z]=TownGrid.mid(cell),s=cell.side;
      if(cell.kind==='lamp')lamp(g,x,z,z<0?.87:z>6?1.045:.96);
      if(cell.kind==='bench')bench(g,x,z,-.224*s,.955);
      const sparse=abs(x)>14||abs(z)>11||block.count>20;
      R=rng(TownGrid.hash(cell.x,cell.z,6221));
      if(cell.kind==='tree'){
        if(sparse||cell.size>1.494)fir(g,x,z,cell.size,cell.style);
        else trunk(g,R,x,z,cell.size,cell.style);
      }
      if(sparse&&cell.kind!=='lamp')continue;
      if(cell.kind==='shrub')bush(g,R,x,z,.73+.36*R());
      if(cell.kind==='flowerbed'){
        g.box([x,.074,z],[.942,.159,.708],wood,.026);
        g.box([x,.16,z],[.858,.028,.612],brown,.019);
        for(let k=-1;k<=1;k++){
          g.ball([x+k*.27,.231,z],[.228,.143,.218],'#6bae4c',0,.506);
          flower(g,[x+k*.27,.264,z-.055],.962,garden[~~(R()*5)]);
          flower(g,[x+k*.27+.07,.226,z+.129],.73,garden[~~(R()*5)]);
        }
      }
      if(cell.kind==='flowers')flowers(x,z,4,.776);
      if(cell.kind==='grass')for(let i=0;i<5;i++){
        const X=x+.893*(R()-.5),Z=z+.886*(R()-.5),s=.388+.64*R();
        if(i%2)g.cyl([X,.006,Z],R()*.078+.025,.018,i===1?'#bbda6f':'#93c961',6);
        else g.paint(5,()=>{
          for(let j=-1;j<2;j++){
            const a=X+j*.064*s;
            g.tri([a-.032*s,0,Z],[a+.037*s,0,Z],[a+j*.081*s,s*(.092+R()*.164),Z-.058],j===0?'#74ab41':'#89bb4e',[0,.62,.82]);
          }
        });
      }
    }

    for(const lot of block.plots){
      const [x,,z]=lot.pos;
      for(const side of [-1,1]){
        const x1=x+side*1.676;
        fence(g,[x1,0,z+2.25],[x+side*2.441,0,z+2.25],1,.725);
        if(block.count<19)flowers(x1,z+1.949,3,.648);
      }
    }
    for(const k of [-1,1]){
      const x=k*7.969,z=6.14;
      if(block.land.get(Math.round(x),Math.round(z)))continue;
      g.at([x,0,z],0,()=>{
        for(let j=-1;j<2;j++)for(let v=-1;v<=1;v++)g.box([j*.405,.034,v*.334],[.402,.061,.332],(j+v)%2?'#fff1be':'#e98665',.014);
        g.box([.261,.207,-.105],[.511,.391,.47],wood,.047);
        g.hoop([.261,.398,-.105],.173,.033,brown,12,[PI/2,0,0]);
        g.ball([-.294,.137,.064],.114,'#f66642',1);
      });
    }
  }
  function make(g,num=4,arriving=null){
    const block=TownGrid.town(num),animate=[];
    meadow(g,block,animate);roads(g,rng(981),block,arriving);
    plant(g,rng(8796),block);
    outskirts(g,block,animate);
    return {block,tick:t=>{for(const f of animate)f(t)}};
  }
  return {make,trunk,bush,flower,bench,fence,lamp,trail};

})();

export {Terrain};
