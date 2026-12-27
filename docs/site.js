'use strict';
(()=>{
 const en=document.documentElement.lang==='en';
  const town=document.querySelector('#town-request'),feedback=document.querySelector('#town-status');
  if(town&&feedback){
  const [link,install]=town.value.split('\n');
  const dev=en?'Continue developing AI Collab Hub. Check the handoff and my local changes first.':'接着开发这个协作中心，先核对公开进度和本机改动。';
  const tabs=[...document.querySelectorAll('[data-town]')];
  for(const tab of tabs)tab.addEventListener('click',()=>{
    for(const item of tabs)item.setAttribute('aria-pressed',String(item===tab));
    town.value=link+'\n'+(tab.dataset.town==='dev'?dev:install);
    feedback.textContent=tab.dataset.town==='dev'?(en?'Add the change you want after pasting.':'粘贴后补上你想改的功能。'):(en?'Setup sends no tasks.':'安装和连接不会发起任务。')
  });
  async function copyTown(only){
    const value=only?link:town.value;
    try{
      await navigator.clipboard.writeText(value);
      feedback.textContent=en?'Copied. Paste into your local assistant.':'已复制，粘贴给本机助手就好。'
    }catch{
      town.focus();town.setSelectionRange(0,value.length);
      feedback.textContent=en?'Press Ctrl+C to copy the selection.':'已选中文字，按 Ctrl+C 复制。'
    }
  }
  document.querySelector('#town-copy').addEventListener('click',()=>copyTown(false));
  document.querySelector('#town-link').addEventListener('click',()=>copyTown(true));
  }
 const speakers=en?['White Dragon','Lady Claude','Star Kitty','Blue Whale']:['白龙','小克','小星','小鲸'];
 const field=document.querySelector('#prompt'), status=document.querySelector('#status');
 document.querySelector('#copy').addEventListener('click',async()=>{
  try{await navigator.clipboard.writeText(field.value);status.textContent=en?'Copied. Paste this into your local client and review before sending.':'已复制。请粘贴到本机 AI 客户端，检查后发送。'}
  catch{field.focus();field.select();status.textContent=en?'Request selected. Press Ctrl+C to copy.':'指令已选中，请按 Ctrl+C 复制。'}
 });
 const lines=en?{
   codex:['Saved you a seat. My tail moved over all by itself.','Blushing? Objection. My tail is inadmissible evidence.'],
   claude:['Stay for tea? Oh, all right. I just want your company.','I hereby dub thee Duke of Headpats.'],
   gemini:['You’re remarkably, remarkably good at cat pats!','Playing with yarn? I’m following a plot thread.'],
   deepseek:['Human. One, I’m a whale. Two, more rice.','One bowl is plenty. Please upgrade it to a basin.']
 }:{
   codex:['我先把椅子搬来。……尾巴也要一个位置。','我来排时间。谁把「摸龙角」也写进流程了？'],
   claude:['茶泡好了。议程最后那十分钟，留给大家聊天好吗？','书签先借你。还的时候，顺便说说你最喜欢哪一页。'],
   gemini:['等一下！我发现了一个能让全场举手的问题。','谁说我在玩毛线？我在找故事的线头。'],
   deepseek:['我是鲸。……这碗饭确实是我的。','我在这里负责试吃和预览，还不接任务哦。']
 };
 const speaks=document.querySelector('#hello'), party=document.querySelector('.party');
 const buddies=party.querySelectorAll('.buddy');
 let speaker=buddies[0];
 function pointToSpeaker(){
   // The bubble is narrower than the row. Aim at the button, not its moving artwork.
   const box=speaker.getBoundingClientRect();
   const x=box.left+box.width/2-speaks.getBoundingClientRect().left-speaks.clientLeft;
   speaks.style.setProperty('--speaker-x',x+'px');
 }
 buddies.forEach((button,i)=>{
   const id=button.dataset.id;
   const svg=id==='deepseek'?window.Whale.draw('meet'):window.PetArt.draw(id,'meet');
   button.querySelector('.pet-art').innerHTML=svg.replace(/href="\/([a-z0-9-]+)\.png"/g,(_,name)=>'href="art/'+({codex:'white-dragon',claude:'claude-amber'}[name]||name)+'.png"');
   let turn=i===0?1:0;
   button.addEventListener('click',()=>{
     speaker=button;
     speaks.querySelector('b').textContent=speakers[i];
     speaks.querySelector('span').textContent=lines[id][turn++%2];
     pointToSpeaker();
     if(!matchMedia('(prefers-reduced-motion: reduce)').matches)window.PetArt.respond(button);
   });
 });
 pointToSpeaker();
 if(window.ResizeObserver){
   const resize=new ResizeObserver(pointToSpeaker);
   resize.observe(party);
   resize.observe(speaks);
 }else window.addEventListener('resize',pointToSpeaker);
})();
