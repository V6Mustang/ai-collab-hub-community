'use strict';
(()=>{
 const field=document.querySelector('#prompt'), status=document.querySelector('#status');
 document.querySelector('#copy').addEventListener('click',async()=>{
  try{await navigator.clipboard.writeText(field.value);status.textContent='已复制。请粘贴到本机 AI 客户端，检查后发送。'}
  catch{field.focus();field.select();status.textContent='指令已选中，请按 Ctrl+C 复制。'}
 });
 const lines={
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
     speaks.querySelector('b').textContent=['白龙','小克','小星','小鲸'][i];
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
