// The English shortcut and local index both open the guide without starting a service.
(() => {
 const englishShortcut=document.documentElement?.hasAttribute?.('data-start-here');
 const local=location.protocol==='file:';
 if(!local&&!englishShortcut)return;
 if(local&&document.querySelector?.('meta[name="town-entry"]')?.content==='10'){
  const en=englishShortcut||location.search==='?lang=en'||(!location.search&&window.HubLocale?.en);
  location.replace('./快速开始.html#'+(en?'en':'zh'));return
 }
 const lang=englishShortcut||window.HubLocale?.en?'?lang=en':location.search==='?lang=zh'?'?lang=zh':'';
 const section=['#demo','#connect','#members'].includes(location.hash)?location.hash:'';
 location.replace((local?'./第一次使用.html':'./welcome.html')+lang+section);
})();
