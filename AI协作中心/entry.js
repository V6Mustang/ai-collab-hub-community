// The English shortcut and local index both open the guide without starting a service.
(() => {
 const englishShortcut=document.documentElement?.hasAttribute?.('data-start-here');
 const local=location.protocol==='file:';
 if(!local&&!englishShortcut)return;
 const lang=englishShortcut||window.HubLocale?.en?'?lang=en':location.search==='?lang=zh'?'?lang=zh':'';
 const section=['#demo','#connect','#members'].includes(location.hash)?location.hash:'';
 location.replace((local?'./第一次使用.html':'./welcome.html')+lang+section);
})();
