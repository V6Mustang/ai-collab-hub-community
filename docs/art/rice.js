(() => {
 'use strict';
 // The facial base and prop artwork are clean, complete production plates.
 // No replacement skin patches are painted at any point in the animation.
 const urls={art:'/rice-a3.png',base:'/rice-a3-base.png',trim:'/rice-a3-trim.png',book:'/rice-book.png'};
 const frames={baseHead:[578,434,1180],left:[403,655,277],right:[752,655,277],lash:[578,661,631],smile:[578,658,634],wink:[412,658,266],lip:[580,754,149],happy:[580,754,145],sleep:[580,755,118],glints:[578,666,495]};
 const props={base:[578,681,1362],hair:[314,120,416],tail:[1009,1052,356],rest:[570,1040,647],desk:[577,1032,753],pen:[762,1008,303]};
 const parts=Object.freeze({baseHead:'无眼口头模',left:'左眼',right:'右眼',lash:'闭眼',smile:'笑眼',wink:'单眼眨眼',lip:'猫嘴微笑',happy:'开心张嘴',sleep:'熟睡嘴型',glints:'星星眼',base:'无道具底模',hair:'呆毛',tail:'鲸尾',rest:'白米饭与双手',desk:'手帐与金笔',pen:'右手与钢笔'});
 let serial=0;
 const wrap=(cl,html,attr='')=>'<g class="'+cl+'" '+attr+'>'+html+'</g>';
 const fill=(d,c,attrs='')=>'<path d="'+d+'" fill="'+c+'" '+attrs+'/>';
 const line=(d,c,w)=>fill(d,'none','stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"');
 const dot=(x,y,r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>';
 const star=(x,y,r,c)=>'<g transform="translate('+x+' '+y+') scale('+r+')">'+fill('M0 -1Q.14 -.14 .89 0Q.14 .14 0 1Q-.14 .14 -.89 0Q-.14 -.14 0 -1',c)+'</g>';
 const svg=(content,view,size='')=>'<svg xmlns="http://www.w3.org/2000/svg" class="rice-figure '+(view==='0 0 156 184'?'rice-live':'rice-static')+'" viewBox="'+view+'" '+size+' fill="none" aria-hidden="true">'+content+'</svg>';
 const img=(src,w,h)=>'<image href="'+src+'" x="0" y="0" width="'+w+'" height="'+h+'" preserveAspectRatio="none"/>';
 function paint(uid,key,live=false){
  const id='rice-'+(++serial)+'-'+String(uid||'a').replace(/[^a-zA-Z0-9-]/g,'')+'-';
  const drawn=new Set(),defs=[];
  const gradient=(name,stops)=>{
   defs.push('<linearGradient id="'+id+name+'" x1="0" x2="0" y1="0" y2="1">'+stops.map((c,i)=>'<stop offset="'+i/(stops.length-1)+'" stop-color="'+c+'"/>').join('')+'</linearGradient>');
   return 'url(#'+id+name+')'
  };
  function plate(name){
   if(!drawn.has(name)){
    drawn.add(name);
    const [w,h]=name==='book'?[1774,887]:name==='trim'?[1087,1446]:[1155,1362];
    defs.push('<g id="'+id+name+'">'+img(urls[name],w,h)+'</g>')
   }
   return '<use href="#'+id+name+'"/>';
  }
  function cut(d,html,inverse=false){
   const mask=id+'shape'+defs.length;
   defs.push('<clipPath id="'+mask+'"><path clip-rule="evenodd" d="'+(inverse?'M-10 -10H1850V1440H-10Z ':'')+d+'"/></clipPath>');
   return '<g clip-path="url(#'+mask+')">'+html+'</g>'
  }
  const part=(name,html)=>wrap('br-'+name,html,'data-piece="'+name+'"');
  const band=gradient('lashes',['#28213e','#3b2b49','#572e47']);
  // Track the blue irises inside the two stationary, round-tipped lash lines.
  // Each aperture draws the iris from the sheet, without moving the surrounding hair.
  const apertures=[
   ['M286 598C285 558 444 528 487 556Q510 572 489 590C535 635 531 710 491 738Q457 769 401 760Q384 755 362 743L355 742C331 732 312 707 304 686Q291 652 304 616Q287 616 286 598Z',
    'M332 607Q412 560 486 592C534 637 531 716 481 745Q429 780 367 741C316 725 305 648 332 607Z',
    'M334 656C336 597 382 563 427 563C489 563 523 610 521 667C520 722 481 762 426 762C376 762 330 724 334 656Z'],
   ['M869 598C870 558 711 528 668 556Q647 572 671 590C632 624 628 705 667 738Q698 769 754 760Q771 755 793 743L800 742C825 732 844 707 852 686Q865 652 851 616Q868 616 869 598Z',
    'M824 607Q744 560 670 592C621 637 627 716 675 745Q727 780 789 741C842 725 850 648 824 607Z',
    'M641 657C643 598 685 563 730 563C791 563 827 610 825 667C824 722 784 762 730 762C677 762 639 724 641 657Z']
  ];
  // Work in sRGB on the iris alone. The lash ink, white glints and outfit
  // keep their own values, even in standalone layer exports.
  function irisLayer(i,src){
   if(!drawn.has('irisTone')){
    drawn.add('irisTone');
    defs.push('<filter id="'+id+'irisTone" color-interpolation-filters="sRGB" filterUnits="userSpaceOnUse" x="310" y="540" width="540" height="246">'+
     '<feColorMatrix type="saturate" values=".56"/><feComponentTransfer>'+
     '<feFuncR type="table" tableValues=".01 .35 .64 .875 1"/><feFuncG type="table" tableValues=".01 .34 .63 .866 1"/>'+
     '<feFuncB type="table" tableValues=".01 .35 .64 .875 1"/></feComponentTransfer></filter>');
   }
   return cut(apertures[i][2],'<g filter="url(#'+id+'irisTone)">'+src+'</g>')
  }
  const openLash=i=>fill('M281 582Q279 561 301 557C343 549 429 538 478 541Q500 542 501 564Q502 585 481 586C419 586 358 594 305 603Q282 607 281 582Z','#291c41',i?'transform="translate(1155 0) scale(-1 1)"':'');
  function eye(i){
   const [d,aperture]=apertures[i],src=plate('art');
   const clear=fill(aperture,'#fff8fa'),iris=irisLayer(i,src);
   return part(i?'right':'left',cut(d,src+iris)+(live?cut(aperture,clear+wrap('br-gaze',iris)):'')+openLash(i))
  }
  const close='M318 637Q339 649 359 649C409 669 476 666 513 651Q522 648 520 658C472 697 375 685 342 661L321 661L333 655Q321 649 318 637Z';
  const joyous='M317 663Q332 671 346 652C390 592 478 600 514 658Q517 667 508 665C463 622 396 620 351 673Q331 681 320 671L332 669Q320 669 317 663Z';
  const squint='M315 624Q331 633 357 631Q430 625 505 655Q521 665 511 669Q439 664 376 688Q364 689 370 679Q392 662 453 655Q400 641 341 652Q320 652 315 646L329 642Q316 636 315 624Z';
  const pair=d=>fill(d,band)+fill(d,band,'transform="translate(1155 0) scale(-1 1)"');
  const grin=fill('M539 718Q555 726 587 717Q619 729 635 718Q625 773 587 773Q549 773 539 718Z','#72344e')+
   fill('M554 749Q585 729 619 748Q587 783 554 749Z','#ff95a4')+fill('M610 725L623 724L619 736Z','#fff');
  const twinkles=[426,731].map(x=>star(x,665,63,'#db993d')+star(x,665,54,'#ffe292')+star(x,665,37,'#fffff8')+star(x+41,694,12,'#fff')).join('');
  const pieces={
   left:()=>eye(0),right:()=>eye(1),lash:()=>part('lash',pair(close)),smile:()=>part('smile',pair(joyous)),
   wink:()=>part('wink',fill(squint,band)),glints:()=>part('glints',twinkles),
   lip:()=>part('lip',line('M538 746C543 763 564 770 581 753C600 770 623 761 623 743','#80304a',7.5)),
   happy:()=>part('happy',wrap('br-grin',grin,'transform="translate(-6 13)"')),
   sleep:()=>part('sleep','<ellipse cx="580" cy="754" rx="13" ry="10" fill="#ec9a9b" stroke="#864459" stroke-width="5"/>')
  };
  const append=keys=>keys.map(k=>pieces[k]()).join('');
  const face=()=>wrap('br-face',wrap('br-open',append(['left','right']))+append(['lip'])+
   (live?append(['lash','smile','wink','glints','happy','sleep'])+wrap('br-shy',
   '<ellipse cx="424" cy="784" rx="62" ry="25" fill="#fa8890" opacity=".22"/><ellipse cx="719" cy="784" rx="62" ry="25" fill="#fa8890" opacity=".22"/>'):''));
  // All coordinates below are registered to the original 1155 × 1362 illustration.
  const tuft='M109 0H521V88L504 110L502 157Q487 110 458 91Q369 35 266 86Q125 143 '+(live?'225 246':'221 243')+'H109Z';
  const fin='M918 901C888 939 897 1005 967 1045Q940 1096 875 1115L931 1190L958 1200Q1035 1119 1027 1059C1106 1058 1159 982 1136 928Q1120 945 1077 939Q1034 938 1014 963Q1007 925 966 919L930 902Z';
  const jaw='M794 806C746 839 670 859 579 860C474 858 390 839 345 796';
  const head='M0 0H1155V740L1090 719Q1050 738 1025 730Q988 759 953 736L928 738Q869 814 '+jaw.slice(1)+'Q281 798 221 744L193 741Q155 763 124 734Q91 740 63 720L0 741Z';
  const lower='M0 816L100 733L250 694L375 752L536 824L696 783L861 734L980 710L1053 735L1155 822V1380H0Z';
  // Only the two panels below the ear fins come from the shorter hairstyle.
  // The face, front locks, cuffs, meal, and moving fluke stay registered to A3.
  const sides='M0 757L111 732L194 727L245 769L265 793Q245 899 328 909Q316 938 302 954Q268 982 270 1029L268 1078L306 1082Q245 1112 232 1144L174 1146L172 1170L132 1196H0Z '+
   'M1155 756L1040 732L955 727L902 757L872 793Q893 899 815 909Q826 937 842 954Q874 977 871 1010L872 1075L840 1078L878 1106L931 1074L966 1046Q898 1001 925 907Q936 919 973 923Q1000 936 1013 967Q1036 937 1079 940Q1117 947 1136 929C1158 978 1106 1057 1022 1056Q1027 1110 959 1204L1010 1210H1155Z';
  // The cropped locks reveal two gaps above the skirt that were hidden by
  // the old curls. Trace the garment and leave those spaces transparent.
  const leftEdge='M240 1041Q268 1073 304 1059Q296 1072 292 1087';
  const rightEdge='M898 1038Q881 1073 839 1058Q843 1071 849 1084';
  const hemEdge='M231 1155Q190 1149 190 1189';
  const gaps=leftEdge+'L267 1100L255 1080L254 1065Q244 1057 240 1041Z '+
   rightEdge+'L878 1107Q940 1086 962 1047L953 1040Q936 1063 921 1069L894 1072Q890 1058 898 1038Z '+
   hemEdge+'L139 1208L106 1194L133 1133L218 1130Z';
  const borders=[leftEdge,rightEdge,hemEdge].map(d=>line(d,'#282147',5)).join('')+line('M878 1108Q940 1087 962 1047','#282147',6);
  function withTrim(src){
   const locks='<g transform="translate(1 -10) scale(1.048 .989)">'+plate('trim')+'</g>';
   return cut(gaps,cut(sides,src,true)+cut(sides,locks),true)+borders;
  }
  // Change the live silhouette only. Keep the registered export layers intact.
  // Put fit transforms outside the animated joints so nods and curls compose.
  const headScale=1.10, tuftScale=.92;
  const fit=(name,art,x,y,k)=>live
   ?wrap(name,art,'transform="translate('+x+' '+y+') scale('+k+') translate(-'+x+' -'+y+')"')
   :art;
  const tuftImg=()=>fit('br-tuft-fit',part('hair',cut(tuft,plate('base'))),498,134,tuftScale/headScale);
  const crown=()=>cut(head,cut(tuft,plate('base'),true));
  const tail=()=>part('tail',cut(fin,plate('base')));
  const baseHead=()=>part('baseHead',crown()+line(jaw,'#2b1c43',6.5)+tuftImg());
  const baseBody=()=>{
   let source=withTrim(plate('base'));
   if(live){
    // Extend the two rear locks under the moving fins, covering the old
    // scalloped edges. The patch ends above the collar and both shoulders.
    const l='M74 688H238V792H74Z',r='M925 688H1058V792H925Z';
    const extend=shear=>'<g transform="translate(0 792) matrix(1 0 '+shear+' 2.4 0 0) translate(0 -792)">'+source+'</g>';
    // Overlap the join by two source pixels to avoid an antialiased seam.
    source=cut('M76 690H236V790H76Z M927 690H1056V790H927Z',source,true)+cut(l,extend(-.5))+cut(r,extend(.5));
   }
   const neck=fill('M370 794Q566 848 788 806L733 871Q594 845 432 876Z','#2d2459');
   const back=fill('M924 918L987 953L1005 1027L958 1090L886 1119L950 1180Q1015 1112 1022 1043L961 1000Z','#49488c');
   return cut(lower,(live?back:'')+cut(fin,source,true)+(live?neck:'')+tail());
  };
  const grip='M280 1031C290 987 345 973 385 997L407 1007Q407 992 435 986Q439 966 459 966Q460 943 493 940Q501 920 525 926Q542 907 561 919Q578 906 593 919Q617 910 621 928Q641 922 647 941Q673 937 676 960Q697 961 700 981Q732 990 733 1007L759 994C803 978 857 1001 859 1049Q862 1093 811 1114Q786 1147 749 1118L733 1120L708 1113Q677 1163 571 1165Q470 1165 433 1112L402 1118Q364 1157 335 1118Q268 1099 280 1031Z';
  const steam=()=>wrap('br-heat',[483,670].map((x,i)=>'<g transform="translate('+x+' 920) scale('+(i?1:-1)+' 1)">'+wrap('br-vapor v'+i,
   line('M0 0C-51 -50 69 -81 9 -127Q-14 -151 1 -167','#fff9ed',12)+line('M-3 -20Q-3 -38 6 -41','#fff',5))+'</g>').join(''));
  const meal=()=>part('rest',cut(grip,plate('art'))+(live?steam():''));
  // The hand holding the pen is an independent layer. The ruled page underneath
  // is extended to the right, allowing each stroke to travel across it.
  const hand='M1082 496L1107 438L1136 415L1130 396L1143 385C1092 380 1136 259 1227 269L1379 72L1450 73L1441 134L1420 157L1404 166L1338 248C1402 244 1474 310 1498 409Q1528 539 1439 623Q1412 643 1392 626L1365 627L1356 567Q1320 573 1316 519Q1277 521 1249 506Q1202 503 1204 465Q1180 458 1177 436L1163 438L1144 471Q1112 481 1088 501Z';
  const position='transform="translate(200 839) scale(.425)"';
  const pen=()=>part('pen',cut(hand,plate('book')));
  const log=()=>{
   const book=plate('book');
   const paper=gradient('page',['#f2ddcd','#fcf2e8','#edd8c8']);
   const page=fill('M1011 332Q1231 266 1351 336L1377 606L1117 598Z',paper);
   const cuff=fill('M1292 342L1339 241C1438 251 1537 376 1526 472Q1517 560 1431 632L1350 619Z','#403966');
   const rules=[390,448,504].map(y=>line('M1102 '+y+'q90 -5 154 1','#d8c3ba',4)).join('');
   const writing=wrap('br-sign',line('M939 487l11 -16 7 17 15 -7 10 7 8 -21 7 13 18 -4 7 8 45 -4','#456394',7));
   return part('desk',wrap('br-book',live?cut(hand,book,true)+cut(hand,page+rules+cuff)+writing+pen():book,position))
  };
  const sparkle=(x,y,n)=>'<g transform="translate('+x+' '+y+')">'+wrap('br-light sp'+n,star(0,0,51,'#d79036')+star(0,0,44,'#ffe9a4')+star(0,0,31,'white'))+'</g>';
  const effects=()=>wrap('br-party',sparkle(117,320,1)+sparkle(1090,294,2)+sparkle(1022,174,3)+sparkle(62,822,2))+
   wrap('br-love',fill('M1018 220C904 135 984 105 1018 150C1050 103 1134 134 1018 220Z','#ff8f9e','stroke="white" stroke-width="10"'))+
   wrap('br-zzz',line('M978 290h42l-37 45h41M1040 198h51l-43 59h47M1084 96h57l-47 66h51','#57598a',16))+
   wrap('br-think',dot(975,293,11,'#477196')+dot(1019,267,14,'#588dc0')+dot(1069,233,20,'#87c7ea'));
  let content;
  if(key==='whole'||live){
   const headRig=fit('br-head-fit',wrap('br-nod',baseHead()+face()),578,860,headScale);
   const doll=wrap('br-body',baseBody()+headRig+meal()+(live?log():''));
   content=live?'<ellipse cx="78" cy="175" rx="46" ry="6" fill="#2d3553" opacity=".17"/>'+
    '<g transform="translate(13.3 5.1) scale(.112 .125)">'+wrap('br-action',doll+effects())+'</g>':doll;
  }else if(key==='avatar'){
   const src=plate('art');
   content=withTrim(src)+irisLayer(0,src)+irisLayer(1,src)+openLash(0)+openLash(1);
  }
  else if(key==='body')content=baseBody()+meal();
  else if(key==='pen')content=wrap('br-book',pen(),position);
  else if(key==='base')content=withTrim(plate('base'));
  else if(key==='tail')content=tail();
  else if(key==='baseHead')content=baseHead();
  else if(key==='hair')content=tuftImg();
  else if(key==='desk')content=log();
  else if(key==='rest')content=meal();
  else if(Object.hasOwn(pieces,key))content=pieces[key]();
  else throw Error('无效的原画拆件');
  return '<defs>'+defs.join('')+'</defs>'+content
 }
 function layer(uid,key='whole',aligned=false){
  let view=[0,0,1155,1362];
  if(key==='avatar')view=[65,-66,1025,1025];
  else if(!aligned&&Object.hasOwn(parts,key)){
   const [cx,cy,s]=frames[key]||props[key];
   view=[cx-s/2,cy-s/2,s,s];
  }
  return svg(paint(uid,key),view.join(' '),'width="'+view[2]+'" height="'+view[3]+'"');
 }
 const draw=uid=>svg(paint(uid,null,true),'0 0 156 184');
 const avatar=uid=>svg(paint(uid,'avatar'),'65 -66 1025 1025');
 const meals=new WeakMap();
 function stopMeal(el){
  clearTimeout(meals.get(el));meals.delete(el);
  el.classList.remove('fidget')
 }
 function eat(el){
  stopMeal(el);
  window.PetArt.cancel(el);
  void el.offsetWidth;
  el.classList.add('fidget');
  meals.set(el,setTimeout(()=>stopMeal(el),2250))
 }
 window.Whale=Object.freeze({draw,avatar,layer,parts,eat,stopMeal,frames:Object.freeze(frames),portraitSrc:urls.trim})
})();
