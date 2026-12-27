import {M} from './math.mjs';
import {Mesh} from './mesh.mjs';
import {People} from './residents.mjs';
const Interiors=(()=>{
  const {PI,TAU,smooth,clamp,mix,lerp,add,sub,mul,pulse,rng,Camera}=M;
  const {sin,cos,abs,max,min,floor}=Math;
  const {mixc,tint}=Mesh;
  const O=[0,0,0],face=[PI/2,0,0],up=[-PI/2,0,0],white='#fff4d9',ink='#34455a',wood='#a85d36',timber='#be7742',maple='#e9ab69',honey='#f4bc71',gold='#ffce62',mint='#62c6a8',coral='#ec7151';
  const rooms={
    workshop:['调试飞行器，偶尔试飞一架纸飞机','放飞纸飞机','send','#58b5a2','#b5dfc4','#357b76','#fae3a6','#76ae9c',.08],
    books:['一边读书，一边等红茶放凉','再翻一页','book','#cf6847','#f9d6a2','#af553a','#f8c06e','#dba673',.15],
    stars:['守着星图，等一颗流星经过','点亮星轨','moon','#9672cf','#8179b9','#514787','#f6c46b','#716698',.286],
    whale:['记录小鱼游过珊瑚的路线','喂一把鱼粮','sun','#518fd0','#a7d9df','#39699b','#f9c164','#70acc5',.09],
    sun:['给窗边的花浇水，等它们盛开','浇浇花','sun','#d99438','#f3dfa2','#8e7538','#fff19d','#9ebd73',.06],
    pine:['分拣信封，把祝福放进邮包','寄一封信','letter','#65a85a','#c2dcac','#49805e','#ffc269','#8cbd92',.08]
  };
  function pot(g,x,y,z,s,c,flower=false){
    g.form([x,y,z],0,s,()=>{
      g.lathe(O,[[0,.246],[.061,.266],[.458,.349],[.485,.395],[.566,.394],[.602,.29],[.53,.245],[.53,0]],c,16,.83);
      g.cyl([0,.57,0],.315,.037,wood,15,.012);
      g.hoop([0,.355,0],.331,.016,white);
      for(let i=0;i<9;i++){
        g.at([0,.557,0],i*2.354,()=>{
          const h=.169+.127*(i%3);
          g.ball([.164,h,0],[.144,.372,.135],['#59a95d','#9bc64f','#69bd82'][i%3],1,.765,[0,0,-.97+h*1.574]);
        });
      }
      if(flower)for(let j=0;j<3;j++){
        const p=[(j-1)*.25,.94+.308*(j%2),.151*cos(j*4)];
        g.rod([0,.55,0],p,.024,'#679d37');
        bloom(g,p,.873,j%2?'#ff9867':white);
      }
    });
  }
  function bloom(g,p,s,c){
    g.form(p,[-.641,.15,0],s,()=>{
      for(let i=0;i<6;i++){
        const a=i*TAU/6;
        g.ball([.152*sin(a),.152*cos(a),0],[.083,.104,.053],c,1,1,[0,0,-a]);
      }
      g.ball([0,0,.035],.091,'#f5ae38');
    });
  }
  function stand(g,x,z,w,h,d=1.12,c=maple){
    g.at([x,0,z],()=>{
      for(const s of [-1,1])for(const k of [-1,1]){
        g.box([s*(w*.5-.152),h*.478,k*(d*.5-.138)],[.149,h*.945,.149],wood,.03);
      }
      g.box([0,h-.169,0],[w-.144,.224,d-.141],timber,.041);
      g.box([0,h-.064,0],[w,.136,d],c,.047);
      for(const s of [-1,1]){
        g.box([s*w*.22,h-.24,d*.5-.076],[w*.411,.21,.116],tint(c,.904),.039);
        g.cyl([s*w*.22,h-.24,d*.5+.011],.055,.071,wood,10,.017,face);
      }
    });
  }
  function pages(g,p,s,c,rot=0){
    g.form(p,rot,s,()=>{
      g.box([0,.116,0],[.686,.164,.533],white,.023);
      for(const h of [.031,.212])g.box([.016,h,0],[.766,.061,.565],c,.023);
      g.box([-.358,.123,0],[.103,.23,.561],c,.031);
      g.box([.156,.103,.276],[.091,.013,.134],gold,.006);
    });
  }
  function steam(g,p,s,c,actions){
    g.form(p,0,s,()=>{
      g.cyl([0,.031,0],.284,.049,white,16,.019);
      g.lathe(O,[[.054,.126],[.094,.147],[.331,.204],[.362,.195],[.36,.146],[.29,.154],[.291,0]],c,18,.88);
      g.hoop([.185,.212,0],.09,.032,c,12,face);
      g.cyl([0,.336,0],.16,.011,'#8c4d29',16);
      for(let j=0;j<3;j++){
        const w=g.joint(O,()=>g.paint(7,()=>g.tube(Array.from({length:7},(_,i)=>[sin(i*.89+j)*.028,i*.03,cos(i*1.3)*.012]),.014,'#fff0c5',5)));
        actions.push(t=>{const k=(t*.479+j/3)%1;w.pose([.097*sin(t*1.54+j),.381+.466*k,.027*cos(j)],.81*sin(t+j),.21+.821*sin(k*PI))});
      }
    });
  }
  function pendant(g,x,y,z,c,actions){
    const j=g.joint([x,y,z],()=>{
      g.rod(O,[0,-.685,0],.022,wood);
      g.cyl([0,-.683,0],.11,.217,wood,12,.038);
      g.paint(11,()=>g.ball([0,-1.066,0],.238,'#ffe79b',2));
      g.lathe(O,[[-1.084,.477],[-1.032,.489],[-.843,.35],[-.745,.134],[-.709,0]],c,20,.875);
      g.hoop([0,-1.068,0],.473,.032,gold);
    });
    actions.push(t=>j.pose(j.home,[0,0,sin(t*.997)*.052]));
  }
  function armchair(g,x,z,c,k=1){
    g.form([x,0,z],.286,k,()=>{
      for(const s of [-1,1])for(const u of [-1,1])g.rod([.52*s,.033,.43*u],[.462*s,.447,.36*u],.093,wood,8,.134);
      g.box([0,.432,0],[1.359,.442,1.151],c,.215);
      g.box([0,.996,-.468],[1.389,1.268,.412],c,.201,[-.184,0,0]);
      for(const s of [-1,1])g.box([s*.638,.76,.002],[.319,.614,1.293],c,.157);
      g.box([0,.699,.092],[1.086,.214,.962],mixc(c,white,.226),.105);
      g.box([.068,1.115,-.116],[.75,.619,.322],honey,.151,[-.224,0,-.112]);
      g.star([.068,1.129,.057],.239,white,5,[-.224,0,-.112]);
    });
  }
  function backdrop(g,ctx){
    const {wash,dark,main,rug,back,isNight,actions,a}=ctx,R=rng(a.address*782+351);
    const b=mixc(back,white,isNight?.01:.22);
    g.paint(30,()=>g.quad([-50,-.94,-50],[-50,-.94,50],[50,-.94,50],[50,-.94,-50],b));
    for(let i=0;i<145;i++){
      const x=R()*27-13.5,z=R()*19-12;
      if(abs(x)<5.45&&abs(z)<4.52)continue;
      g.paint(7,()=>{
        const color=mixc(b,i%5?white:dark,.16+R()*.212);
        if(i%4)g.cyl([x,-.93,z],.024+R()*.061,.038,color,10);
        else g.star([x,-.908,z],.079+R()*.145,color,4,[-PI/2,0,.192],.017,.394);
      });
    }
    g.box([0,-.491,0],[8.932,.674,6.245],dark,.254);
    g.box([0,-.273,0],[8.972,.239,6.267],honey,.112);
    g.box([0,-.154,0],[8.931,.244,6.208],timber,.112);
    for(let j=0;j<11;j++){
      const z=-2.68+j*.534,mid=(-1)**j*(.681+R()*1.222);
      for(const [x1,x2] of [[-4.293,mid],[mid,4.293]]){
        const c=mixc(isNight?'#aa7053':'#e8ac70',white,R()*.182);
        g.box([(x1+x2)*.5,-.046,z],[x2-x1-.013,.113,.531],c,.035);
        if(j%2===0&&x2===mid)g.cyl([mid-.112,.012,z],.022,.01,timber,7);
      }
    }
    g.box([0,1.706,-2.817],[8.71,3.63,.314],wash,.112);
    g.box([0,3.512,-2.826],[8.851,.178,.438],dark,.075);
    g.box([0,3.594,-2.819],[8.91,.132,.458],maple,.053);
    for(let j=0;j<34;j++){
      const x=(j-16.5)*.25;
      g.box([x,.44,-2.614],[.242,.9,.113],j%2?mixc(main,white,.108):main,.028);
      if(j%2===0)g.box([x,2.224,-2.657],[.132,2.352,.026],mixc(wash,white,.105),.011);
    }
    g.box([0,.938,-2.553],[8.531,.116,.172],maple,.032);
    g.box([0,.123,-2.544],[8.567,.161,.194],dark,.039);
    for(const k of [-1,1]){
      const x=k*4.238;
      g.box([x,1.732,-2.592],[.292,3.692,.334],wood,.084);
      g.box([x,1.269,-1.536],[.242,2.64,1.971],wash,.096);
      g.box([x,2.535,-1.523],[.318,.148,2.011],maple,.053);
      for(let j=0;j<4;j++){
        const ht=1.942-.446*j,z=-.175+j*.826;
        g.box([x,ht*.48,z],[.23,ht,.842],wash,.083);
        g.box([x,ht*.98,z],[.296,.142,.853],j===3?dark:maple,.063);
        g.box([x,ht*.98+.028,z-.35],[.31,.239,.169],dark,.064);
      }
      g.box([x,.175,2.97],[.34,.69,.354],dark,.082);
      g.ball([x,.551,2.968],.133,gold,1);
    }
    g.form([-.241,.052,1.042],0,[1,1,.651],()=>{
      g.cyl(O,2.504,.08,dark,54,.034);
      g.cyl([0,.03,0],2.436,.051,rug,50,.024);
      g.cyl([0,.05,0],2.218,.044,main,50,.021);
      g.hoop([0,.071,0],1.928,.031,white,54);
      for(let i=0;i<28;i++)g.at(O,TAU*i/28,()=>g.box([0,.071,2.09],[.111,.018,.184],rug,.007,PI/4));
    });
    pendant(g,-.458,3.843,-1.824,rug,actions);
    pot(g,-3.573,.013,1.981,.904,white,true);
    pot(g,3.682,.013,2.027,1.094,dark);
    if(!ctx.sleep)armchair(g,-2.794,-.205,isNight?'#5d5797':mixc(main,coral,.361),1.04);
    g.cyl([-2.461,.261,1.432],.502,.152,wood,16,.048);
    g.cyl([-2.461,.134,1.432],.22,.249,dark,12,.036);
    g.cyl([-2.461,.357,1.432],.561,.099,honey,18,.044);
    steam(g,[-2.412,.412,1.354],1.105,white,actions);
    for(const k of [-1,1])g.cyl([-2.71+.154*k,.444,1.62],.102,.058,'#b5693a',8,.018);
  }


  function windowBay(g,ctx){
    const {main,dark,rug,isNight,actions,a}=ctx;
    g.at([-2.138,.992,-2.53],()=>{
      const sky=isNight?'#393e80':'#77cfee';
      g.arch(O,2.745,2.364,.226,dark);
      g.arch([0,.048,.045],2.529,2.224,.208,white);
      g.paint(7,()=>g.arch([0,.102,.132],2.341,2.064,.108,sky));
      const sunColor=isNight?'#fff2a7':'#fff2a4';
      g.paint(11,()=>g.cyl([.542,1.354,.197],.281,.04,sunColor,24,.015,face));
      if(isNight){
        g.paint(7,()=>g.cyl([.63,1.45,.221],.226,.042,sky,24,.015,face));
        for(const [x,h] of [[-.467,1.153],[.283,.72],[-.744,.651],[-.24,1.765],[.837,.821]])g.star([x,h,.203],.123,white,4,0,.028);
      }else{
        for(let i=0;i<3;i++){
          const p=[-.592+.163*i,1.399,.23];
          const cloud=g.joint(p,()=>g.paint(7,()=>g.ball(O,[.171,.116+.089*(i%2),.053],white)));
          actions.push(t=>cloud.pose(add(p,[.132*sin(t*.43),0,0])));
        }
      }
      for(let j=0;j<2;j++){
        const k=j?1:-1;
        g.paint(7,()=>g.ball([.353*k,.223,.236+j*.058],[.8,.641-.147*j,.059],isNight?j?'#4f7d91':'#505992':j?'#71bc6d':'#90d49c',2));
      }
      if(a.kind==='whale')g.box([0,.203,.343],[2.26,.335,.047],'#52bbd9',.022);
      g.box([0,1.106,.362],[.078,2.146,.077],white,.031);
      g.box([0,1.057,.372],[2.36,.072,.086],white,.031);
      g.box([0,.046,.216],[2.974,.169,.78],maple,.058);
      for(const k of [-1,1]){
        for(let j=0;j<3;j++){
          const x=k*(1.017+.133*j);
          g.ball([x,1.392,.365],[.185,1.049,.133],j%2?main:mixc(main,white,.29),2,.957,[0,0,-k*.155]);
          g.ball([x,.363,.372],[.164,.458,.128],j%2?main:mixc(main,white,.219),1,.925,[0,0,k*.258]);
        }
        g.box([k*1.026,.622,.402],[.54,.127,.287],rug,.049);
        g.star([k*1.021,.622,.563],.099,gold,5);
      }
      pot(g,-.646,.143,.422,.392,coral,true);
      for(let i=0;i<2;i++)pages(g,[.671,.139+.103*i,.436],.46,i?dark:mint,.045*i);
    });
  }
  function flags(g,ctx){
    const {dark,isNight,actions}=ctx;
    const f=u=>[mix(-.558,4.021,u),3.491-.551*sin(u*PI),-2.175];
    g.tube(Array.from({length:23},(_,i)=>f(i/22)),.021,wood,7);
    for(let i=0;i<10;i++){
      const p=f((i+.5)/10);
      const charm=g.joint(p,()=>{
        g.rod(O,[0,-.161,0],.014,wood,6);
        if(isNight||i%2===0)g.paint(11,()=>g.star([0,-.222,0],.147,i%2?white:gold,5,0,.061));
        else g.plaque([0,-.085,0],[[-.142,.054],[.147,.054],[0,-.248]],.043,[coral,dark,mint][i%3]);
      });
      actions.push(t=>charm.pose(p,[.151,.079*sin(t+i),.175*sin(t*1.593+i*.33)]));
    }
  }
  function swoosh(g,actions,at,color=gold,size=1){
    for(let i=0;i<9;i++){
      const joint=g.joint(O,()=>g.paint(13,()=>g.star(O,(i%3?.053:.102)*size,i%3?color:white,4,0,.031)));
      actions.push((t,e)=>{
        const v=at(t,e),u=v.q-.028*(i+1);
        joint.show=u>0&&u<1;
        if(joint.show)joint.pose(v.path(u),[-.46,0,2*t+i],.082+sin(u*PI)*(1-i*.081));
      });
    }
  }
  function clockwork(g,p,r,c,actions,dir){
    const gear=g.joint(p,()=>{
      g.hoop(O,r*.777,r*.139,c,30,face,7);
      g.cyl([0,0,.025],r*.278,r*.273,c,16,.018,face);
      for(let i=0;i<12;i++)g.at(O,[0,0,TAU*i/12],()=>{
        g.box([0,r*.894,0],[r*.239,r*.307,r*.209],c,.019);
        if(i%3===0)g.box([0,r*.485,0],[r*.152,r*.638,r*.151],c,.016);
      });
    });
    actions.push((t,e)=>gear.pose(p,[0,0,(t*.51+smooth(e,0,2.81)*TAU*2)*dir]));
  }
  function workshop(g,ctx){
    const {actions,dark}=ctx;
    stand(g,1.624,-1.677,3.911,1.063,1.371);
    g.at([1.273,1.092,-1.797],-.094,()=>{
      g.box([0,.063,0],[.811,.131,.628],dark,.062);
      g.box([0,.291,0],[.179,.521,.153],ink,.041);
      g.box([0,.882,0],[1.981,1.181,.244],dark,.119);
      g.paint(7,()=>g.box([0,.916,.133],[1.769,.929,.059],'#194557',.028));
      for(let i=0;i<3;i++)g.ball([-.717+.113*i,1.282,.175],.04,[coral,gold,mint][i],1);
      for(let i=0;i<5;i++){
        const y=1.116-i*.129;
        const l=[.964,.421,.676,.57,.378][i];
        const x=-.704+(i%4)*.082;
        g.paint(7,()=>g.box([x+l*.5,y,.178],[l,.046,.025],[mint,white,gold,'#74b3dd','#a2efd8'][i],.009));
        const glow=g.joint([x+l+.116,y,.179],()=>g.paint(11,()=>g.box(O,[.102,.048,.036],white,.016)));
        actions.push(t=>{glow.show=floor(t*2.711)%5===i});
      }
      g.box([0,.047,.566],[1.371,.061,.376],ink,.025);
      for(let u=0;u<3;u++)for(let j=0;j<12;j++)g.box([-.609+j*.11,.086,.461+u*.103],[.088,.059,.077],j===11?coral:white,.017);
    });
    clockwork(g,[2.829,2.331,-2.344],.395,gold,actions,1);
    clockwork(g,[3.326,1.838,-2.357],.298,dark,actions,-1.2);
    pot(g,3.129,1.069,-1.453,.598,white);
    stand(g,1.756,1.179,2.238,.718,1.362,honey);
    g.box([1.79,.736,1.24],[1.621,.034,.992],'#4191ab',.009,.078);
    for(let j=0;j<6;j++)g.box([1.707,.758,1.012+j*.074],[.718-j*.059,.012,.019],white,.004,.078);
    g.cyl([2.527,.906,1.161],.122,1.155,white,14,.023,[PI/2,-.17,0]);
    g.box([1.536,.806,1.56],[.657,.086,.081],coral,.034,.114);
    const plane=g.joint(O,()=>{
      for(const s of [-1,1]){
        g.tri([.708,0,0],[-.552,.06,s*.486],[-.386,-.011,0],s>0?white:'#caede7',[0,1,0]);
        g.tri([.703,0,0],[-.554,-.244,0],[-.385,-.009,s*.147],s>0?'#80caca':mint,[0,.21,s]);
      }
      g.rod([-.393,.007,0],[.691,.012,0],.021,'#5fa6b5',5);
    });
    const flight=(t,e)=>{
      const q=(e%7.98)/3.976;
      const path=u=>{
        const a=TAU*u;
        return [1.67-3.697*sin(a)**2+.921*sin(a),.968+3.466*Math.pow(Math.max(0,sin(u*PI)),.684)+.316*sin(a*2),1.17+.481*sin(a)];
      };
      return {q,path};
    };
    actions.push((t,e)=>{
      const {q,path}=flight(t,e),f=clamp(q);
      const p=path(f),v=sub(path(f+.001),p);
      const turn=Math.atan2(-v[2],v[0]);
      plane.pose(p,[.203*sin(f*TAU*3),turn+(1-smooth(f,0,.107))*.314,.296*cos(f*TAU*2)],.73+.323*sin(f*PI));
    });
    swoosh(g,actions,flight);
  }


  function shelving(g,ctx,mail=false){
    const {main,dark,actions,a}=ctx;
    const colors=[main,ink,gold,'#80b18c','#e09361','#468a89',coral,white],R=rng(384+a.address);
    g.at([1.706,0,-2.075],()=>{
      g.box([0,1.333,-.314],[3.681,2.636,.18],wood,.064);
      for(const s of [-1,0,1])g.box([s*1.803,1.333,0],[.114,2.634,.816],timber,.047);
      for(let j=0;j<4;j++)g.box([0,.138+j*.81,0],[3.786,.146,.928],maple,.048);
      for(let j=0;j<3;j++)for(const s of [-1,1]){
        const y=.215+j*.811,m=.897*s;
        if(mail){
          for(let i=0;i<2;i++){
            const c=colors[(j*3+i+s+2)%colors.length],x=m-.413+i*.825;
            g.box([x,y+.27,0],[.717,.523,.646],c,.041);
            g.box([x,y+.459,0],[.742,.067,.704],mixc(c,white,.442),.025);
            g.box([x,y+.263,.326],[.349,.151,.036],white,.017);
            g.box([x,y+.271,.354],[.203,.026,.012],ink,.005);
          }
        }else if(j===1&&s===1){
          pot(g,m+.354,y,.051,.536,white,true);
          for(let k=0;k<3;k++)pages(g,[m-.317,y+.168*k,.052],.743,colors[k+3],R()*.423);
        }else{
          for(let i=0;i<8;i++){
            const x=m-.689+i*.189,h=.353+.249*R(),c=colors[~~(R()*8)];
            g.box([x,y+h*.5,.033],[.17,h,.52],c,.026);
            for(let d=0;d<2;d++)g.box([x,y+.103+d*.056,.292],[.132,.019,.022],j%2?gold:white,.009);
          }
        }
      }
      pot(g,1.325,2.652,.141,.572,main);
      g.cyl([-.903,2.891,.124],.251,.22,dark,18,.023,face);
      g.cyl([-.903,2.89,.247],.207,.041,white,18,.019,face);
      const hand=g.joint([-.903,2.89,.277],()=>{
        g.rod(O,[.076,.048,0],.016,wood,6);g.rod(O,[.001,.155,0],.014,dark,6);
      });
      actions.push(t=>hand.pose(hand.home,[0,0,-.332*t]));
    });
  }
  function reading(g,ctx){
    const {actions,main}=ctx;
    shelving(g,ctx);
    stand(g,1.418,.636,2.816,.816,1.972);
    g.at([1.336,.843,.707],.178,()=>{
      for(let i=0;i<2;i++){
        const x=i?.552:-.552;
        g.box([x,.159,0],[1.128,.282,1.439],main,.045);
        g.box([x,.233,0],[1.024,.285,1.329],white,.039);
        for(let k=0;k<5;k++)g.box([x,.387,-.383+k*.179],[k===4?.521:.782,.017,.041],i?'#bb8056':'#749789',.008);
      }
      g.cyl([0,.257,0],.082,1.414,wood,12,.012,[PI/2,0,0]);
      g.box([-.29,.375,.616],[.118,.033,.601],coral,.014);
      for(let i=0;i<3;i++){
        const leaf=g.joint([0,.406+.019*i,0],()=>{
          g.box([.524,0,0],[1.031,.024,1.277],i%2?'#fff2cc':'#ffe9c5',.009);
          for(const side of [-1,1]){
            for(let k=0;k<5;k++)g.box([.542,.017*side,-.39+.174*k],[k===4?.468:.704,.011,.039],i%2?'#a37456':'#b08966',.005);
            g.star([.873,.028*side,.467],.107,coral,5,up,.028);
          }
        });
        actions.push((t,e)=>{
          const v=e%6.45-.422;
          const u=smooth(v,.304*(2-i),.304*(2-i)+1.496);
          leaf.pose(leaf.home,[0,0,.018+u*(PI-.036)+.096*sin(PI*u)]);
        });
      }
    });
    for(let i=0;i<3;i++)pages(g,[2.611,.024+.169*i,2.108],.714,[ink,mint,main][i],i*.221);
    for(let j=0;j<3;j++){
      const note=g.joint(O,()=>g.paint(7,()=>g.star(O,.129,j===1?coral:gold,4,0,.051)));
      actions.push((t,e)=>{
        const q=clamp(((e%6.45)-.663-j*.176)/1.953);
        note.show=q>0&&q<1;
        if(note.show)note.pose([1.297+.472*cos(j*2.695)+.1*sin(t*4),1.397+q*1.353,.73],[-.551,0,cos(q*PI)*.212],sin(q*PI));
      });
    }
  }
  function stargazing(g,ctx){
    const {actions,main,dark}=ctx;
    const R=rng(33694);
    const points=[[.105,2.024],[.658,2.464],[1.116,2.182],[1.728,2.541],[2.133,2.28],[2.865,2.52],[3.113,2.151]];
    for(let i=0;i<points.length;i++){
      const point=i=>[...points[i],-2.482];
      if(i)g.rod(point(i-1),point(i),.014,'#f1d182',5);
      g.paint(11,()=>g.star(point(i),i%3?.082:.158,white,4));
    }
    for(let i=0;i<24;i++){
      const x=.131+R()*3.582,y=1.051+R()*1.881;
      g.paint(7,()=>g.star([x,y,-2.502],.036+R()*.046,'#eddcf8',4,0,.024));
    }
    // Telescope on a wooden tripod.
    g.at([2.934,0,-1.103],-.286,()=>{
      for(let i=0;i<3;i++)g.at(O,i*TAU/3,()=>g.rod([.512,0,0],[0,1.451,0],.053,maple,8,.079));
      g.ball([0,1.496,0],.162,gold);
      g.at([0,1.774,0],[.311,.515,-1.066],()=>{
        g.cyl(O,.224,1.273,main,20,.033);
        for(const k of [-1,1])g.cyl([0,.568*k,0],.256,.162,gold,18,.036);
        g.cyl([0,.658,0],.186,.036,'#64d7ed',16,.016);
        g.cyl([0,-.751,0],.106,.334,ink,12,.02);
      });
    });
    g.at([1.463,0,.651],()=>{
      g.cyl([0,.193,0],.751,.269,dark,24,.066);
      g.cyl([0,.319,0],.625,.105,gold,24,.033);
      g.lathe(O,[[.35,.369],[.565,.169],[.91,.139],[1.026,.456],[1.115,.482]],main,18,.83);
      g.rod([0,.988,0],[0,1.728,0],.08,gold,10);
      g.hoop([0,1.647,0],1.318,.015,'#fcd297',54,[-.47,0,.047]);
      for(let i=0;i<3;i++){
        const r=.626+i*.353,shade=['#71e4d1','#e6886c','#a492fa'][i];
        const planet=g.joint([0,1.647,0],()=>{
          g.hoop(O,r,.012,gold,46);
          g.paint(7,()=>g.ball([r,0,0],.11+.046*i,shade,2,.853));
          if(i===2)g.hoop([r,0,0],.316,.027,white,22,.391,5);
        });
        actions.push((t,e)=>planet.pose(planet.home,[.17,.79*i+t*.583*(1-i*.146)+TAU*smooth(e,.011,3.46),-.363+i*.465]));
      }
      const core=g.joint([0,1.642,0],()=>{
        g.paint(11,()=>g.ball(O,.391,'#ffd774',2,.47));
        for(let i=0;i<8;i++)g.at(O,[0,0,PI*i/4],()=>g.star([.473,0,0],.091,gold,4));
      });
      actions.push((t,e)=>core.pose(core.home,[-.523,0,t*.63],.912+.064*sin(2.2*t)+.282*pulse(e,0,3.961,.821)));
    });
    for(let i=0;i<17;i++){
      const start=R(),x=R()*5.5-1.61,y=R()*2.542+.798,z=-.7+R()*2.55;
      const glint=g.joint(O,()=>g.paint(13,()=>g.star(O,i%4?.065:.139,i%3?gold:white,4)));
      actions.push((t,e)=>{
        const u=start*TAU+t*1.699;glint.pose([x+.072*cos(u),y+.291*sin(u),z],[-.523,0,u*.395],(.52+.312*sin(u))*(1+pulse(e,.01,3.938,.821)));
      });
    }
    const star=g.joint(O,()=>g.paint(11,()=>g.star(O,.249,white,5)));
    const flight=(t,e)=>({q:(e%6.76)/1.98,path:u=>[3.4-6.22*u,2.353+1.291*sin(u*PI),-.851+u*2.037]});
    actions.push((t,e)=>{const {q,path}=flight(t,e);star.show=q<1;if(star.show)star.pose(path(q),[-.49,0,4*q],sin(q*PI))});
    swoosh(g,actions,flight,'#fee599',1.521);
  }


  function fish(g,c,actions,phase){
    g.ball(O,[.351,.214,.153],c,2,.831);
    g.ball([.09,-.061,.055],[.214,.113,.11],mixc(c,white,.214),1);
    g.ball([.126,.024,0],[.058,.187,.166],white,1);
    const tail=g.joint([-.291,0,0],()=>{
      g.plaque([-.102,0,0],[[.133,0],[-.11,-.204],[-.11,.204]],.087,c);
    });
    actions.push(t=>tail.pose(tail.home,.568*sin(8.172*t+phase)));
    for(const s of [-1,1]){
      g.ball([.232,.054,.12*s],.045,ink,1);
      g.ball([.245,.062,.152*s],.016,white,0);
      g.ball([-.116,-.055,.158*s],[.114,.057,.037],tint(c,.799),1,1,[0,0,.336]);
    }
  }
  function ocean(g,ctx){
    const {actions,dark,main}=ctx;
    const R=rng(3212);
    g.at([1.384,.022,-2.45],()=>{
      g.hoop([1.201,2.129,0],.477,.129,coral,24,face);
      for(let i=0;i<4;i++)g.at([1.201,2.129,.01],[0,0,PI*i/2],()=>g.cyl([0,.479,0],.142,.212,white,12,.018,[0,0,PI/2]));
      g.ball([-.373,2.106,0],[.75,.431,.208],main,2);
      g.ball([-.37,1.961,.057],[.63,.281,.188],white,2);
      g.ball([-.747,2.116,.193],.052,ink,1);
      for(const s of [-1,1])g.ball([.31,2.304+s*.114,.066],[.265,.11,.074],main,1,.888,[0,0,s*.397]);
      g.ball([-.387,2.079,.201],[.215,.084,.051],dark,1,1,[0,0,-.268]);
    });
    stand(g,1.836,.248,3.841,.675,1.864,dark);
    g.at([1.836,.694,.248],()=>{
      // An open-front miniature tank. Water, scenery and fish have different
      // depths. There is no translucent plane to sort against paper cutouts.
      g.box([0,.978,-.821],[3.679,1.951,.169],'#4299c1',.082);
      g.box([0,.068,0],[3.65,.147,1.684],'#f4d58e',.068);
      for(const k of [-1,1]){
        g.box([k*1.771,1,0],[.119,1.934,1.693],'#79ced9',.058);
        g.rod([k*1.772,.05,.827],[k*1.772,2.018,.827],.044,'#beeeee',9);
        for(const j of [-1,1])g.box([0,j*.915+.986,k*.813],[3.724,j>0&&k>0?.051:.115,j>0&&k>0?.064:.154],k===1&&j===1?'#acecec':dark,j>0&&k>0?.024:.054);
        g.box([k*1.762,1.941,0],[.155,.156,1.71],dark,.048);
      }
      for(let i=0;i<26;i++){
        const x=3.14*(R()-.5),z=1.149*(R()-.5);
        g.ball([x,.168,z],[.152+R()*.134,.114+R()*.059,.206],['#d68967','#7b8ba7','#f7e7bd'][i%3],1,.49);
      }
      for(let k=0;k<9;k++){
        const x=(k%2?1:-1)*(1.273+R()*.34),z=R()*1.163-.632;
        g.tube(Array.from({length:9},(_,i)=>[x+.097*sin(i*1.146+k),.151+i*(.048+.066*(k%3)),z]),.047,k%2?mint:coral,7);
      }
      for(let i=0;i<21;i++){
        const x=(R()-.5)*3.25,z=(R()-.5)*1.432,q=R(),r=.021+.047*R();
        const bubble=g.joint(O,()=>g.paint(7,()=>g.hoop(O,r,.011,'#adfaff',9,face,5)));
        actions.push(t=>{const u=(q+.234*t)%1;bubble.pose([x+.107*sin(t*2.451+i),.258+1.532*u,z],[-.395,0,0],.217+.751*sin(PI*u))});
      }
      for(let i=0;i<5;i++){
        const f=g.joint(O,()=>fish(g,[coral,gold,'#95f1ef','#f59965','#7e81db'][i],actions,i*.44));
        actions.push((t,e)=>{
          const u=t*(.783+i*.061)+i*2.493,w=pulse(e,.321,4.132,1.157);
          const x=mix(1.183*sin(u),.592*sin(u),w),y=mix(.58+i*.245+.123*sin(u*1.583),1.636-.193*i,w);
          f.pose([x,y,.376*cos(u)],[-.101,u,.148*sin(u*1.282)],i===0?1.126:.576+.052*i);
        });
      }
      for(let i=0;i<12;i++){
        const seed=g.joint(O,()=>g.paint(7,()=>g.ball(O,.046,'#e7a445',1)));
        actions.push((t,e)=>{const k=clamp((e-.147*i)/2.226);seed.show=k>0&&k<1;if(seed.show)seed.pose([.416*cos(i*1.616),2.448-1.626*k,.317*sin(i)],0,.132+sin(PI*k))});
      }
    });
    for(let i=0;i<3;i++)pages(g,[1.837,.031+.169*i,1.963],.72,[main,mint,coral][i],i*.273);
    g.star([2.62,.112,1.989],.302,coral,5,up,.13);
  }
  function florist(g,ctx){
    const {actions,dark,rug}=ctx;
    for(let i=0;i<2;i++){
      const z=i?-1.479:.802,h=i?1.061:.475;
      stand(g,1.726,z,3.831,h,1.063);
      for(let j=0;j<4;j++){
        const x=.369+j*.914;
        pot(g,x,h,z,.731,[dark,coral,white,mint][(i+j)%4]);
        const k=i*4+j;
        const head=g.joint([x,h+.582,z],()=>{
          g.rod(O,[0,.482,0],.025,'#76af52');
          bloom(g,[0,.497,0],1.224,[coral,white,rug,'#e997bb'][k%4]);
        });
        actions.push((t,e)=>{const v=.686+.212*sin(2*t+k)+.641*pulse(e,k*.201,4.9,.618);head.pose(head.home,[0,0,.165*cos(1.765*t+k)],v)});
      }
    }
    const jug=g.joint(O,()=>{
      g.cyl(O,.286,.458,'#63bac9',14,.051);
      g.hoop([.306,0,0],.19,.054,dark,14,face);
      g.rod([-.24,-.114,0],[-.723,.099,0],.115,dark,8,.064);
      g.ball([-.721,.104,0],.078,gold);
    });
    const x=e=>2.84-1.681*sin(PI*clamp(e/4.24));
    actions.push((t,e)=>jug.pose([x(e),mix(.338,2.443,pulse(e,0,4.281,.834)),mix(1.967,.899,pulse(e,0,4.342,.831))],[0,0,.674*pulse(e,.395,3.841,.557)]));
    for(let i=0;i<5;i++){
      const water=g.joint(O,()=>g.paint(7,()=>g.ball(O,.061,'#68c9ee')));
      actions.push((t,e)=>{const u=(e*1.71+i*.214)%1;water.show=e>.9&&e<3.586;if(water.show)water.pose([x(e)-.613+.091*cos(t+i),2.082-.776*u,.866])});
    }
  }
  function postOffice(g,ctx){
    shelving(g,ctx,true);
    const {actions,dark}=ctx;
    stand(g,1.622,.893,2.773,.823,1.464);
    for(let k=0;k<3;k++)g.at([.831+.776*k,1.081,.853],.108*k,()=>{
      g.box(O,[.614,.545,.634],maple,.053);
      g.box(O,[.685,.081,.654],k%2?dark:coral,.025);
      g.box(O,[.076,.566,.667],k%2?dark:coral,.018);
      g.box([.13,.278,.131],[.232,.019,.207],white,.008);
    });
    const mail=g.joint(O,()=>g.paint(21,()=>{
      g.box(O,[.932,.642,.091],white,.033);
      for(const k of [-1,1])g.rod([.419*k,.267,.062],[0,-.083,.062],.021,wood);
      g.star([0,-.067,.078],.126,coral);
    }));
    actions.push((t,e)=>{
      const q=(e%4.734)/4.734;mail.pose([.568+1.983*q,1.557+1.473*sin(q*PI),.948-2.704*q],[-.48,.137,.282*cos(t*3)],.272+.728*sin(q*PI));
    });
  }
  // The idle sheet is already drawn seated. Rest its feet just ahead of the
  // cushion, with the backrest behind the cutout and a quilt across its lap.
  function tuckedIn(g,ctx){
    const {main,dark,rug,actions}=ctx;
    const x=-1.23,z=.75,trim=mixc(main,white,.41),night=mixc(dark,'#402655',.31);
    g.form([x,.13,z],-.082,1,()=>{
      for(const k of [-1,1])for(const l of [-1,1])g.rod([.86*k,.015,.61*l],[.79*k,.55,.54*l],.108,wood,10,.157);
      g.box([0,.53,0],[2.211,.572,1.638],night,.259);
      g.box([0,1.57,-.644],[2.261,2.371,.573],main,.275,[-.138,0,0]);
      g.box([0,1.781,-.38],[1.978,1.772,.324],trim,.156,[-.138,0,0]);
      g.box([0,.851,.113],[1.918,.345,1.41],trim,.163);
      for(const k of [-1,1]){
        g.box([k*1.06,.979,.04],[.424,.865,1.734],main,.204);
        g.box([k*1.06,1.342,.056],[.429,.206,1.711],trim,.099);
        g.ball([k*.967,1.907,-.472],[.288,.788,.309],main,2);
        g.cyl([k*1.069,.913,.91],.075,.03,honey,12,0,face);
      }
      g.box([-.179,2.11,-.102],[1.37,.817,.421],white,.209,[-.252,0,.172]);
    });
    // Little brass reading lamp on the left, with a warm milk-glass globe.
    g.at([-2.984,0,-.44],0,()=>{
      g.cyl([0,.147,0],.401,.128,wood,16,.04);
      g.cyl([0,1.148,0],.042,2.16,honey,10);
      g.paint(11,()=>g.ball([0,2.171,0],.217,'#ffdf8d',2));
      g.paint(11,()=>g.lathe([0,2.192,0],[[0,.491],[.049,.522],[.716,.286],[.738,.264],[.741,0]],'#ffd18c',18));
      g.hoop([0,2.202,0],.511,.031,maple,20);
      g.rod([.306,2.143,0],[.306,1.903,0],.009,honey);
      g.ball([.306,1.884,0],.059,gold,1);
    });
    const blanket=g.joint(O,()=>{
      const base=mixc(main,rug,.246);
      g.box([0,.153,0],[1.727,.219,.695],base,.109,[-.16,0,0]);
      g.box([0,-.073,.307],[1.717,.555,.154],base,.075,[.081,0,0]);
      g.box([0,.241,.151],[1.742,.118,.429],white,.056,[-.23,0,0]);
      for(let k=-3;k<=3;k++){
        g.box([k*.233,-.088,.391],[.024,.423,.024],trim,.009);
        g.star([k*.229,.012,.424],.071,k%2?white:gold,5,0,.037);
        g.ball([k*.23,-.365,.346],.063,white,1);
      }
    });
    // Three small rising Zs made of rounded strokes, also visible in reduced motion.
    const marks=Array.from({length:3},()=>g.joint(O,()=>g.paint(21,()=>{
      for(const pt of [[-.13,.123,0,.13,.123,0],[.13,.123,0,-.13,-.123,0],[-.13,-.123,0,.13,-.123,0]]){
        g.rod(pt.slice(0,3),pt.slice(3),.035,'#fff5cb',9,.035,true);
      }
    })));
    return (t,covered,calm)=>{
      const breath=calm?0:sin(t*1.551);
      blanket.show=covered>.035;
      if(blanket.show)blanket.pose([x-.046,1.495+breath*.013,2.103],[-.038,-.078,.018],[1,covered,1]);
      marks.forEach((q,i)=>{
        const u=calm?.23+i*.221:(t*.212+i/3)%1;
        q.pose([-.389+.602*u+.122*sin(u*6.28),2.689+u*1.39,1.537],[-.44,-.079,-.142+.236*u],
          (.578+u*.762)*(calm?1:smooth(u,0,.15)*(1-smooth(u,.843,1))));
        q.show=u>.014&&u<.987;
      });
      return [x-.056,.813+.019*breath,1.618];
    };
  }
  function make(g,a,sleep=false){
    const [habit,verb,icon,base,wall,dye,rug,ground,night]=rooms[a.kind];
    const extra=a.address>=6;
    const main=extra?mixc(base,a.roof,.78):base,wash=extra?mixc(wall,a.roof,.26):wall;
    const dark=extra?mixc(dye,a.tone,.55):dye,back=extra?mixc(ground,a.roof,.45):ground;
    const actions=[],isNight=sleep||a.kind==='stars';
    const ctx={a,actions,sleep,main,wash,dark,rug,back,night,isNight};
    backdrop(g,ctx);windowBay(g,ctx);flags(g,ctx);
    ({workshop,books:reading,stars:stargazing,whale:ocean,sun:florist,pine:postOffice})[a.kind](g,ctx);
    const rest=sleep?tuckedIn(g,ctx):null;
    const resident=People.figure(g,a);
    g.sunRadius=8.4;
    function tick(tm,e,w,h,calm,covered=0){
      if(sleep){
        const t=calm?1:tm;
        for(const animate of actions)animate(2.298,19.7);
        const pos=rest(t,covered,calm);
        resident.tick(t,{mode:'sleep',pos,yaw:0,size:1,distance:0,speed:0},0,calm);
        const portrait=w/h<.91;
        return new Camera(w,h,[portrait?-.78:-.17,portrait?1.66:1.32,.128],max(portrait?6.24:9.76,w/h*7.143),-.116,.47);
      }
      const t=calm&&e>5?1.213:tm+(extra?a.address*.391:0);
      const bounce=calm?0:pulse(e,0,.731,.331);
      const mode=e<.769?'done':(a.kind==='books'||a.kind==='workshop')&&t%6.74<4.365?'work':'idle';
      resident.tick(t,{mode,pos:[-.801+.062*sin(t*1.25),.189,1.01],yaw:.716,size:1.386,distance:0,speed:0},bounce,calm);
      for(const animate of actions)animate(t,e);
      const aspect=w/h,portrait=aspect<.985;
      const span=max(10.453,aspect*(h<500?9.816:8.953));
      return new Camera(w,h,[0,portrait?1.495:1.046,-.061],span,-.116,.586);
    }
    return {tick,habit,verb,icon,night:sleep?.39:night};
  }
  return {make};
})();

export {Interiors};
