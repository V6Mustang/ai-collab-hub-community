import {M} from './math.mjs';
import {TownBatches} from './batches.mjs';
import {People} from './residents.mjs';
// All visible scenery and actors are triangles. Text overlays are handled separately.
const HarborGL=(()=>{
  const {dot,cross,unit,mul,sub,clamp}=M;
  const head=`#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;`;
  const common=`
uniform float tm,night,party;
uniform vec3 sun,side,high;
uniform float sunRadius;
vec3 solar(vec3 p){return vec3(dot(p,side)/sunRadius,dot(p,high)/sunRadius,-dot(p,sun)/42.);}
`;
  const deform=`
layout(location=0) in vec3 xyz;
layout(location=1) in vec3 nrm;
layout(location=2) in vec3 color;
layout(location=3) in vec3 desc;
uniform sampler2D poses;
uniform vec3 settle;
mat4 bone(int row){
  return mat4(texelFetch(poses,ivec2(0,row),0), texelFetch(poses,ivec2(1,row),0), texelFetch(poses,ivec2(2,row),0), texelFetch(poses,ivec2(3,row),0));
}
vec3 warp(vec3 p,int mode){
  if(settle.y<1.999){
    int stage=int(desc.y+.5)>>5;
    if(stage==1){
      float u=smoothstep(.421,1.369,settle.y);
      float snap=sin(smoothstep(1.027,1.769,settle.y)*3.14159)*.054;
      p.xz=settle.xz+(p.xz-settle.xz)*(.317+u*.683-.34*snap);
      p.y=p.y*(.152+.848*u+snap)-.248*(1.-u);
    }else if(stage>1){
      float start=float(stage-2)/100.;
      p.y-=.181*(1.-smoothstep(start,start+.263,settle.y));
    }
  }
  if(mode==2) p.y+=.031*sin(p.x*2.+p.z*1.4+tm*1.15)+.023*sin(p.z*3.2-tm+sin(p.x));
  // The foliage belongs to the static light pass. Keep its shape identical
  // while moving the camera, restoring a cached view, and casting shadows.
  if(mode==5) p.x+=max(0.,p.y-.02)*sin(p.x*1.5+p.z*.52)*.14;
  if(mode==12) p.x+=.027*max(0.,p.y-.5)*sin(p.x*.79+p.z*.42);
  return p;
}`;
  const sunlight=head+common+deform+`
void main(){
  int i=int(desc.x+.5),kind=int(desc.y+.5)&31;
  mat4 T=i==0?mat4(1.):bone(i);
  if(T[3].w<.5||kind==2||kind==8||kind==13||kind==16||kind==19||kind>=20){gl_Position=vec4(2.,2.,2.,1.);return;}
  gl_Position=vec4(solar(warp((T*vec4(xyz,1.)).xyz,kind)),1.);
}`;
  const mainVert=head+common+deform+`
uniform vec3 eye,over,across,focus;
uniform vec2 span;
out vec3 world,normal,pigment;
out float ambient;
flat out int mode;
flat out float activated;
void main(){
  int i=int(desc.x+.5);
  mode=int(desc.y+.5)&31;
  mat4 T=i==0?mat4(1.):bone(i);
  vec4 coat=i==0?vec4(1.,1.,1.,0.):texelFetch(poses,ivec2(4,i),0);
  activated=coat.w;
  if(T[3].w<.5){gl_Position=vec4(2.,2.,2.,1.);return;}
  pigment=color*coat.rgb;
  ambient=desc.z;
  normal=normalize(mat3(T)*nrm);
  world=warp((T*vec4(xyz,1.)).xyz,mode);
  if(mode==20){
    // A flat cutout, always parallel to the screen. The depth slope anchors
    // it at the feet while allowing a tabletop or roof to occlude its edge.
    vec2 d=mat2(T[0].xy,T[1].xy)*xyz.xy;
    world=T[3].xyz+across*d.x+over*d.y+eye*(d.y*.988+.083);
    pigment=color;
    normal=eye;
  }
  vec3 p=world-focus;
  gl_Position=vec4(2.*dot(p,across)/span.x,2.*dot(p,over)/span.y,-dot(p,eye)/64.,1.);
}`;
  const feetShade=`
uniform vec3 feet[16];
uniform int populated;
vec3 contactShade(vec3 result, vec3 p, vec3 n){
    if(p.y<.44&&p.y>-.08&&n.y>.5){
      float shade=0.;
      for(int k=0;k<populated;k++){
        vec2 d=p.xz-feet[k].xy;
        float soft=length((d-vec2(.187,-.131))*vec2(.962,1.249));
        float contact=length(d*vec2(1.,1.287));
        shade=max(shade,feet[k].z*(.265*(1.-smoothstep(.156,.647,contact))+.169*(1.-smoothstep(.324,.812,soft))));
      }
      result*=vec3(1.)-shade*vec3(.774,.949,.847);
    }
  return result;
}`;
  // Alpha-tested character cards have their own tiny shader. Keeping discard
  // out of the terrain shader lets the GPU reject covered water and ground early.
  // Scene alpha 0 marks the unlit envelope. [0.15,1] encodes normal bloom.
  const paperFrag=head+`
uniform highp sampler2DArray paper;
uniform float night;
in vec3 pigment;
flat in float activated;
out vec4 outColor;
void main(){
  vec4 ink=texture(paper,vec3(pigment.xy,activated));
  if(ink.a<.43)discard;
  vec3 albedo=ink.rgb/max(.05,ink.a);
  outColor=vec4(albedo*mix(vec3(1.),vec3(.946,.927,1.),night),.15);
}`;
  const mainFrag=head+common+feetShade+`
uniform bool cityPlan;
precision highp sampler2DShadow;
uniform sampler2DShadow sunMap,movingMap;
uniform bool baseOnly;
uniform vec3 eye;
uniform float quality;
in vec3 world,normal,pigment;
in float ambient;
flat in int mode;
flat in float activated;
out vec4 outColor;
const vec2 off[10]=vec2[10](vec2(.24,.18),vec2(-.39,.19),vec2(.03,-.48),vec2(-.24,.67),vec2(-.61,-.35),vec2(.55,-.42),vec2(.86,.1),vec2(.42,.80),vec2(-.36,-.88),vec2(-.98,.18));
float visibility(vec3 p,vec3 n){
  vec3 at=solar(p+n*.014)*.5+.5;
  if(max(abs(at.x-.5),abs(at.y-.5))>.496)return 1.;
  at.z-=.00018+.00012*(1.-max(.0,dot(n,sun)));
  float a=texture(sunMap,at);
  float m=baseOnly?1.:texture(movingMap,at-vec3(.0,.0,.00049));
  float edges=texture(sunMap,at+vec3(.001,.0,.0))+texture(sunMap,at-vec3(.001,.0,.0))
             +texture(sunMap,at+vec3(.0,.001,.0))+texture(sunMap,at-vec3(.0,.001,.0));
  if(quality<.5||a+edges<.01||a+edges>4.99)return min((a+edges)*.2,m);
  for(int i=0;i<10;i++)a+=texture(sunMap,vec3(at.xy+off[i]*.00132,at.z));
  return min(a/11.,m);
}
float hash(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);
}
float shimmer(vec2 p){
  float v=noise(vec2(p.x*.7+.16*tm,p.y*6.+sin(p.x*.9+tm)*.42-.48*tm));
  return smoothstep(.8,.97,v)*(.6+.4*sin(p.x*3.+p.y*.75+tm*2.));
}
void main(){
  vec3 p=world,n=normalize(normal);
  if(mode==30){
    vec2 q=abs(p.xz-vec2(.18,-.12))-vec2(4.156,2.77);
    float d=length(max(q,0.))-.27;
    float a=1.-smoothstep(-.25,.82,d);
    float b=1.-smoothstep(-.1,1.97,d);
    vec3 fill=pigment*mix(vec3(1.),vec3(.774,.86,.997),night);
    fill*=1.-.189*a-.062*b;
    outColor=vec4(fill,.0);return;
  }
  if(mode==21){
    // Flying stationery has a stable, camera-relative fill. It must not read
    // a shadow cast by the previous position of the envelope.
    float fill=.782+.218*max(0.,dot(n,eye));
    outColor=vec4(pigment*fill*mix(vec3(1.),vec3(.985,.952,1.),night),0.);
    return;
  }
  vec3 base=pigment;
  float ndl=dot(n,sun);
  float vis=ndl>.001?visibility(p,n):0.;
  float lambert=max(ndl,0.)*vis;
  float ambientUp=.5+.5*n.y;
  float day=1.-night;
  float edge=smoothstep(.814,1.372,length(p.xz*vec2(.98,1.035))/max(17.,sunRadius));
  float bloom=0.;
  vec3 result=vec3(0.);
  if(mode==2){
    vec2 q=p.xz;
    float d=length((q-vec2(.0,12.))*vec2(.184,.269));
    float sea=1.-smoothstep(.412,1.09,d+.135*noise(q*.64));
    float crest=shimmer(q);
    float roll=noise(q*vec2(.34,1.25)+vec2(0.,tm*.06));
    vec3 shallow=mix(vec3(.37,.856,.82),vec3(.075,.288,.435),night);
    vec3 deep=mix(vec3(.19,.673,.806),vec3(.087,.167,.35),night);
    result=mix(shallow,deep,sea)+(.065*roll+.42*p.y+.191)*vec3(.46,1.,.79);
    result*=vec3(.68,.8,.88)+vis*vec3(.32,.2,.12);
    result=mix(result,vec3(1.,.99,.85),crest*(.58-.24*night));
    result+=night*max(0.,sin(q.x*1.08+.9))*.062*vec3(1.,.63,.2)*roll;
    bloom=crest*.25;
  }else{
    if(mode==1){
      float soil=noise(p.xz*1.35)*.5+noise(p.xz*.44)*.5;
      base+=vec3(.15,.036,-.072)*(soil-.32)+.012*(hash(floor(p.xz*28.))-.5);
      base=mix(base,base*vec3(.77,.875,.86),.31*(1.-smoothstep(3.6,8.,length(p.xz-vec2(0.,1.)))));
    }
    if(mode==10){
      base*=.955+.078*noise(p.xz*2.1)+.022*(hash(floor(p.xz*32.))-.5);
    }
    vec3 hemi=mix(vec3(.599,.56,.566),vec3(.818,.86,.932),ambientUp);
    vec3 daylight=hemi*.84+lambert*vec3(.429,.363,.277);
    vec3 moon=mix(vec3(.225,.203,.32),vec3(.43,.543,.747),ambientUp)+vec3(.11,.095,.109)*lambert;
    vec3 soft=mix(daylight,moon,night);
    result=base*soft*ambient;
    if(mode==7||mode==14){
      result=mix(result,base*vec3(1.,.98,.962),mode==7?.62+night*.11:.14+night*.18);
    }
    float rim=pow(clamp(1.-dot(n,eye),0.,1.),3.)*max(0.,n.y+.14);
    if(mode!=1&&mode!=10){
      result+=rim*mix(vec3(.108,.085,.057),vec3(.06,.135,.204),night);
      float s=max(0.,dot(n,normalize(eye+sun)));
      float spec=pow(s,mode==6?26.:12.)*vis*max(0.,ndl);
      result+=spec*(mode==6?.31:.049)*mix(vec3(1.,.92,.76),vec3(.51,.7,1.),night);
    }
    if(night>.0){
      float town=max(0.,1.-length(p.xz-vec2(0.,1.66))*.205);
      result+=vec3(.34,.182,.05)*town*town*night*max(.6,n.y);
      if(mode==7||mode==14)result+=night*vec3(.115,.057,.023);
      if(mode==1||mode==10){
        float v=1.-smoothstep(.2,2.45,length(abs(p.xz-vec2(.0,.0))-vec2(4.03,3.52)));
        result+=vec3(.21,.116,.02)*v*night;
      }
    }
    if(mode==3||mode==4||mode==11||mode==15){
      float on=mode==11?party:mode==15?max(.36,activated):max(night,activated);
      if(mode==4)on=max(on,.47);
      vec3 lit=mode==3?vec3(1.,.765,.346):base;
      result=mix(result,lit*1.11+vec3(.075,.043,.0),min(1.,on));
      bloom=on*(mode==3?.49:1.);
    }
    if(mode==8||mode==13||mode==16){
      result=mix(result,base,mode==16?.34:mode==8?.49:.98);
      if(mode==13)bloom=.45;
    }
    if(mode==19)result=base;
    result=contactShade(result,p,n);
  }
  if(cityPlan&&n.y>.6&&(mode==1||mode==10||mode==2)){
    vec2 grid=abs(fract(p.xz)-.5)/max(fwidth(p.xz),vec2(.0001));
    float line=1.-smoothstep(.12,1.1,min(grid.x,grid.y));
    float visible=1.-smoothstep(.105,.388,max(fwidth(p.x),fwidth(p.z)));
    result=mix(result,vec3(.193,.381,.308),line*.325*visible);
  }
  vec3 mist=mix(vec3(.782,.897,.853),vec3(.162,.251,.425),night);
  result=mix(result,mist,edge*(mode==2?.5:.64));
  outColor=vec4(clamp(result,.0,1.),.15+.85*bloom);
}`;
  const quad=head+`
out vec2 uv;
void main(){
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(uv*2.-1.,0.,1.);
}`;
  const restorePass=head+common+feetShade+`
in vec2 uv;
uniform sampler2D scene,depth;
uniform highp sampler2DShadow movingMap;
uniform vec2 span;
uniform vec3 eye,over,across,focus;
out vec4 outColor;
void main(){
  ivec2 xy=ivec2(gl_FragCoord.xy);
  float d=texelFetch(depth,xy,0).r;
  gl_FragDepth=d;
  vec4 c=texelFetch(scene,xy,0);
  vec2 p2=(uv-.5)*span;
  vec3 p=focus+p2.x*across+p2.y*over-eye*((d-.5)*128.);
  c.rgb=contactShade(c.rgb,p,vec3(0.,1.,0.));
  vec3 at=solar(p)*.5+.5;
  float mv=texture(movingMap,at-vec3(0.,0.,.00069));
  if(c.a>.07&&max(abs(at.x-.5),abs(at.y-.5))<.49)c.rgb*=1.-(1.-mv)*(.25-.13*night);
  outColor=c;
}`;
  const lightPass=head+`
in vec2 uv;
uniform sampler2D depth,scene;
uniform vec2 pix,span;
uniform float quality;
out vec4 result;
float z(vec2 v){return (texture(depth,v).x-.5)*128.;}
void main(){
  float d=z(uv);
  vec2 sx=vec2(pix.x,0.),sy=vec2(0.,pix.y);
  float wx=pix.x*span.x;
  float l=d-z(uv-sx),r=z(uv+sx)-d,t=z(uv+sy)-d,b=d-z(uv-sy);
  vec3 n=normalize(vec3(abs(l)<abs(r)?l:r,abs(t)<abs(b)?t:b,wx));
  vec2 dir=vec2(.819,.574);
  float ao=0.;vec3 glow=vec3(0.);
  int count=quality>.5?16:9;
  for(int k=0;k<16;k++){
    if(k>=count)break;
    float f=(float(k)+.87)/float(count);
    vec2 off=dir*(.035+.65*f*f);
    vec2 s=uv+off/span;
    float dd=d-z(s);
    vec3 diff=vec3(off,dd);
    float len=length(diff);
    ao+=max(0.,dot(n,diff)/len-.068-.017/len)*max(0.,1.-len*1.16);
    vec4 g=texture(scene,uv+dir*(.035+f*.87)/span);
    glow+=g.rgb*max(0.,(g.a-.15)/.85)*(1.-.8*f);
    dir=mat2(-.737369,.67549,-.67549,-.737369)*dir;
  }
  result=vec4(clamp(2.2*ao/float(count),0.,.62),glow*2./float(count));
}`;
  const finish=head+`
in vec2 uv;
uniform sampler2D scene,field;
uniform vec2 pix;
uniform float night,quality;
out vec4 outColor;
void main(){
  vec4 c=texture(scene,uv);
  if(c.a<.001){outColor=vec4(c.rgb,1.);return;}
  c.a=max(0.,(c.a-.15)/.85);
  vec2 x=vec2(2.2*pix.x,0.),y=vec2(0.,2.2*pix.y);
  vec4 a=texture(field,uv)*.36+.16*(texture(field,uv+x)+texture(field,uv-x)+texture(field,uv+y)+texture(field,uv-y));
  vec3 b=c.rgb*(1.-a.x*vec3(.83,.895,.834)*(1.-c.a*.84));
  b+=a.yzw*vec3(1.,.854,.608)*(.21+night*.51);
  float v=length((uv-.5)*vec2(1.,.89));
  b*=1.02-.085*smoothstep(.3,.77,v);
  b=mix(vec3(dot(b,vec3(.299,.587,.114))),b,1.069);
  b+=vec3(.006,.005,.002);
  outColor=vec4(b,1.);
}`;
  function create(canvas){
    const gl=canvas.getContext('webgl2',{antialias:false,alpha:false,preserveDrawingBuffer:false,powerPreference:'high-performance'});
    if(!gl)throw Error('需要开启浏览器的 WebGL 2 硬件加速。');
    const G=gl,tex=G.TEXTURE_2D,fb=G.FRAMEBUFFER;
    // Start loading the existing sprite sheets while the driver links the
    // programs. Reuse identical stages and only ask for status after all
    // compile/link requests have been queued.
    let ready=People.atlas();
    ready.catch(()=>{}); // Also safe if context creation stops before papers().
    const stages=new Map(),programs=[];
    function program(vert,frag){
      const p=G.createProgram();
      for(const [type,code] of [[G.VERTEX_SHADER,vert],[G.FRAGMENT_SHADER,frag]]){
        let s=stages.get(code);
        if(!s){
          s=G.createShader(type);G.shaderSource(s,code);G.compileShader(s);
          stages.set(code,s)
        }
        G.attachShader(p,s);
      }
      G.linkProgram(p);
      const record={p,u:{}};
      programs.push(record);return record
    }
    const shadow=program(sunlight,head+'\nvoid main(){}'),main=program(mainVert,mainFrag),cards=program(mainVert,paperFrag),lighting=program(quad,lightPass),end=program(quad,finish),restore=program(quad,restorePass);
    for(const {p,u} of programs){
      if(!G.getProgramParameter(p,G.LINK_STATUS)){
        const bad=Array.from(stages.values()).filter(s=>!G.getShaderParameter(s,G.COMPILE_STATUS));
        throw Error(bad.map(s=>G.getShaderInfoLog(s)).join('\n')||G.getProgramInfoLog(p));
      }
      const n=G.getProgramParameter(p,G.ACTIVE_UNIFORMS);
      for(let i=0;i<n;i++){
        const key=G.getActiveUniform(p,i).name;u[key]=G.getUniformLocation(p,key);
      }
      G.useProgram(p);
      for(const [id,k] of ['poses','sunMap','scene','depth','field','paper','movingMap'].entries())if(u[k])G.uniform1i(u[k],id);
    }
    for(const shader of stages.values())G.deleteShader(shader);
    stages.clear();
    // Rooms and the planning model share shaders, render targets and the
    // paper texture. Keep the town's immutable buffers alive while visiting.
    const empty=G.createVertexArray();
    let vao,V,I,parked;
    function buffers(){
      vao=G.createVertexArray();V=G.createBuffer();I=G.createBuffer();
      G.bindVertexArray(vao);
      G.bindBuffer(G.ARRAY_BUFFER,V);G.bindBuffer(G.ELEMENT_ARRAY_BUFFER,I);
      for(let i=0;i<4;i++){G.enableVertexAttribArray(i);G.vertexAttribPointer(i,3,G.FLOAT,false,48,i*12)}
      G.bindVertexArray(null);
    }
    buffers();
    function visit(map){
      if(!parked){
        parked={vao,V,I,poseTex,data,batches};
        buffers();poseTex=null;
      }
      set(map);
    }
    function resume(){
      if(!parked)return;
      G.deleteBuffer(V);G.deleteBuffer(I);G.deleteVertexArray(vao);
      if(poseTex)G.deleteTexture(poseTex);
      ({vao,V,I,poseTex,data,batches}=parked);parked=null;
      saved=previous='';sunDirty=true;
    }
    const texture=(w,h,format,filter=G.LINEAR)=>{
      const t=G.createTexture();G.bindTexture(tex,t);
      G.texStorage2D(tex,1,format,w,h);
      G.texParameteri(tex,G.TEXTURE_MAG_FILTER,filter);G.texParameteri(tex,G.TEXTURE_MIN_FILTER,filter);
      for(const axis of [G.TEXTURE_WRAP_S,G.TEXTURE_WRAP_T])G.texParameteri(tex,axis,G.CLAMP_TO_EDGE);
      return t;
    };
    function bind(index,t){G.activeTexture(G.TEXTURE0+index);G.bindTexture(tex,t)}
    function check(name){
      const status=G.checkFramebufferStatus(fb);
      if(status!==G.FRAMEBUFFER_COMPLETE)throw Error(name+' incomplete framebuffer '+status);
    }
    const dim=Math.min(2048,G.getParameter(G.MAX_TEXTURE_SIZE));
    function shadows(d){
      const map=texture(d,d,G.DEPTH_COMPONENT24);
      G.texParameteri(tex,G.TEXTURE_COMPARE_MODE,G.COMPARE_REF_TO_TEXTURE);G.texParameteri(tex,G.TEXTURE_COMPARE_FUNC,G.LEQUAL);
      const f=G.createFramebuffer();G.bindFramebuffer(fb,f);
      G.framebufferTexture2D(fb,G.DEPTH_ATTACHMENT,tex,map,0);G.drawBuffers([G.NONE]);G.readBuffer(G.NONE);
      check('sun');
      return {f,d,map};
    }
    const sunLayer=shadows(dim),movingLayer=shadows(Math.min(dim,1024));
    let batches,sunDirty=true,drawn=0,shadowTriangles=0;
    const sun=unit([-.57,.91,.43]),side=unit(cross([0,1,0],sun)),high=cross(sun,side);
    const maxSamples=Math.min(4,G.getParameter(G.MAX_SAMPLES));
    let data,poseTex,sceneF,scene,depth,fieldF,field,msF,w=0,h=0,w2,h2,cheap=false,frames=0;
    const bins=[];
    let paperTex,stillF,stillColor,stillDepth,previous='',saved='',reused=0;
    async function papers(signal){
      if(paperTex)return;
      const {W,H,rows,extras}=await ready;ready=null;
      if(signal?.aborted||G.isContextLost())return;
      const kind=G.TEXTURE_2D_ARRAY,count=rows.reduce((n,b)=>n+b.n,0)+extras.length;
      if(count>G.getParameter(G.MAX_ARRAY_TEXTURE_LAYERS))throw Error('纸片图集超过设备上限');
      paperTex=G.createTexture();G.activeTexture(G.TEXTURE0+5);
      G.bindTexture(kind,paperTex);
      G.texStorage3D(kind,1+Math.floor(Math.log2(Math.max(W,H))),G.RGBA8,W,H,count);
      G.pixelStorei(G.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
      // WebGL2 reads consecutive array layers from one vertical strip.
      // Keep copies pixel-aligned, in source order, with premultiplied edges.
      const capacity=Math.max(1,Math.min(8,Math.floor(G.getParameter(G.MAX_TEXTURE_SIZE)/H)));
      const plate=document.createElement('canvas');plate.width=W;plate.height=H*capacity;
      const ctx=plate.getContext('2d',{willReadFrequently:true});
      let frame=0,filled=0;
      function flush(){
        if(!filled)return;
        G.texSubImage3D(kind,0,0,0,frame,W,H,filled,G.RGBA,G.UNSIGNED_BYTE,plate);
        frame+=filled;filled=0;ctx.clearRect(0,0,plate.width,plate.height)
      }
      let slice=performance.now();
      for(const b of rows)for(let i=0;i<b.n;i++){
        ctx.drawImage(b.image,W*i,0,W,H,0,H*filled,W,H);
        if(++filled!==capacity)continue;
        flush();
        if(frame<count&&performance.now()-slice>22){
          if(globalThis.scheduler?.yield)await scheduler.yield();
          else await new Promise(resolve=>setTimeout(resolve,0));
          if(signal?.aborted||G.isContextLost())return;
          slice=performance.now();
        }
      }
      for(const draw of extras){
        ctx.save();ctx.translate(0,H*filled);draw(ctx);ctx.restore();
        if(++filled===capacity)flush()
      }
      flush();
      if(frame!==count)throw Error('Incomplete paper atlas');
      plate.width=plate.height=1;
      G.pixelStorei(G.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
      G.texParameteri(kind,G.TEXTURE_MIN_FILTER,G.LINEAR_MIPMAP_LINEAR);
      G.texParameteri(kind,G.TEXTURE_MAG_FILTER,G.LINEAR);
      G.texParameteri(kind,G.TEXTURE_WRAP_S,G.CLAMP_TO_EDGE);G.texParameteri(kind,G.TEXTURE_WRAP_T,G.CLAMP_TO_EDGE);
      G.generateMipmap(kind);
    }
    function set(map){
      data=map;
      batches=TownBatches.split(map);sunDirty=true;saved=previous='';
      const vertices=map.vertex.subarray(0,map.used*12),elements=batches.buffer;
      for(let i=0;i<vertices.length;i++)if(!Number.isFinite(vertices[i]))throw Error('non-finite mesh coordinate');
      if(map.joints.length>G.getParameter(G.MAX_TEXTURE_SIZE))throw Error('Too many moving parts');
      G.bindVertexArray(vao);
      G.bindBuffer(G.ARRAY_BUFFER,V);G.bufferData(G.ARRAY_BUFFER,vertices,G.STATIC_DRAW);
      G.bindBuffer(G.ELEMENT_ARRAY_BUFFER,I);G.bufferData(G.ELEMENT_ARRAY_BUFFER,elements,G.STATIC_DRAW);
      G.bindVertexArray(null);
      if(poseTex)G.deleteTexture(poseTex);
      G.activeTexture(G.TEXTURE0);poseTex=texture(5,map.joints.length,G.RGBA32F,G.NEAREST);
      map.vertex=null;map.index=null;batches.buffer=null;
    }
    function size(width,height,q=1){
      const lw=Math.max(4,Math.round(width)),lh=Math.max(4,Math.round(height));
      if(w===lw&&h===lh&&cheap===(q<.7))return;
      cheap=q<.7;w=lw;h=lh;
      w2=Math.round(w/(cheap?3:2));h2=Math.round(h/(cheap?3:2));
      canvas.width=w;canvas.height=h;
      for(const [method,item] of bins)G[method](item);bins.length=0;
      function buffer(){const b=G.createFramebuffer();G.bindFramebuffer(fb,b);bins.push(['deleteFramebuffer',b]);return b}
      function put(w,h,type,mode,slot){
        const t=texture(w,h,type,mode);G.framebufferTexture2D(fb,slot,tex,t,0);bins.push(['deleteTexture',t]);return t;
      }
      G.activeTexture(G.TEXTURE0);
      sceneF=buffer();
      scene=put(w,h,G.RGBA8,G.LINEAR,G.COLOR_ATTACHMENT0);depth=put(w,h,G.DEPTH_COMPONENT24,G.NEAREST,G.DEPTH_ATTACHMENT);
      check('scene');fieldF=buffer();field=put(w2,h2,G.RGBA8,G.LINEAR,G.COLOR_ATTACHMENT0);check('light');
      msF=null;previous=saved='';
      stillF=buffer();
      stillColor=put(w,h,G.RGBA8,G.NEAREST,G.COLOR_ATTACHMENT0);
      stillDepth=put(w,h,G.DEPTH_COMPONENT24,G.NEAREST,G.DEPTH_ATTACHMENT);check('postcard');
      if(!cheap&&maxSamples>=2){
        msF=buffer();
        for(const [format,slot] of [[G.RGBA8,G.COLOR_ATTACHMENT0],[G.DEPTH_COMPONENT24,G.DEPTH_ATTACHMENT]]){
          const b=G.createRenderbuffer();bins.push(['deleteRenderbuffer',b]);
          G.bindRenderbuffer(G.RENDERBUFFER,b);
          G.renderbufferStorageMultisample(G.RENDERBUFFER,maxSamples,format,w,h);
          G.framebufferRenderbuffer(fb,slot,G.RENDERBUFFER,b);
        }
        check('multisample');
      }
      G.bindFramebuffer(fb,null);
    }
    function render(camera,tm,night,party,exact=false){
      if(!w||!data||G.isContextLost())return;
      const u3=(l,v)=>G.uniform3fv(l,v);
      function submit(first,n){
        if(n){drawn+=n;G.drawElements(G.TRIANGLES,n,G.UNSIGNED_INT,first*4)}
      }
      const entry=data.entry||[0,2,0];
      if(entry[1]!==data.lastBuild){sunDirty=true;data.lastBuild=entry[1]}
      function geometry(shader){
        const {u,p}=shader;G.useProgram(p);
        u3(u.settle,entry);
        if(shader===cards){
          u3(u.eye,camera.eye);u3(u.over,camera.top);u3(u.across,camera.right);u3(u.focus,camera.center);
          G.uniform2f(u.span,camera.w,camera.h);
          G.uniform1f(u.night,night);G.uniform1f(u.tm,tm);return;
        }
        G.uniform1f(u.tm,tm);G.uniform1f(u.sunRadius,data.sunRadius||17.5);u3(u.sun,sun);u3(u.side,side);u3(u.high,high);
        if(shader===main){
          u3(u.eye,camera.eye);u3(u.over,camera.top);u3(u.across,camera.right);u3(u.focus,camera.center);
          G.uniform2f(u.span,camera.w,camera.h);
          G.uniform1f(u.night,night);G.uniform1f(u.party,party);
          G.uniform1i(u.populated,data.people||0);u3(u['feet[0]'],data.feet||zeroFeet);
          G.uniform1f(u.quality,cheap?0:1);G.uniform1i(u.cityPlan,data.planGrid?1:0);
        }
      }
      G.bindVertexArray(vao);
      bind(0,poseTex);
      G.texSubImage2D(tex,0,0,0,5,data.joints.length,G.RGBA,G.FLOAT,data.matrices());
      G.enable(G.DEPTH_TEST);G.depthFunc(G.LEQUAL);
      drawn=0;
      geometry(shadow);
      function shade(layer,first,n){
        G.bindFramebuffer(fb,layer.f);G.viewport(0,0,layer.d,layer.d);
        G.clear(G.DEPTH_BUFFER_BIT);submit(first,n);
      }
      if(sunDirty){shade(sunLayer,0,batches.statics);sunDirty=false}
      // Doors and sails use a lightweight depth map updated in phase with the view.
      shade(movingLayer,batches.effects.first,batches.effects.length);
      shadowTriangles=drawn/3;
      const key=[camera.w,camera.yaw,camera.pitch,...camera.center,night,data.planGrid,entry[1]].join('/');
      const cache=previous===key;previous=key;
      const target=msF||sceneF;
      function resolve(source,destination){
        G.bindFramebuffer(G.READ_FRAMEBUFFER,source);
        G.bindFramebuffer(G.DRAW_FRAMEBUFFER,destination);
        G.blitFramebuffer(0,0,w,h,0,0,w,h,G.COLOR_BUFFER_BIT|G.DEPTH_BUFFER_BIT,G.NEAREST);
      }
      G.viewport(0,0,w,h);
      bind(1,sunLayer.map);bind(6,movingLayer.map);
      // Cache only static geometry after two matching views. Orthographic world
      // coordinates can be reconstructed from one depth value per pixel.
      if(!cache||saved!==key){
        G.bindFramebuffer(fb,target);
        G.clearColor(.61,.84,.88,.15);G.clear(G.COLOR_BUFFER_BIT|G.DEPTH_BUFFER_BIT);
        geometry(main);
        G.uniform1i(main.u.baseOnly,cache?1:0);
        if(cache)u3(main.u['feet[0]'],zeroFeet);
        batches.ranges(camera,submit);
        if(cache){resolve(target,stillF);saved=key}
      }
      if(cache){
        reused++;
        G.bindFramebuffer(fb,target);G.bindVertexArray(empty);
        bind(2,stillColor);bind(3,stillDepth);
        const {p,u}=restore;G.useProgram(p);
        G.uniform1f(u.sunRadius,data.sunRadius||17.5);u3(u.sun,sun);u3(u.side,side);u3(u.high,high);
        u3(u.eye,camera.eye);u3(u.over,camera.top);u3(u.across,camera.right);u3(u.focus,camera.center);
        G.uniform2f(u.span,camera.w,camera.h);G.uniform1f(u.night,night);
        G.uniform1i(u.populated,data.people||0);u3(u['feet[0]'],data.feet||zeroFeet);
        G.depthFunc(G.ALWAYS);G.drawArrays(G.TRIANGLES,0,3);G.depthFunc(G.LEQUAL);
        G.bindVertexArray(vao);geometry(main);G.uniform1i(main.u.baseOnly,0);
      }
      submit(batches.statics,batches.paper.first-batches.statics);
      if(batches.paper.length){geometry(cards);submit(batches.paper.first,batches.paper.length)}
      G.disable(G.DEPTH_TEST);
      if(msF)resolve(msF,sceneF);
      G.bindVertexArray(empty);bind(2,scene);bind(3,depth);
      G.bindFramebuffer(fb,fieldF);G.viewport(0,0,w2,h2);G.useProgram(lighting.p);
      G.uniform2f(lighting.u.pix,1/w,1/h);G.uniform2f(lighting.u.span,camera.w,camera.h);G.uniform1f(lighting.u.quality,cheap?0:1);
      G.drawArrays(G.TRIANGLES,0,3);
      G.bindFramebuffer(fb,null);G.viewport(0,0,w,h);G.useProgram(end.p);
      bind(4,field);G.uniform2f(end.u.pix,1/w,1/h);G.uniform1f(end.u.night,night);
      G.drawArrays(G.TRIANGLES,0,3);G.bindVertexArray(null);
      if(++frames===1){
        const code=G.getError();if(code!==G.NO_ERROR)throw Error('WebGL error '+code);
      }
    }
    const zeroFeet=new Float32Array(48);
    return {set,visit,resume,size,render,papers,stats:()=>({w,h,cheap,frames,triangles:data.ni/3,vertices:data.used,joints:data.joints.length,msaa:msF?maxSamples:0,submitted:drawn/3,shadowTriangles,reused})};
  }
  return {create};
})();


export {HarborGL};
