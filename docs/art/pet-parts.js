(()=>{
 'use strict';
 // Curves map back to the 1254px source artwork. Only authored paths are accepted.
 const W='#fff';
 const expressions={
  "codex": [
    "M-120 6 C-68 -54 58 -52 108 16 Q116 27 100 26 C48 -18 -56 -20 -100 24 Q-114 20 -120 6 Z",
    "M-60 -12 Q-30 18 0 0 Q18 14 32 6 L41 22 L49 2 Q58 -4 64 -18",
    "M-106 -24 C-38 -36 42 -20 98 22 Q106 32 88 34 C36 14 -34 2 -92 -2 Q-112 -6 -106 -24 Z",
    "M0 -54 Q10 -24 26 -26 Q24 -10 47 0 Q24 10 26 26 Q10 24 0 54 Q-10 24 -26 26 Q-24 10 -47 0 Q-24 -10 -26 -26 Q-10 -24 0 -54 Z"
  ],
  "claude": [
    "M-116 22 C-62 -46 58 -46 110 14 Q118 23 102 22 C48 -14 -52 -12 -98 28 Q-114 34 -116 22 Z",
    "M-56 -12 C-24 22 24 22 56 -12",
    "M-106 -12 C-42 -42 40 -34 96 18 Q104 28 86 28 C36 -2 -34 -8 -90 6 Q-110 4 -106 -12 Z",
    "M16 -9 C57 -17 57 17 16 9 C43 41 14 58 0 18 C-14 58 -43 41 -16 9 C-57 17 -57 -17 -16 -9 C-43 -41 -14 -58 0 -18 C14 -58 43 -41 16 -9 Z"
  ],
  "gemini": [
    "M-114 8 C-64 -62 56 -62 106 16 Q113 27 96 26 C48 -28 -52 -28 -94 26 Q-112 24 -114 8 Z",
    "M-62 -14 C-46 22 -14 22 0 -4 C14 22 48 22 64 -18",
    "M-104 -30 C-36 -56 44 -34 98 28 Q104 40 86 38 C38 2 -30 -20 -88 -4 Q-108 -10 -104 -30 Z",
    "M0 -52 Q6 -6 47 0 Q6 6 0 52 Q-6 6 -47 0 Q-6 -6 0 -52 Z"
  ]
};
 const palette={codex:['#342047','#cdb9ec','#f4ecff','#ad8cd4'],claude:['#441d31','#8d3f39','#ffaf7a','#bc513a'],gemini:['#2c204e','#7362bd','#b6a4ff','#7a63cb']};
 // Gemini drew a separate upper lid and relaxed closed arc for each portrait.
 const lids={
  "codex": [
    "M-142 -108 Q-34 -136 70 -140 C96 -140 96 -96 70 -96 Q-28 -88 -132 -66 Q-164 0 -111 72 Q-184 2 -148 -64 C-166 -66 -166 -108 -142 -108 Z",
    "M-112 -24 C-58 3 46 5 103 -10 Q108 -2 96 2 C40 30 -58 28 -112 -24 Z"
  ],
  "claude": [
    "M-142 -110 Q-36 -130 70 -137 C95 -137 95 -95 70 -95 Q-28 -87 -133 -68 Q-163 0 -111 72 Q-181 2 -148 -67 C-166 -69 -166 -110 -142 -110 Z",
    "M-111 -18 C-56 3 48 3 104 -10 Q108 -3 98 1 C44 28 -54 28 -111 -18 Z"
  ],
  "gemini": [
    "M-142 -108 Q-36 -139 70 -140 C96 -140 96 -95 70 -95 Q-30 -91 -132 -65 Q-164 0 -111 72 Q-185 1 -148 -63 C-166 -65 -166 -108 -142 -108 Z",
    "M-113 -28 C-56 0 46 4 102 -6 Q108 3 95 6 C40 30 -56 30 -113 -28 Z"
  ]
};
 // Rim / upper body / light / base reflection / catchlight.
 const quartz={
  violet:['#4c145f','#602579','#c171ea','#f9bbff','#ffcaff'],
  pink:['#451261','#8b2f9c','#eb75d9','#ffb7f6','#ffbcf0'],
  amber:['#501102','#792c0c','#ffa715','#fff09a','#ffe28b'],
  honey:['#551809','#8f390e','#ffb61d','#fff7aa','#ffefab']
 };
 const gaze={
  codex:[[434,854,115,121,'violet'],[828,854,115,121,'violet']],
  claude:[[411,855,114,119,'amber'],[815,855,114,119,'amber']],
  gemini:[[428,853,112,119,'pink'],[826,853,112,119,'honey']]
 };
 // Each head uses a full skin plane behind the original hair silhouette. The
 // aperture is a single uninterrupted contour from the fringe to the chin.
 // Painted locks continue the strands where the source lashes crossed the hair.
 const models={
  claude:{
   opening:'M197 620 L465 621 L517 576 C513 708 548 769 546 796 Q547 856 532 883 Q579 869 616 817 L592 858 C659 801 727 581 749 503 Q804 603 841 631 L932 642 L1004 760 L996 825 Q980 917 948 957 Q921 993 869 984 Q896 1014 949 1009 C932 1096 793 1133 719 1144 Q608 1163 503 1144 C359 1126 266 1076 257 1002 Q316 1012 358 977 C309 988 277 953 254 913 Q205 811 197 620Z',
   bangs:'M330 683 Q453 661 517 567 C515 714 557 780 548 810 Q547 866 534 877 Q587 855 621 806 L602 844 C671 772 722 586 748 494 Q807 628 930 736 L976 638 L776 376 L403 393Z',
   locks:[
    ['M382 607 C321 707 247 751 253 853 C254 934 301 986 354 979','M333 676 Q235 760 249 872 Q258 945 305 972'],
    ['M823 618 C915 722 972 773 958 873 Q948 984 871 986','M864 677 Q989 783 958 896 Q946 945 919 965']
   ],
   fringe:['#702738','#d36b51','#b34a3e','#ff9a70'], skin:['#fff3ee','#ffe8e4','#facac3'],
   cheeks:[[374,1006],[840,1004]]
  },
  codex:{
   opening:'M228 615 L388 647 Q388 686 428 596 Q428 618 434 620 L733 620 Q725 579 728 514 C747 577 772 606 789 632 Q951 649 1001 746 Q1000 904 914 957 L942 961 Q920 984 885 978 Q910 1004 944 1011 Q900 1088 799 1055 Q815 1097 867 1107 C737 1174 493 1179 348 1098 Q387 1092 410 1054 Q338 1092 294 1016 Q328 1008 351 974 Q302 997 279 948 L331 954 Q272 921 248 762Z',
   bangs:'M333 741 Q389 674 428 583 Q432 690 481 725 Q531 804 580 804 Q560 800 536 755 C577 797 650 848 736 845 Q709 833 691 774 Q715 800 775 801 Q726 667 728 503 Q761 618 861 718 L919 653 L818 379 L411 377Z',
   locks:[
    ['M411 623 C347 725 265 796 295 906 Q302 936 322 952','M337 727 Q262 809 284 890 L310 942'],
    ['M772 609 C829 698 982 786 961 895 Q955 931 912 956','M863 717 Q990 802 962 909 L939 948']
   ],
   fringe:['#795294','#e9e1fa','#eee8fc','#fbf7ff'],skin:['#fff9f6','#ffefed','#ffd6d9'],
   cheeks:[[379,1005],[851,1005]]
  }
 };
 const masks={
  "codex": {
    "curl": "M534 210C500 145 551 55 666 51C751 46 793 110 759 174C727 119 665 130 625 164C602 193 600 235 629 281Q565 245 534 210Z",
    "ribbon": "M1014 684L1088 678Q1096 710 1094 736L1110 806Q1084 824 1054 818Q1024 832 994 816L1012 732Q1008 708 1014 684Z",
    "wing": "M0 1200Q70 1103 180 1086Q195 1086 183 1108Q164 1133 189 1156Q175 1178 135 1200Q96 1223 78 1246Q55 1197 4 1216Z",
    "wingR": "M1250 1206Q1182 1108 1068 1088Q1088 1128 1058 1168Q1096 1214 1172 1250Q1202 1202 1250 1206Z"
  },
  "claude": {
    "charm": "M1048 610L1068 610Q1086 676 1078 708L1106 870Q1066 888 1028 870L1044 708Q1036 676 1048 610Z",
    "bow": "M908 492Q836 510 824 550Q852 624 892 680Q944 666 986 610Q936 564 908 492ZM1134 494Q1210 502 1246 544Q1236 620 1202 670Q1150 656 1108 598Q1146 550 1134 494Z",
    "flower": "M1036 431C1057 431 1074 448 1074 469C1074 490 1057 507 1036 507C1015 507 998 490 998 469C998 448 1015 431 1036 431Z"
  },
  "gemini": {
    "earL": "M39 57H423L460 239Q346 288 237 453L198 480L155 494L109 505L17 455Z",
    "earR": "M804 66H1200L1228 462L1149 514L1087 500L1008 462L953 368L891 358L765 260L797 220Z",
    "curl": "M463 0H813V165L747 178L698 147L642 166L609 206Q608 243 633 282Q553 244 514 206L461 174Z",
    "charm": "M971 616L993 616L994 634L1015 661L986 708L953 663L975 633Z"
  }
};
 const titles={left:'左眼',right:'右眼',lip:'嘴型',wing:'左翼',wingR:'右翼',charm:'吊坠',ribbon:'双流苏',curl:'呆毛',earL:'左猫耳',earR:'右猫耳',flower:'花心',bow:'缎带',core:'脸底与发型',baseHead:'完整头模（无眼口）',sleep:'熟睡嘴型',lash:'闭眼',smile:'笑眼',wink:'俏皮眨眼',grin:'浅笑',glints:'星瞳高光',flush:'红晕',voice:'开口',tuftL:'左侧发束',tuftR:'右侧发束'};
 const path=(d,fill,extra='')=>`<path fill="${fill}" d="${d}" ${extra}/>`;
 const group=(cls,html,extra='')=>`<g class="${cls}" ${extra}>${html}</g>`;
 const circle=(cx,cy,r,fill)=>`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>`;
 const twinkle=(x,y,n)=>path('M0 -1Q.12-.12 1 0Q.12.12 0 1Q-.12.12-1 0Q-.12-.12 0-1Z','#fff',`transform="translate(${x} ${y}) scale(${n})"`);
 const base='M-8-8H1262V1262H-8Z';
 const source=id=>id==='gemini'?'/gemini-base.png':'/'+id+'.png';
 function compose(id,uid,src=source(id),single=''){
  const bareHead=single==='baseHead';
  if(bareHead)single='';
  const dragon=id==='codex',cat=id==='gemini',lady=id==='claude';
  const [ink,dark,lit,edge]=palette[id],art=masks[id];
  const url=k=>'url(#'+uid+k+')';
  const clip=k=>'clip-path="'+url(k)+'"';
  const cut=(k,d)=>`<clipPath id="${uid+k}" clipPathUnits="userSpaceOnUse"><path d="${d}" clip-rule="evenodd"/></clipPath>`;
  const either=(k,s)=>!single||single===k?s:'';
  const texture=`<use href="#${uid}paint"/>`;
  function sprite(k){return group('piece piece-'+k,texture,clip(k))}
  function part(k,s=sprite(k)){
   const expression=cat&&!['core','earL','earR','tuftL','tuftR','charm','curl'].includes(k);
   const content=expression?group('expression-uv',s,'transform="translate(95 39) scale(.848 .84)"'):s;
   return either(k,group('rig-'+k,content,'data-piece="'+k+'"'))
  }
  const cheeks=`<radialGradient id="${uid}cheekTone"><stop stop-color="#ff7789" stop-opacity=".52"/><stop offset="1" stop-color="#ff789a" stop-opacity="0"/></radialGradient>`;
  // The cat has a complete painted face. Keep the lower curls behind the jaw
  // and extend each joint a few pixels into the next layer to cover movement.
  function catHead(){
   const cutouts={
    ...art,
    tuftL:'M0 963L137 911Q194 893 274 901L344 930L391 951L449 991L479 1017L523 1051V1254H0Z',
    tuftR:'M1254 953L1110 904L1020 880L931 917L856 945L818 970L784 1006L735 1033V1254H1254Z'
   };
   // The seam tracks the dark outlines of the ears and side locks.
   const outline='M0 555L126 504Q156 483 201 469C296 363 357 288 458 247L450 222Q506 201 609 205L657 170L806 212L791 245L781 257Q852 292 903 344L950 358L1021 441L1105 493L1254 553V963L1104 921Q1050 926 1024 893C982 944 930 963 875 962Q804 1014 724 1025Q621 1045 530 1026Q436 1011 373 960Q309 952 282 916Q227 949 143 922L0 945Z';
   const jewel='M972 634L994 634L1014 662L985 707L954 662Z';
   // Follow the ink into the moving ears, so their pivots never expose a hole.
   const rootBand='M148 471Q253 297 420 218Q462 242 535 209L405 442L207 506L156 496Z M731 226Q791 243 834 212Q932 274 999 365L1093 489L1023 546L870 423Z';
   const used=!single||single==='core'||Object.hasOwn(cutouts,single);
   const defs=used?'<defs><image id="'+uid+'paint" href="'+src+'" width="1254" height="1254"/>'+
    cheeks+cut('earRoots',rootBand)+cut('aperture',outline)+cut('pendantGap',base+jewel)+
    Object.entries(cutouts).map(([k,d])=>cut(k,d)).join('')+'</defs>':single==='flush'?'<defs>'+cheeks+'</defs>':'';
   const support=path('M949 659L966 626H1001L1020 662L985 715Z','#766bc8');
   const roots=group('roots',texture,clip('earRoots'));
   const shell=group('head-crown',group('face-plane',support+group('hair-shell',texture,clip('pendantGap')),clip('aperture')));
   return {defs,foundation:part('core',roots+shell)}
  }
  const {defs,foundation}=cat?catHead():illustratedHead();
  function illustratedHead(){
   const cheek='M0 0H1254V1082Q1250 1186 1194 1229Q1162 1250 1134 1231Q1060 1254 1004 1242Q899 1254 826 1218Q620 1279 437 1221Q366 1254 244 1239Q148 1255 90 1216Q24 1224 0 1138Z';
   const outline=lady?'M0 0H1254V1109Q1242 1188 1214 1240Q1149 1250 1095 1229Q994 1254 884 1226Q856 1224 828 1216Q621 1263 429 1215Q320 1245 255 1227Q157 1255 84 1225L26 1234Q11 1195 0 1132Z':cheek;
   const dynamic=dragon?['curl','ribbon','wing','wingR']:['charm','bow','flower'];
   const contours=dynamic.map(k=>art[k]).join('');
   const model=models[id];
   // Keep the head wearable on its own: the two rear locks end separately,
   // following the jaw and leaving the area below the chin transparent.
   const jaw=lady?'M398 1126 Q606 1160 823 1125':'M435 1140 Q623 1189 819 1134';
   const hem=lady?'M0 0H1254V1450H857L823 1125 Q606 1160 398 1126 L360 1450H0Z':
    'M0 0H1254V1450H892L819 1134 Q623 1189 435 1140L368 1450H0Z';

   const [line,root,mid,tip]=model.fringe;
   const [light,skin,shade]=model.skin;
   const usesPaint=!single||single==='core'||dynamic.includes(single);
   const tress=`<linearGradient id="${uid}tress" x2="1" y2=".45"><stop stop-color="${edge}"/><stop offset=".25" stop-color="${dark}"/><stop offset=".7" stop-color="${lit}"/><stop offset="1" stop-color="${edge}"/></linearGradient>`;
   // Standalone expression exports carry only their own vector art.
   const localDefs=single==='flush'?cheeks:single==='tuftL'||single==='tuftR'?tress:'';
   const defs=usesPaint?`<defs>
     <image id="${uid}paint" href="${src}" width="1254" height="1254" preserveAspectRatio="none"/>
     ${cheeks}${tress}
     ${cut('hem',hem)}
     <linearGradient id="${uid}napeTone" x1="0" y1="0" x2=".15" y2="1"><stop stop-color="${ink}"/><stop offset=".6" stop-color="${lady?'#8f4336':'#b09cd7'}"/><stop offset="1" stop-color="${lady?'#cf7351':'#e3d6fa'}"/></linearGradient>
     <radialGradient id="${uid}skin" cx=".5" cy=".7" r=".59"><stop stop-color="${light}"/><stop offset=".69" stop-color="${skin}"/><stop offset="1" stop-color="${shade}"/></radialGradient>
     <linearGradient id="${uid}temple" gradientUnits="userSpaceOnUse" x1="0" y1="688" x2="0" y2="981"><stop stop-color="${root}"/><stop offset=".50" stop-color="${mid}"/><stop offset="1" stop-color="${tip}"/></linearGradient>
     <linearGradient id="${uid}forelock" gradientUnits="userSpaceOnUse" x1="458" y1="638" x2="672" y2="796"><stop stop-color="#ece5fc"/><stop offset="1" stop-color="#e7d6fa"/></linearGradient>
     <radialGradient id="${uid}rose"><stop stop-color="#ff9aa5" stop-opacity=".24"/><stop offset="1" stop-color="#ffb1b9" stop-opacity="0"/></radialGradient>
     <linearGradient id="${uid}roots" gradientUnits="userSpaceOnUse" x1="0" y1="610" x2="0" y2="677"><stop stop-color="white"/><stop offset=".08" stop-color="white" stop-opacity="1"/><stop offset="1" stop-color="white" stop-opacity="0"/></linearGradient>
     <linearGradient id="${uid}leftRoot" gradientUnits="userSpaceOnUse" x1="${lady?197:232}" y1="0" x2="${lady?223:254}" y2="0"><stop stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/></linearGradient>
     <linearGradient id="${uid}rightRoot" gradientUnits="userSpaceOnUse" x1="995" y1="0" x2="1006" y2="0"><stop stop-color="white" stop-opacity="0"/><stop offset="1" stop-color="white"/></linearGradient>
     <mask id="${uid}rootBlend" maskUnits="userSpaceOnUse" x="155" y="570" width="860" height="418">
       ${path('M191 580 H1004 V710 H191Z',url('roots'))}
       ${path('M160 604H267V924H160Z',url('leftRoot'))}
       ${path('M988 670H1011V888H988Z',url('rightRoot'))}
     </mask>
     <linearGradient id="${uid}soft" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="1130" y2="1238"><stop stop-color="white"/><stop offset="1" stop-color="black"/></linearGradient>
     <mask id="${uid}fade" maskUnits="userSpaceOnUse" x="0" y="0" width="1254" height="1254">
       <path d="M0 0H1254V1254H0Z" fill="${url('soft')}"/>
       <path d="M388 1070H866V1172H388Z" fill="white"/>
     </mask>
     ${cut('surround',base+model.opening)}${cut('aperture',model.opening)}
     ${cut('border',outline)}${cut('cutaway',base+contours)}${cut('holes',contours)}${Object.entries(art).map(([k,d])=>cut(k,d)).join('')}
   </defs>`:localDefs?'<defs>'+localDefs+'</defs>':'';
   // Back plates continue the hair behind the moving ornaments.
   const bridge=dragon?path('M510 238Q626 170 730 238L671 326L552 289Z',lit)+path('M989 652Q1140 616 1120 812L998 827Z',dark):
     path('M1016 602L1080 608L1113 889L994 871Z M834 500H1230V680H846Z M987 420H1084V530H987Z','#3c2732');
   const contour=group('hair-shell',group('outside-face',group('back-hair',texture,clip('surround')),clip('cutaway')),clip('border'));
   const hair=group('hair-feather',contour,'mask="'+url('fade')+'"');
   const back=path(lady?
     'M153 1027 Q367 976 448 1106 C429 1188 458 1241 493 1284 L437 1267 Q456 1319 487 1332 Q318 1351 248 1300 L223 1336 Q110 1219 153 1027Z':
     'M150 1038 Q373 953 480 1114 C526 1204 433 1254 480 1290 Q455 1294 426 1272 Q432 1319 468 1330 C310 1382 128 1261 150 1038Z',
     url('napeTone'),'stroke="'+ink+'" stroke-width="10"')+
    path(lady?'M290 1096 Q294 1281 420 1307 Q375 1272 366 1175 Q392 1255 447 1272 Q375 1212 404 1111Z':
     'M224 1123 Q246 1284 373 1305 Q318 1252 346 1193 Q354 1271 416 1295 Q381 1242 444 1124Z',lit,'opacity=".5"')+
    path(lady?'M317 1128Q317 1257 382 1297L350 1280Q303 1225 317 1128Z':
     'M398 1142 C430 1221 375 1268 416 1311 Q367 1279 390 1218Z',line,'opacity=".72"');
   const nape=group('under-locks',back+group('mirror-lock',back,'transform="translate(1254) scale(-1 1)"'));
   // One continuous, fully opaque surface behind the entire fringe. Neither
   // expression changes nor eye tracking ever add or remove any skin.
   const plane=path('M155 810 C155 207 1090 207 1090 810 Q1090 1188 623 1188 Q155 1188 155 810Z',url('skin'));
   const blush=model.cheeks.map(([x,y])=>
    `<ellipse cx="${x}" cy="${y-6}" rx="122" ry="72" fill="${url('rose')}"/>`+
    path('M-33 13L-10 -11M1 13L23 -11','none',`stroke="#ff92a4" stroke-width="10" stroke-linecap="round" opacity=".77" transform="translate(${x} ${y})"`)
   ).join('');
   const shadow=path(model.bangs,'#ed8587','opacity=".23" transform="translate(0 18)"');
   const edgeInk=(d,w)=>path(d,'none',`stroke="${line}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`);
   const side=model.locks.map(([curve,accent],i)=>{
    const close=i?' L1120 959 V594Z':' L136 962 V608Z';
    return path(curve+close,'#fcacaf','opacity=".33" transform="translate('+(i?-15:15)+' 16)"')+
     path(curve+close,url('temple'))+path(accent+close,line,'opacity=".04"')+edgeInk(curve,8);
   }).join('');
   const sweep='M428 603 Q430 716 503 770 Q548 800 573 802 Q546 781 529 732 Q619 839 730 846 Q709 831 687 771 Q728 819 787 811 Q753 769 734 596';
   const strand='M491 573 Q488 754 567 800 Q510 745 491 573Z M673 615 Q668 743 723 839 Q686 751 673 615Z';
   const bangs=lady?path('M278 741 Q401 721 509 578 L366 558 Q373 645 278 741Z',url('temple'))+edgeInk('M278 741 Q410 716 508 577',8):path(sweep+' L762 553 L414 540Z',url('forelock'))+path(strand,line,'opacity=".23"')+edgeInk(sweep,7);
   const brow=lady?'':path('M386 665 C437 697 489 692 514 661 C500 716 428 712 386 665Z',ink);
   const face=group('face-plane',plane+blush+shadow);
   const locks=group('forelocks',side+bangs,clip('aperture'));
   // Cross the painted locks into the original roots well above the lash line.
   const roots=group('roots',texture,'mask="'+url('rootBlend')+'"');
   const contourInk=path(jaw,'none',`stroke="${lady?'#472238':'#67457f'}" stroke-width="10"`);
   const crown=group('head-crown',group('under-hair',bridge,clip('holes'))+face+hair+locks+roots+brow,clip('hem'));
   return {defs,foundation:part('core',nape+crown+contourInk)}
  }
  const offsets=gaze[id];
  const [upper,sleepLine]=lids[id];
  const oval=(x,y,rx,ry,c,attrs='')=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}" ${attrs}/>`;
  const gradient=(key,colors)=>`<linearGradient id="${uid+key}" x1="0" x2="0" y1="0" y2="1">${colors.map(([t,c])=>'<stop offset="'+t+'" stop-color="'+c+'"/>').join('')}</linearGradient>`;
  const eyes=['left','right'].map((k,n)=>{
   if(single&&single!==k)return '';
   const [x,y,w,h,tone]=offsets[n],mirror=n?-1:1;
   const [rim,top,lit,pool,star]=quartz[tone];
   const sclera='M-137 -86 Q-32 -124 71 -117 C113 -74 126 17 83 79 C31 147 -60 124 -116 65 Q-158 2 -137 -86Z';
   const widen=lady?1.12:1.062;
   const mirrorX='transform="scale('+(mirror*widen)+' 1)"';
   const ids='lens-'+k,iris='jewel-'+k;
   const def=`<defs><clipPath id="${uid+ids}">${path(sclera,W,mirrorX)}</clipPath>
    <clipPath id="${uid+iris}">${oval(0,0,w-11,h-8,W)}</clipPath>`+
    gradient('rim-'+k,[[0,ink],[.5,rim],[1,lit]])+
    gradient('wash-'+k,[[0,rim],[.31,top],[.82,lit],[1,pool]])+
    gradient('pearl-'+k,[[0,'#d1bfd9'],[.44,'#ffffff']])+'</defs>';
   const reflection=group('lower-light',
    oval(0,68,w*.61,47,pool,'opacity=".78"')+oval(-9,91,17,13,W,'opacity=".80"')+
    oval(30,67,24,20,W,'opacity=".61"')+path('M-116 -25Q-82 -82 -20 -67Q85 -67 120 -10V-138H-113Z',rim,'opacity=".24"'),
    clip(iris));
   const gem=oval(0,0,w,h,url('rim-'+k))+oval(0,0,w-11,h-8,url('wash-'+k))+reflection+
    (dragon?path('M4 -31Q-13 1 4 39Q21 0 4 -31Z','#461151'):'')+
    oval(-24,-58,45,37,W,'transform="rotate(-21 -24 -58)"')+circle(-67,-3,8,star)+
    group('sparkle-eye',twinkle(46,43,15)+circle(57,19,5,W));
   const lens=group('pupil-stack',path(sclera,url('pearl-'+k),mirrorX)+group('cursor-iris',gem),clip(ids));
   const eyeliner=group('upper-lid',path(upper,ink),mirrorX);
   return part(k,group('ink-eye',def+lens+eyeliner,`transform="translate(${x} ${y})"`));
  }).join('');
  const closed=offsets.map(([x,y],n)=>
   group('lash-draw',path(sleepLine,ink,'stroke="'+ink+'" stroke-width="2" stroke-linejoin="round"')+
    path('M-87 -8 Q-105 -5 -119 -14 Q-110 1 -73 4Z',ink),
     `transform="translate(${x} ${y+10}) scale(${n?-.90:.90} .98)"`)
  ).join('');
  // Source for the smile, mouth, wink and sparkle paths is the three-portrait
  // Gemini drawing session. Local space is centred on each eye or on the lip.
  const [laugh,mouthCurve,wink,shine]=expressions[id];
  // Keep the lash tips clear of the restored side locks.
  const gestureEye=(curve,n)=>{
   const [cx,cy]=offsets[n];
   const accent=path(curve,ink,'stroke="'+ink+'" stroke-width="3" stroke-linejoin="round"');
   return group('expression-eye',accent,`transform="translate(${cx+(n?-4:4)} ${cy+15}) scale(${n?-.94:.94} 1)"`)
  };
  const lashes=part('lash',closed)+part('smile',gestureEye(laugh,0)+gestureEye(laugh,1))+
    part('wink',gestureEye(wink,0));
  const smileStroke=path(mouthCurve,'none','stroke="#8e3e60" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"');
  const grin=part('grin',group('small-smile',smileStroke,`transform="translate(${lady?618:630} 976)"`));
  const glints=part('glints',offsets.map(([x,y])=>group('glint-place',
    group('glint-core',path(shine,'#fff5bd','stroke="#fff" stroke-width="5" stroke-linejoin="round"')+circle(-51,26,8,W)),
    `transform="translate(${x+16} ${y+18})"`)).join(''));
  const flush=part('flush',offsets.map(([x,y],n)=>`<ellipse cx="${x+(n?25:-25)}" cy="${y+124}" rx="97" ry="53" fill="${url('cheekTone')}"/>`).join(''));
  const restingLip=dragon?'M575 970 Q580 1001 632 972 Q677 986 691 954 M657 979 Q672 1012 684 965':lady?'M581 985 Q615 994 656 985':'M581 972 Q588 1009 632 972 Q683 985 687 944';
  const mouth=part('lip',path(restingLip,'none','stroke="#8e3e60" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"'))+
    part('voice',path('M580 963Q621 984 670 962Q668 1029 626 1029Q588 1029 580 963Z','#83374b','stroke="#692640" stroke-width="8"')+
     path('M595 1005Q624 979 656 1006Q634 1045 595 1005Z','#ff8d9f')+(dragon?path('M634 976L655 971L645 992Z',W):''))+
    part('sleep',oval(627,982,18,14,'#ffb5ad','stroke="#8e4962" stroke-width="7"'));
  const behind=(cat?part('earL')+part('earR'):'');
  const swing=(lady?part('bow')+part('flower'):part('curl'))+(dragon?part('ribbon'):part('charm'));
  const wings=dragon?part('wing')+part('wingR'):'';
  const sheen=single?'':group('rig-star',dragon?twinkle(1064,563,39)+twinkle(1015,522,22):cat?twinkle(983,501,50)+twinkle(942,471,18):twinkle(1034,447,33)+twinkle(1059,725,22));
  const lock=(rt)=>{
   if(cat)return part(rt?'tuftR':'tuftL');
   const shape= lady?'M71 1056Q172 1103 341 1152Q380 1280 401 1333Q242 1330 169 1288Q87 1394 8 1365Q52 1259 71 1056Z':'M100 978Q247 1007 324 1136C147 1215 331 1275 369 1355Q313 1352 285 1339Q294 1379 350 1406Q78 1451 61 1282Q7 1222 100 978Z';
   const strands=lady?path('M86 1101L102 1110L69 1330L30 1354Q79 1277 86 1101Z M188 1120L196 1124L206 1304L174 1288Z','#f08c5d')+path('M132 1101Q143 1251 104 1358L163 1289L164 1122Z','#ffad7c')+path('M124 1098Q123 1300 83 1335M199 1118Q192 1244 169 1288M266 1157Q228 1280 319 1313','none','stroke="#783733" stroke-width="8"'):
    path('M143 1112Q55 1289 174 1352Q107 1270 181 1191Z',lit,'opacity=".8"');
   return part(rt?'tuftR':'tuftL',group('hair-edge',path(shape,lady?'#ae4e3d':url('tress'),`stroke="${ink}" stroke-width="11"`)+strands,rt?'transform="translate(1254) scale(-1 1)"':''))
  };
  const expression=bareHead?'':eyes+lashes+mouth+grin+glints+flush;
  return group('avatar-pieces',defs+lock(false)+lock(true)+behind+foundation+expression+swing+(bareHead?'':sheen)+wings,'stroke="none" stroke-linecap="round" stroke-linejoin="round"');
 }
 function head(id,uid){
  return group('pet-head original-head',group('portrait-uv',compose(id,uid+'face-'),id==='gemini'?'transform="translate(10 -2) scale(.1085 .112)"':'transform="translate(17 -.3) scale(.0973)"'))
 }
 function layer(id,key,src,uid='parts-'){
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1254" height="1440" viewBox="0 0 1254 1440">${compose(id,uid+id+'-',src,key)}</svg>`
 }
 const all=id=>['core','left','right','lip',...Object.keys(masks[id]),'tuftL','tuftR','lash','smile','wink','grin','glints','flush','voice','sleep'];
 window.PetParts=Object.freeze({head,layer,all,titles,source});
})();
