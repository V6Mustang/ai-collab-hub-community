'use strict';
(() => {
 const $ = id => document.getElementById(id);
 const idea = $('idea'), request = $('request'), feedback = $('feedback');
 const initial = feedback.textContent, play = document.querySelector('.play');
 const choices = [...document.querySelectorAll('[data-idea]')];
 const bookQuestions = ['哪一句让你停下来读了第二遍？','要是让你来写，结尾会有什么不同？','哪一页让你想起了自己的经历？'];
 const examples = {
   dragon: {
     label: $('question').textContent, value: idea.value, limit: 80,
     goal: value => '我想给协作中心右下角的白龙（Codex）换句台词。以后每次点它，气泡里就写「'+value+'」。请改我电脑上这份新副本里的桌宠。官网演示、其他角色和工作提醒都保持原样。',
     check: $('tryIt').textContent, again: $('again').firstElementChild.textContent
   },
   reading: {
     label: '读书会刚开场，你想拿哪个问题暖暖场？', value: bookQuestions[0], limit: 100,
     goal: value => '我想在协作中心放张读书会提问卡。第一题就问「'+value+'」。再帮我想几道，点「换个问题」就能接着聊。',
     check: '打开 AI 发来的链接，看看第一题对不对。点一下「换个问题」。要是大家还想聊上一题呢？',
     again: '刚才那题挺有意思的，加个「上一题」让我翻回去吧。'
   },
   todos: {
     label: '今晚还有哪几件事没办？一行写一件。', value: '给花浇水\n选一本新书\n约朋友散步', limit: 160,
     goal: value => '我老忘些零碎事，想在协作中心加张清单。下面每行是一件事。打个勾就划掉，再点一下能恢复。底下帮我数数做完了几件。\n'+value,
     check: '打开 AI 发来的链接，勾掉一件事，再把勾去掉。底下的数字跟着变了吗？清单长了，还可以让它帮你排一排。',
     again: '勾完的都放到最下面吧，我想一眼就看到还剩什么。'
   },
   mine: {
     label: '还没想好？先说说哪一步最麻烦。', value: '', limit: 500,
     goal: value => '我想做的东西大概是这样。\n'+value+'\n要是有哪儿没说清楚，先问我一句，等我回答了再动手。',
     check: '打开 AI 发来的链接，照平时的习惯用一回。比如想睡前记两句，打开却满屏都是按钮，那就直接说。',
     again: '有点挤，先只留个写字的地方和一个保存按钮吧。'
   }
 };
 let mode = 'dragon', bookIndex = 0;
 const dragon = $('dragon');
 if (window.PetArt && window.PetParts) {
   const svg = window.PetArt.draw('codex','tutorial');
   dragon.querySelector('.pet-art').innerHTML = svg.replace(/href="\/([a-z0-9-]+)\.png"/g, (_, name) =>
      'href="art/'+(name === 'codex' ? 'white-dragon' : name)+'.png"');
 } else {
   dragon.textContent = '点我试试';
 }
 function message(text, active = true) {
   feedback.textContent = text;
   feedback.toggleAttribute('data-active', active);
 }
 function showRequest(open) {
   request.hidden = !open;
   $('show').setAttribute('aria-expanded', String(open));
 }
 function build(value) {
   return '我想给自己改一版 AI 协作中心。我不会写代码，麻烦用我能听懂的话跟我讲。\n\n'+
     examples[mode].goal(value)+'\n\n'+
     '请先确认我打开的是空文件夹，再从 https://github.com/V6Mustang/ai-collab-hub-community 的 main 分支取一份全新源码。只改这份副本，别碰原版、聊天记录、设置和私人文件。\n'+
     '按仓库 AGENTS.md 的说明，用 node tools/preview.cjs 单独预览。你先试一下，再把链接给我，告诉我点哪里、怎么停。只用模拟数据，不连接其他 AI、不派单、不发布。要是文件夹里已经有东西、需要安装软件或遇到困难，先停下来问我。';
 }
 function showTasks(value) {
   const rows = value.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
   const list = $('list');
   list.replaceChildren();
   for (const row of rows) {
     const label = document.createElement('label'), box = document.createElement('input'), text = document.createElement('span');
     box.type = 'checkbox';
     text.textContent = row;
     label.append(box,text);
     list.append(label);
   }
   countTasks();
 }
 function countTasks() {
   const boxes = $('list').querySelectorAll('input');
   $('count').textContent = boxes.length ? '已完成 '+[...boxes].filter(el => el.checked).length+' / '+boxes.length+' 件' : '写下一件事，再勾选试试。';
 }
 function update() {
   const value = idea.value.trim();
   examples[mode].value = idea.value;
   if (mode === 'dragon') $('tap').textContent = '改几个字，再点点我。';
   request.value = value ? build(value) : '';
   message(value ? initial : '写一句就行，剩下的我帮你补上。', false);
   if (mode === 'todos') showTasks(value);
   if (mode === 'reading') {
     bookIndex = 0;
     $('topic').textContent = value || '等你写下第一个问题。';
   }
   if (mode === 'dragon') $('speech').textContent = value || '想听我说什么？';
   if (mode === 'mine') $('speech').textContent = value ? '这就够啦。要是没说清楚，让 AI 接着问你。' : '你每天最想省掉哪一步？';
 }
 function select(key) {
   mode = key;
   const ex = examples[key];
   for (const button of choices) button.setAttribute('aria-pressed', String(button.dataset.idea === key));
   $('question').textContent = ex.label;
   idea.maxLength = ex.limit;
   idea.rows = key === 'todos' || key === 'mine' ? 3 : 2;
   idea.placeholder = key === 'mine' ? '比如，我想睡前花一分钟记三件小事。具体长啥样，我还没想好。' : '在这里写一句试试';
   idea.value = ex.value;
   play.dataset.example = key;
   $('sampleTitle').textContent = key === 'mine' ? '白龙的小提示' : '在这里试试';
   $('actor').hidden = key !== 'dragon' && key !== 'mine';
   $('tap').textContent = key === 'mine' ? '等你的 AI 发来链接，就能试试你的点子了。' : '改几个字，再点点我。';
   $('book').hidden = key !== 'reading';
   $('tasks').hidden = key !== 'todos';
   $('tryIt').textContent = ex.check;
   $('again').firstElementChild.textContent = ex.again;
   $('followStatus').textContent = '';
   $('manual').hidden = true;
   update();
   if (key === 'mine') idea.focus();
 }
 async function copy(button) {
   const first = button === $('copyIdea');
   const value = first ? request.value : button.firstElementChild.textContent;
   if (!value) {
     message('这里还是空的，先写几个字吧。');
     idea.focus();
     return;
   }
   $('manual').hidden = true;
   try {
     await navigator.clipboard.writeText(value);
     if (first) {
       if (request.value === value) message('复制好了。照第 2 步打开空文件夹，再粘到 AI 的聊天框里。');
     } else $('followStatus').textContent = '复制好了，回到刚才的聊天里，粘贴后发给它。';
   } catch {
     const field = first ? request : $('manual');
     if (first) showRequest(true);
     else { field.hidden = false; field.value = value; }
     field.focus();
     field.select();
     const hint = '文字已选中，请按 Ctrl+C 或长按复制。';
     if (first) message(hint);
     else $('followStatus').textContent = hint;
   }
 }
 for (const button of choices) button.addEventListener('click', () => select(button.dataset.idea));
 for (const id of ['copyIdea','again','stop']) $(id).addEventListener('click', () => copy($(id)));
 $('show').addEventListener('click', () => showRequest(request.hidden));
 idea.addEventListener('input', update);
 $('list').addEventListener('change', countTasks);
 $('draw').addEventListener('click', () => {
   bookIndex = (bookIndex+1) % bookQuestions.length;
   $('topic').textContent = bookIndex ? bookQuestions[bookIndex] : idea.value.trim() || bookQuestions[0];
 });
 dragon.addEventListener('click', () => {
   if (window.PetArt && !matchMedia('(prefers-reduced-motion: reduce)').matches) window.PetArt.respond(dragon);
   if (mode === 'dragon') $('tap').textContent = '像我会说的话吗？';
   if (mode === 'mine') $('speech').textContent = '比如，睡前记两句，我想打开就能写。';
 });
 select('dragon');
})();
