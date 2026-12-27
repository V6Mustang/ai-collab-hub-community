import {M} from './math.mjs';
import {Mesh} from './mesh.mjs';
import {TownStory} from './story.mjs';
import {Terrain} from './terrain.mjs';
const Homes=(()=>{

  const {PI,TAU,mix,add,mul,sub,lerp,rng,clamp,smooth}=M,{cos,sin,hypot}=Math;
  const {tint,mixc}=Mesh;
  const O=[0,0,0],gold='#f9b949',butter='#ffda76',white='#fff4d5',cream='#ffdf9f',stone='#eaba88',stain='#975334',wood='#bd7743',choc='#764333',iron='#3a5763';
  const colorways={
    workshop:['#2ca494','#166f70','#95e4c4','#fff3d4','#276561'],
    books:['#e96539','#963e2c','#ffb969','#ffd598','#813d28'],
    stars:['#8171d4','#514799','#c5acf3','#fae6c9','#5a498c'],
    whale:['#388bdd','#255994','#92daef','#fff4d7','#285688'],
    sun:['#e89a3d','#ad6036','#ffe29c','#ffeabc','#9f582c'],
    pine:['#71a750','#3f704c','#cce88e','#ffe6bd','#326558']
  };
  const front=[PI/2,0,0];
  function windowGlass(g,fn,animate){
    const light=g.joint(O,0,()=>g.paint(3,fn));
    if(animate)animate.push((tm,s)=>{light.light=s.mode==='work'||s.mode==='review'?.82:s.mode==='waiting'?.45+.36*Math.sin(tm*2):0});
  }
  function porthole(g,x,y,z,r,trim,animate,bar=true){
    g.at([x,y,z],()=>{
      g.cyl(O,r,.128,trim,20,.023,front);
      g.hoop([0,0,.075],r*.815,.033,white,18,front);
      windowGlass(g,()=>g.cyl([0,0,.073],r*.748,.05,'#8cdce0',18,.013,front),animate);
      if(bar){
        g.box([0,0,.104],[r*.16,r*1.52,.042],white,.012);
        g.box([0,0,.107],[r*1.52,r*.136,.044],white,.014);
      }
    });
  }
  function windowFrame(g,x,y,z,w,h,paint,animate,planter=false,shutter=false){
    const [base,dark,lite,,frame]=paint;
    g.at([x,y,z],()=>{
      g.arch(O,w+.153,h+.076,.123,frame);
      g.arch([0,.046,.051],w+.05,h-.016,.082,white);
      windowGlass(g,()=>g.arch([0,.098,.085],w-.052,h-.119,.052,'#83ccd2'),animate);
      g.box([0,h*.498,.137],[.065,h-.02,.064],white,.014);
      g.box([0,h*.536,.142],[w+.036,.065,.071],white,.014);
      g.box([0,.004,.068],[w+.259,.109,.259],dark,.018);
      if(shutter){
        for(const k of [-1,1]){
          g.box([k*(w*.5+.168),.434,.044],[.215,.794,.142],base,.026);
          for(let j=0;j<4;j++)g.box([k*(w*.5+.168),.214+.143*j,.128],[.192,.052,.051],lite,.014,[.23,0,0]);
        }
      }
      if(planter){
        g.box([0,-.015,.149],[w+.27,.247,.31],wood,.038);
        g.box([0,.067,.152],[w+.338,.069,.37],stone,.014);
        for(let j=0;j<5;j++){
          const v=(j-2)*w*.215;
          g.ball([v,.132,.172],[.143,.121,.126],j%2?'#5eac5a':'#79ba55',0,.5);
          Terrain.flower(g,[v,.113+.053*(j%2),.266],.786,j%2?white:'#ff956e',false);
        }
      }
    });
  }
  function fixture(g,p,scale=1){
    g.form(p,0,scale,()=>{
      g.box([0,.066,0],[.152,.358,.106],iron,.025);
      g.box([0,.218,.124],[.063,.066,.295],iron,.017);
      g.rod([0,.243,.202],[0,.144,.202],.026,gold,6);
      g.lathe([0,0,.201],[[.036,.136],[.073,.157],[.154,.05]],iron,8);
      g.paint(4,()=>g.ball([0,-.063,.20],[.11,.149,.11],butter,1));
      g.cyl([0,-.189,.2],.078,.063,iron,9,.011);
    });
  }
  function doorway(g,paint,actions,kind){
    const [base,dark,lite,,frame]=paint;
    g.at([0,.169,1.455],()=>{
      g.arch(O,1.277,1.827,.205,frame);
      g.arch([0,.02,.065],1.152,1.734,.169,white);
      g.arch([0,.027,.114],1.02,1.677,.112,'#654338');
      const door=g.joint([-.495,.022,.169],0,()=>{
        g.at([.495,0,.011],()=>{
          g.arch(O,1.002,1.651,.098,dark);
          g.arch([0,.049,.037],.917,1.534,.072,base);
          for(let i=-2;i<=2;i++)g.box([.173*i,.488,.077],[.146,.779,.028],i%2?tint(base,1.104):base,.009);
          porthole(g,0,1.198,.073,.234,kind==='whale'?gold:white,null,true);
          g.box([0,.688,.081],[.359,.092,.052],frame,.023);
          g.box([0,.696,.113],[.293,.039,.024],gold,.005);
          g.ball([.322,.569,.118],.067,gold,1);
          g.box([0,.113,.086],[.893,.097,.049],tint(base,.836),.023);
        });
      });
      // Keep the outer corner behind the resident standing on the threshold.
      actions.push((tm,s)=>door.pose(door.home,-.392*s.door));
      for(let i=0;i<2;i++)g.box([0,-.044-i*.084,.188+i*.184],[1.493+i*.107,.095,.337],i?'#e5ad77':'#fed398',.034);
      fixture(g,[.717,1.287,.046],.839);
    });
  }
  function chimney(g,p,c,actions,s=.84){
    g.form(p,0,s,()=>{
      g.box([0,.54,0],[.524,1.175,.543],c,.042);
      g.box([0,1.091,0],[.603,.161,.619],white,.029);
      g.box([0,1.223,0],[.683,.159,.679],stain,.027);
      g.box([0,1.305,0],[.461,.028,.452],'#694946');
      for(let i=0;i<3;i++)g.box([i%2?.097:-.123,.38+i*.261,.267],[.212,.093,.034],tint(c,.82),.011);
      for(let k=0;k<4;k++){
        const j=g.joint([0,1.43,0],()=>g.paint(16,()=>g.ball(O,[.214,.202,.186],'#fff4d9',1,.58)));
        actions.push((tm,a)=>{
          if(a.a?.lot.i>=4){j.show=false;return}
          const u=(tm*(a.mode==='work'?.393:.221)+k*.25+.15)%1,sz=sin(u*PI)*(.89+u*.524);
          j.pose([u*u*.838+.062*sin(tm*2+3*u),1.38+u*1.898,.041*cos(u*5)],u*4,sz);
        });
      }
    });
  }


  function shell(g,paint,kind,animate){
    const [base,dark,lite,plaster,frame]=paint;
    g.box([0,.153,0],[3.794,.31,3.126],stone,.102);
    g.box([0,.343,0],[3.711,.204,3.031],cream,.05);
    g.box([0,1.304,0],[3.617,2.135,2.899],plaster,.117);
    g.box([0,2.272,0],[3.762,.191,3.053],frame,.054);
    for(const k of [-1,1]){
      for(const h of [-1,1]){
        g.box([k*1.736,1.302,h*1.346],[.174,2.073,.206],kind==='books'?wood:lite,.036);
        for(let i=0;i<3;i++)g.box([k*1.697,i*.244+.269,h*1.369],[i%2?.352:.274,.203,.23],i%2?stone:cream,.033);
      }
      g.at([k*1.793,0,0],k*PI/2,()=>{
        if(kind==='whale'){
          for(const x of [-.612,.612])porthole(g,x,1.308,.055,.474,dark,animate);
          g.box([0,.614,.039],[2.848,.16,.115],base,.03);
        }else{
          windowFrame(g,0,.756,.034,.886,1.245,paint,animate,true,true);
          if(kind==='books'&&k===-1)bookshelf(g);
        }
      });
      windowFrame(g,k*1.193,1.018,1.449,.589,.916,paint,animate,true);
      for(let i=0;i<3;i++)g.box([k*(.936+.293*i),.493,1.45],[.244,.14,.135],i%2?stone:'#e9b879',.024);
    }
    g.at([0,0,-1.438],PI,()=>{
      for(const x of [-.796,.796])windowFrame(g,x,.81,.014,.842,1.226,paint,animate,true,false);
    });
    doorway(g,paint,animate,kind);
  }
  function roof(g,paint,kind){
    const [base,dark,lite,plaster,trim]=paint;
    const steep=kind==='whale'?1.22:kind==='workshop'?1.52:1.42;
    const h=2.27,peak=h+steep;
    const outline=[[-1.816,-.115],[-1.816,.219],[-.515,steep*.887],[0,steep],[.515,steep*.887],[1.816,.219],[1.816,-.115]];
    g.plaque([0,h,0],outline,2.934,plaster);
    for(const side of [-1,1]){
      // Curved eaves, timber trim and overlapping courses of rounded pantiles.
      const path=[[0,peak+.119],[.337,peak+.076],[1.652,h+.337],[2.051,h+.137],[2.19,h+.128]];
      for(let j=0;j<path.length-1;j++){
        const a=path[j],b=path[j+1],dx=b[0]-a[0],dy=b[1]-a[1],q=Math.atan2(dy,dx);
        const pos=[side*(a[0]+b[0])*.5,(a[1]+b[1])*.5,0];
        g.at(pos,[0,0,side*q],()=>{
          g.box(O,[hypot(dx,dy)+.096,.222,3.732],dark,.041);
          g.box([0,.082,0],[hypot(dx,dy)+.061,.151,3.768],base,.035);
          for(const d of [-1,1]){
            g.box([0,-.022,1.883*d],[hypot(dx,dy)+.111,.183,.158],kind==='books'?cream:white,.042);
            g.box([0,.078,1.896*d],[hypot(dx,dy)+.098,.108,.169],lite,.024);
          }
        });
      }
      const tiles=kind==='workshop'?8:10;
      for(let i=0;i<tiles;i++){
        const v=-1.819+3.638*(i+.5)/tiles;
        for(let k=0;k<4;k++){
          const a=mix(.184,1.778,k/4),b=mix(.184,1.778,(k+1)/4);
          const dh=x=>peak+.076-(x-.337)*(steep-.261)/1.315;
          const y0=dh(a),y1=dh(b),rot=side*Math.atan2(y1-y0,b-a);
          const size=3.652/tiles;
          const shade=tint(base,[1.023,.951,1.054,1.0,1.006][(i+k*3)%5]);
          g.box([side*(a+b)/2,(y0+y1)/2+.182,v],[hypot(b-a,y1-y0)+.113,.171,size+.007],shade,.056,[0,0,rot]);
        }
        const c=tint(base,1.012+(i%2)*.03);
        g.cyl([side*1.968,h+.364,v],.119,.551,c,8,.038,[0,0,PI/2-side*.35],.89);
      }
      g.box([side*2.087,h+.038,0],[.214,.162,3.688],trim,.032);
      for(const z of [-1.218,.0,1.19])g.beam([side*1.77,h-.412,z],[side*2.059,h+.086,z],.121,wood,.121,.02);
    }
    g.cyl([0,peak+.318,0],.182,3.978,dark,12,.056,front);
    for(let i=0;i<8;i++)g.cyl([0,peak+.326,-1.693+i*.489],.196,.474,i%2?lite:mixc(lite,base,.39),10,.041,front);
    for(const k of [-1,1]){
      g.ball([0,peak+.336,k*1.973],.128,gold,1);
      g.beam([0,h,k*1.48],[0,peak+.096,k*1.48],.097,trim,.09);
    }
    return peak;
  }
  function canopy(g,paint,actions){
    const [base,dark,lite]=paint;
    for(let k=0;k<9;k++){
      const x=(k-4)*.394,c=k%2?white:lite;
      g.box([x,2.195,1.718],[.403,.119,.611],c,.032,[.354,0,0]);
      g.ball([x,2.044,1.951],[.207,.152,.081],c,1,.89);
    }
    for(const x of [-1.66,1.66])g.beam([x,1.777,1.441],[x,2.077,1.944],.059,wood,.069,.012);
  }
  function bookshelf(g){
    g.at([0,.196,.35],()=>{
      g.box(O,[1.855,.213,.49],brownColor(),.025);
      for(const u of [-1,1])g.box([.914*u,.335,0],[.093,.792,.43],wood,.022);
      g.box([0,.706,0],[1.972,.112,.487],stain,.026);
      for(let j=0;j<10;j++){
        const color=['#ab4f3b','#669993','#f5b956','#95bba5','#e68755'][j%5];
        const h=.396+(j%4)*.041;
        g.box([-.756+j*.167,.109+h/2,0],[.161,h,.312],color,.023);
        g.box([-.756+j*.167,.215,.16],[.133,.039,.018],cream);
      }
    });
  }
  function brownColor(){return '#975f36'}
  function book(g,x,y,z,s=1){
    g.form([x,y,z],0,s,()=>{
      for(const k of [-1,1])g.at([.242*k,0,0],[0,.246*k,.12*k],()=>{
        g.box([0,0,-.048],[.54,.655,.112],stain,.052);
        g.box([0,0,.028],[.472,.576,.097],white,.036);
        for(let i=0;i<3;i++)g.box([0,.099-i*.109,.087],[.29-i*.034,.026,.022],wood,.011);
      });
      g.box([0,-.153,.136],[.074,.42,.051],'#e85742',.015);
    });
  }


  function workshop(g,paint,h,actions){
    const [base,dark,lite]=paint;
    // Segmented dragon horns flank a brass workshop clock.
    g.at([0,h-.452,1.739],()=>{
      g.cyl(O,.605,.433,dark,24,.043,front);
      g.hoop([0,0,.218],.511,.079,gold,24,front);
      g.cyl([0,0,.204],.493,.086,white,22,.017,front);
      for(let i=0;i<12;i++)g.at([0,0,.272],[0,0,i*PI/6],()=>g.box([0,.39,0],[.032,i%3?.061:.113,.027],dark,.008));
      const hand=g.joint([0,0,.294],()=>g.box([0,.148,0],[.044,.343,.048],dark,.014));
      g.box([.093,.061,.296],[.223,.064,.053],dark,.017,[0,0,.57]);
      g.ball([0,0,.334],.071,gold,1);
      actions.push(tm=>hand.pose(hand.home,[0,0,1.258-tm*.039]));
      for(const k of [-1,1]){
        const p=[[.439*k,.316,-.126],[.683*k,.485,-.118],[.785*k,.731,-.095],[.811*k,.934,-.118],[.714*k,1.121,-.093],[.573*k,1.26,-.066]];
        g.tube(p,[.19,.203,.186,.142,.074,.012],white,10);
        g.rod(p[1],lerp(p[1],p[2],.263),.217,gold,12,.206,true);
      }
    });
    g.at([-1.122,3.34,-.371],[0,0,.683],()=>{
      g.box([0,0,0],[1.051,.155,1.444],white,.054);
      for(let i=0;i<2;i++)for(let j=0;j<3;j++)g.box([.478*i-.24,.075,.443*j-.447],[.45,.062,.411],i%2?'#58aec0':'#47999e',.023);
      g.box([-.289,.111,.032],[.115,.019,1.242],'#94dce3',.006);
    });
    g.at([.979,h-.004,-.91],()=>{
      g.cyl(O,.387,1.231,base,14,.038);
      g.cyl([0,.614,0],.416,.158,gold,16,.029);
      g.lathe(O,[[.65,.466],[.78,.465],[1.095,.129],[1.132,.055]],dark,12,.53);
      g.rod([0,1.1,0],[0,1.483,0],.039,gold,8);
      g.plaque([.221,1.345,0],[[-.211,.105],[.248,.078],[.164,-.034],[.255,-.142],[-.211,-.081]],.047,'#f47c4b');
    });
    chimney(g,[-1.135,3.127,.996],cream,actions,.679);
  }
  function library(g,paint,h,actions){
    canopy(g,[paint[0],paint[1],'#ed7d43'],actions);
    g.at([0,2.945,1.851],()=>{
      g.cyl([0,0,-.132],.707,.363,'#884333',24,.061,front);
      g.hoop([0,0,.073],.61,.062,gold,22,front);book(g,0,.025,.118,.909);
    });
    chimney(g,[-1.021,h-.537,-.936],'#c57344',actions,1.057);
    // Projecting dormer facing the square.
    g.at([-1.327,3.008,-.27],-PI*.5,()=>{
      g.box([0,0,-.276],[.936,.786,1.053],cream,.078);
      g.plaque([0,.324,-.272],[[-.477,0],[.477,0],[0,.425]],1.023,cream);
      for(const k of [-1,1])g.box([k*.29,.531,-.214],[.849,.145,1.323],paint[1],.037,[0,0,-k*.657]);
      porthole(g,0,.035,.258,.317,paint[1],actions);
    });
    for(const u of [-1,1]){
      g.at([u*1.586,.032,1.877],-.388*u,()=>{
        g.cyl([0,.183,0],.216,.339,wood,9,.031);
        g.cyl([0,.314,0],.243,.073,gold,9,.014);
        for(let i=0;i<4;i++){
          const p=[(i%2?1:-1)*.122,.72+.131*i,(i%3-1)*.113];
          g.rod([0,.333,0],p,.021,'#589755',6);
          Terrain.flower(g,p,i%2?1.15:1.33,i%2?'#ffb82e':'#fff2bc',false);
        }
      });
    }
  }
  function observatory(g,paint,actions){
    const [base,dark,lite,plaster]=paint;
    g.lathe(O,[[2.168,0],[2.168,2.146],[2.281,2.185],[2.376,2.144],[2.557,1.884],[2.687,1.66],[2.707,0]],dark,24,.354);
    g.hoop([0,2.302,0],2.176,.059,gold,32);
    g.hoop([0,2.483,0],1.973,.044,lite,32);
    g.cyl([0,2.779,0],1.596,.414,lite,28,.045);
    for(let i=0;i<18;i++){
      g.at(O,i*TAU/18,()=>{
        g.paint(3,()=>g.arch([0,2.654,1.593],.197,.27,.049,'#687cb6',0,7));
      });
    }
    g.cyl([0,2.993,0],1.739,.196,dark,26,.038);g.hoop([0,3.044,0],1.686,.068,gold,32);
    const dome=[[3.041,1.571],[3.343,1.532],[3.693,1.367],[3.979,1.081],[4.174,.738],[4.309,.341],[4.333,.009]];
    g.lathe(O,dome,base,24,.465);
    for(let i=0;i<10;i++){
      const a=i*TAU/10;
      g.tube(dome.map(([y,r])=>[sin(a)*r,y,cos(a)*r]),.035,i%2?lite:'#d4a0ff',6);
    }
    for(const k of [-1,1]){
      g.at([k*1.32,3.751,-.047],[0,0,-k*.187],()=>{
        g.plaque(O,[[-.414,-.297],[.431,-.332],[k*.183,.611]],.386,dark);
        g.plaque([0,0,.201],[[-.321,-.252],[.337,-.279],[k*.158,.446]],.071,'#f0adcf');
      });
    }
    g.cyl([0,4.332,0],.301,.176,dark,14,.038);g.rod([0,4.381,0],[0,4.794,0],.049,gold);
    const moon=[[.251,.356],[-.072,.39],[-.301,.292],[-.406,.083],[-.379,-.159],[-.164,-.36],[.093,-.381],[.351,-.229]];
    g.tube(moon.map(([x,y])=>[x,4.994+y,0]),[.016,.078,.113,.137,.136,.099,.08,.013],butter,8);
    g.paint(4,()=>g.star([.164,5.038,.03],.199,butter,4));
    const turret=g.joint([0,3.651,.204],0,()=>{
      g.at(O,[-.36,0,0],()=>{
        for(const [z,len,r,col] of [[.943,1.57,.202,dark],[1.56,1.152,.259,'#4d427e'],[2.167,.695,.355,'#63559c'],[2.475,.217,.443,gold],[1.819,.15,.354,gold],[1.207,.13,.298,gold],[.957,.074,.309,butter]]){
          g.cyl([0,0,z],r,len,col,18,.039,front,.727);
        }
        g.cyl([0,0,2.589],.351,.059,'#303b66',20,.017,front);
        g.paint(6,()=>g.ball([0,0,2.632],[.266,.266,.113],'#74d9ec',2));
        g.ball([-.095,.13,2.731],.049,white);
      });
    });
    actions.push(tm=>turret.pose(turret.home,.936+sin(tm*.323)*.242));
    g.at([0,2.35,1.89],()=>{
      g.plaque([0,0,-.104],[[-.902,-.179],[.9,-.179],[.607,.23],[0,.542],[-.61,.23]],.34,dark);
      for(const k of [-1,1])g.box([.459*k,.193,-.027],[1.187,.162,.553],lite,.046,[0,0,-k*.59]);
      g.paint(4,()=>g.star([0,.047,.196],.287,gold,4,0,.129,.39));
    });
    for(const k of [-1,1])g.star([k*1.201,.575,1.57],.131,gold,4);
  }


  function fluke(g,p,s,c,rot=0){
    g.form(p,rot,s,()=>{
      g.tube([[0,0,0],[0,.391,.04],[-.073,.743,.041],[0,.965,.023]],[.319,.26,.198,.146],c,11);
      for(const k of [-1,1]){
        const v=[[0,.941,0],[k*.227,1.057,0],[k*.53,1.169,-.039],[k*.798,1.233,-.08],[k*1.056,1.45,-.123]];
        g.form(O,0,[1,1,.56],()=>g.tube(v,[.103,.249,.233,.153,.017],c,10));
      }
    });
  }
  function wharf(g,paint,h,actions){
    const [base,dark,lite]=paint;
    g.at([0,h-.447,1.823],()=>{
      g.cyl([0,0,-.083],.615,.391,dark,22,.068,front);
      porthole(g,0,0,.136,.441,white,actions,false);
      for(let i=0;i<8;i++)g.hoop([0,0,.261],.467,.108,i%2?'#ef6543':white,5,front,8,TAU*i/8,TAU*(i+1)/8+.004);
    });
    fluke(g,[0,h+.17,-.224],.892,dark,.794);
    for(const k of [-1,1]){
      g.cyl([k*1.844,2.161,0],.115,3.175,white,10,.029,front);
      g.at([k*1.643,.21,1.862],-.33*k,()=>{
        g.lathe(O,[[0,.275],[.11,.298],[.56,.292],[.649,.252],[.652,0]],wood,11,.08);
        for(const y of [.102,.528])g.cyl([0,y,0],.31,.06,iron,12,.009);
        if(k===1)g.hoop([0,.737,.068],.236,.071,'#fc734d',14,[1,.32,0]);
        else g.ball([0,.786,0],[.239,.176,.23],'#9bd6e1',1,.77);
      });
      for(let j=0;j<3;j++){
        g.at([k*(1.625-j*.026),2.434+j*.19,-.69+j*.341],0,()=>g.ball([0,0,0],.116+j*.031,'#d4f4fc',1,.91));
      }
    }
    chimney(g,[-.893,h-.35,.91],lite,actions,.84);
    g.at([1.742,.818,-.015],PI/2,()=>{
      g.box([0,-.105,.233],[.248,.787,.11],white,.041);
      g.rod([-.372,.104,.324],[.372,.104,.324],.041,white,8);
      g.hoop([0,.343,.348],.093,.041,white,12,front);
      g.tube([[-.43,-.247,.34],[-.349,-.374,.34],[0,-.484,.34],[.349,-.374,.34],[.43,-.247,.34]],.052,white,7);
    });
  }
  function extras(g,a,h,paint,actions){
    canopy(g,paint,actions);
    chimney(g,[-.94,h-.512,-.75],stone,actions);
    if(a.kind==='sun'){
      g.at([0,h-.448,1.888],[PI*.134,0,0],()=>{
        for(let i=0;i<10;i++)g.at(O,[0,0,TAU*i/10],()=>g.ball([0,.429,0],[.167,.269,.082],butter,1));
        g.cyl([0,0,.119],.342,.182,stain,14,.042,front);
      });
    }else{
      g.at([0,h-.452,1.914],0,()=>{
        g.box(O,[1.059,.705,.164],white,.072);
        for(const k of [-1,1])g.rod([.453*k,.273,.091],[0,-.092,.091],.029,wood,8);
        g.ball([0,-.108,.106],.104,'#f47e47');
      });
    }
  }
  function one(g,a,actions){
    const colors=colorways[a.kind];
    const paint=a.address>=4?[a.roof,a.tone,mixc(a.roof,white,.58),colors[3],colors[4]]:colors;
    shell(g,paint,a.kind,actions);
    if(a.kind==='stars')observatory(g,paint,actions);
    else{
      const h=roof(g,paint,a.kind);
      if(a.kind==='workshop')workshop(g,paint,h,actions);
      else if(a.kind==='books')library(g,paint,h,actions);
      else if(a.kind==='whale')wharf(g,paint,h,actions);
      else extras(g,a,h,paint,actions);
      g.at([0,0,-1.485],PI,()=>porthole(g,0,2.943,0,.411,paint[1],actions));
    }
    for(const k of [-1,1]){
      const p=[k*1.73,.024,1.291];
      const R=M.rng((a.index+3)*908+k);
      Terrain.bush(g,R,p[0]+k*.251,p[2],.63+.319*R());
    }
    const x=a.lot.pos[0]<0?-.997:1.015;
    g.at([x,0,2.039],.22,()=>{
      g.box([0,.377,0],[.098,.759,.118],wood,.023);
      g.box([0,.707,0],[.492,.436,.343],paint[1],.081);
      g.box([0,.712,.158],[.347,.296,.063],paint[0],.032);
      g.box([0,.749,.202],[.213,.049,.03],white,.014);
      g.box([.274,.889,.019],[.047,.32,.043],brownColor(),.012);
      g.box([.331,1.003,.019],[.144,.097,.061],'#ee7148',.009);
    });
  }
  function cottage(g,a){
    const actions=[];
    g.form(a.lot.pos,a.lot.yaw,a.lot.scale,()=>one(g,a,actions));
    return (tm,s)=>{for(const f of actions)f(tm,s)};
  }
  function lineup(g){
    const actions=[];
    g.paint(1,()=>g.box([0,-.153,0],[64,.306,36],'#add87f'));
    TownStory.catalog.slice(0,4).forEach((a,i)=>g.form([(i-1.5)*5.39,0,0],i%2?-.51:.51,.959,()=>one(g,a,actions)));
    return t=>{for(const f of actions)f(t,{mode:'idle',door:0})};
  }
  return {one,cottage,lineup,fluke,book};

})();

export {Homes};
