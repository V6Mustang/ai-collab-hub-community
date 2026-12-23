'use strict';
(() => {
 const $ = id => document.getElementById(id);
 const idea = $('idea'), request = $('request'), feedback = $('feedback');
 const initial = feedback.textContent, play = document.querySelector('.play');
 const choices = [...document.querySelectorAll('[data-idea]')];
 const bookQuestions = ['哪一句让你停下来读了第二遍？','如果换你来写，你想改掉哪个结局？','哪一页让你想起了自己的经历？'];
 const examples = {
   dragon: {
     label: $('question').textContent, value: idea.value, limit: 80,
     goal: value => '每次点协作中心右下角的白龙（Codex），都让它说「'+value+'」。保留其他角色和工作提醒。请改面板里的桌宠，别只改官网演示。',
     check: $('tryIt').textContent, again: $('again').firstElementChild.textContent
   },
   reading: {
     label: '读书会上，你想先问大家什么？', value: bookQuestions[0], limit: 100,
     goal: value => '在协作中心加一张读书会提问卡，第一题是「'+value+'」。准备几道不同的问题，点「换个问题」就换到下一题。',
     check: '打开 AI 给的预览，找找你写的第一题。点「换个问题」能看到下一题吗？还可以这样说。',
     again: '加一个「上一题」，我想回头看刚才的问题。'
   },
   todos: {
     label: '今天想完成哪些事？每行写一件。', value: '给花浇水\n选一本新书\n约朋友散步', limit: 160,
     goal: value => '在协作中心做一个待办清单，用我写的每一行做一项。勾选就划掉，再点一下能恢复，下面显示完成了几件。\n'+value,
     check: '打开 AI 给的预览，勾选一项，再取消。完成数量跟着变了吗？还可以这样说。',
     again: '把做完的移到下面，让我先看到没做的。'
   },
   mine: {
     label: '想到什么就写什么，半句话也行。', value: '', limit: 500,
     goal: value => '我的想法是「'+value+'」。如果还不够具体，先问我一个最关键的问题，等我回答再做。',
     check: '打开 AI 给的预览，按你平常的习惯试一次。哪一步最麻烦？把你希望看到的结果告诉它。',
     again: '我还说不清想要什么。给我两个简单的改法，让我挑一个。'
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
   return '我想用开源的 AI 协作中心做一个自己的小工具。我不会编程，请用日常的话跟我说。\n\n'+
     examples[mode].goal(value)+'\n\n'+
     '在我给你的空文件夹里，从 https://github.com/V6Mustang/ai-collab-hub-community 的 main 分支取全新源码，只改副本。不要碰原版、聊天、设置或私人文件。\n'+
     '先做个能点的小样。按仓库 AGENTS.md 用 node tools/preview.cjs 单独预览。试一下，给我链接，告诉我点哪里、怎么关。只用模拟数据，不连接其他 AI、不派单、不发布。文件夹非空、需要安装或遇到困难，先停下来问我。';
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
   if (mode === 'dragon') $('tap').textContent = '点点白龙，试试新台词';
   request.value = value ? build(value) : '';
   message(value ? initial : '先写一句你的想法，就能生成要发给 AI 的话。', false);
   if (mode === 'todos') showTasks(value);
   if (mode === 'reading') {
     bookIndex = 0;
     $('topic').textContent = value || '等你写下第一个问题。';
   }
   if (mode === 'dragon') $('speech').textContent = value || '想听我说什么？';
   if (mode === 'mine') $('speech').textContent = value ? '有主意啦！把它交给你的 AI 试试。' : '要不，从你每天最想省掉的一步开始？';
 }
 function select(key) {
   mode = key;
   const ex = examples[key];
   for (const button of choices) button.setAttribute('aria-pressed', String(button.dataset.idea === key));
   $('question').textContent = ex.label;
   idea.maxLength = ex.limit;
   idea.rows = key === 'todos' || key === 'mine' ? 3 : 2;
   idea.placeholder = key === 'mine' ? '比如，想要个安静的记事页，只留今天写的三件事。' : '在这里写一句试试';
   idea.value = ex.value;
   play.dataset.example = key;
   $('sampleTitle').textContent = key === 'mine' ? '白龙的小提示' : '效果预览';
   $('actor').hidden = key !== 'dragon' && key !== 'mine';
   $('tap').textContent = key === 'mine' ? '实际效果等你的 AI 做好后再看' : '点点白龙，试试新台词';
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
     message('先写一句想法，再点复制。');
     idea.focus();
     return;
   }
   $('manual').hidden = true;
   try {
     await navigator.clipboard.writeText(value);
     if (first) {
       if (request.value === value) message('已复制。现在打开你电脑上的 AI，粘贴后发送。');
     } else $('followStatus').textContent = '已复制这句，粘贴到刚才的聊天里就好。';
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
   if (mode === 'dragon') $('tap').textContent = '这句怎么样？改几个字再试试。';
   if (mode === 'mine') $('speech').textContent = '说不清也行，让 AI 先问你一个问题。';
 });
 select('dragon');
})();
