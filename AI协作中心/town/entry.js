'use strict';
// This small bridge is the only town code loaded with the dashboard.
globalThis.HubTown=(()=>{
  const en=!!globalThis.HubLocale?.en;
  const tr=(cn,uk)=>en?uk:cn;
  let read,active,progress;
  const button=(flow=false)=>{
    const label=flow?tr('在小镇看完整流程','Watch full run in town'):tr('在小镇中观看','Watch in town');
    return '<button type="button" class="watchTown" data-town-open aria-haspopup="dialog">'+
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11 12 3l9 8M5 10v10h14V10M10 20v-6h4v6M16 6V3h3v5"/></svg>'+label+'</button>';
  };
  const load=()=>import('/town/watch.mjs');
  function close(){
    const current=active;if(!current)return;
    active=null;
    const {player,dialog,host,controller,opener}=current;
    if(player)progress=player.dispose();
    controller.abort();
    if(dialog.open)dialog.close();
    host.remove();
    if(!document.querySelector('dialog[open]')){
      const b=opener.isConnected?opener:document.querySelector('[data-town-open]');
      b?.focus({preventScroll:true});
    }
  }
  function failed(current,owner=false){
    if(active!==current)return;
    current.controller.abort();
    current.player?.dispose();current.player=null;
    current.dialog.replaceChildren(current.back,current.message);
    current.dialog.className='loading';
    current.message.textContent=owner?tr('暂时无法核对所属流程，请返回这一步查看原任务。','Cannot verify this workflow. Return to the original step to review it.'):tr('三维画面加载失败。请使用支持 WebGL 2 的浏览器，或返回任务查看回复。','The 3D view could not load. Use a WebGL 2 browser or return to the task to read replies.');
    current.message.setAttribute('role','alert');
    current.back.focus({preventScroll:true});
  }
  // A workflow child is a private queue record, not necessarily a posted
  // message. Resolve its parent only while viewing. Coalesce duplicate
  // notifications and reject results for an old scope or a closed dialog.
  async function ownerFrame(current,input){
    if(input.scope!==current.scope)return null;
    const attach=parent=>{
      if(!parent)return null;
      const {readOwner,atOwner,flowFiles,...rest}=input;
      return {...rest,item:parent,deliveries:flowFiles?.(parent)||[],pointAt:spot=>atOwner(spot,parent)}
    };
    if(!input.connected)return attach(current.confirmed);
    if(!current.request||current.rev!==input.rev){
      current.rev=input.rev;
      current.request=input.readOwner(current.controller.signal);
    }
    const request=current.request,parent=await request;
    if(active!==current||current.controller.signal.aborted||request!==current.request)return null;
    if(!parent)return null;
    current.confirmed=parent;
    return attach(parent)
  }
  function changed(){
    const current=active;
    if(!current?.player)return;
    const revision=++current.revision;
    const apply=value=>{
      if(active!==current||current.revision!==revision||current.controller.signal.aborted)return;
      if(!value||!current.player.update(value))close();
    };
    try{
      const value=read();
      if(!value||value.scope!==current.scope){close();return}
      if(!value.readOwner){apply(value);return}
      void ownerFrame(current,value).then(apply).catch(()=>{
        if(active!==current||current.revision!==revision)return;
        current.request=null;
        if(current.confirmed){
          try{apply({...value,item:current.confirmed,connected:false,pointAt:null})}catch{failed(current,true)}
        }else failed(current,true)
      })
    }catch{failed(current)}
  }
  function style(root){
    return new Promise((resolve,reject)=>{
      const link=document.createElement('link');
      link.rel='stylesheet';link.href='/town/watch.css';
      link.onload=resolve;link.onerror=reject;root.append(link);
    });
  }
  async function open(opener){
    if(!read||active||document.querySelector('dialog[open]'))return;
    const first=read();if(!first?.item)return;
    const host=document.createElement('div');
    host.id='townPortal';
    const root=host.attachShadow({mode:'open'});
    const dialog=document.createElement('dialog');
    dialog.className='loading';dialog.id='townWatch';
    dialog.setAttribute('aria-label',tr('协作小镇','Collaboration town'));
    const back=document.createElement('button'),message=document.createElement('p');
    back.type='button';back.textContent=tr('返回任务','Back to task');back.onclick=close;
    message.textContent=tr('正在打开小镇…','Opening town…');
    message.setAttribute('role','status');
    const controller=new AbortController();
    const current=active={host,root,dialog,controller,opener,back,message,scope:first.scope,revision:0};
    dialog.append(back,message);
    const styled=style(root);
    root.append(dialog);document.body.append(host);
    dialog.showModal();
    const backOne=()=>{if(active===current&&!current.player?.back())close()};
    // Consecutive native close requests can produce a non-cancelable
    // cancel event. Handle keyboard dismissal before the browser proceeds.
    dialog.addEventListener('keydown',e=>{
      e.stopPropagation();
      if(e.key!=='Escape'||e.defaultPrevented||e.isComposing||e.keyCode===229)return;
      e.preventDefault();if(e.repeat)return;
      const target=e.target;
      if(target.matches?.('input[type=search]')&&target.value){
        target.value='';target.dispatchEvent(new Event('input',{bubbles:true}));return
      }
      backOne()
    });
    dialog.addEventListener('cancel',e=>{if(e.cancelable){e.preventDefault();backOne()}});
    dialog.addEventListener('close',()=>{if(active===current)close()},{once:true});
    // Native alerts can still open above this isolated viewer. No rerender of
    // the workspace, no request for another task, no second event stream.
    try{
      const [module]=await Promise.all([load(),styled]);
      if(active!==current)return;
      let latest=read();
      if(latest?.item?.id!==first.item.id||latest?.project!==first.project||latest.scope!==first.scope){close();return}
      if(latest.readOwner){
        try{latest=await ownerFrame(current,latest)}catch{failed(current,true);return}
        if(active!==current||controller.signal.aborted)return;
        if(!latest){failed(current,true);return}
      }
      const player=await module.mount(dialog,latest,{close,en,progress,signal:controller.signal,
        failed:()=>failed(current)});
      if(active!==current||controller.signal.aborted){player?.dispose();return}
      current.player=player;changed();
    }catch{failed(current)}
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest?.('[data-town-open]');
    if(b&&!b.disabled){e.preventDefault();void open(b)}
  });
  window.addEventListener('hashchange',()=>{close();progress=null});
  window.addEventListener('pagehide',close);
  return {button,connect(fn){read=fn},changed,close};
})();
