// A read-only journal inside the viewer. The caller supplies the viewer's own
// DOM helpers. Only a link explicitly chosen by the viewer can leave the town.
import {word} from './progress.mjs';
import {Signals} from './feedback.mjs';
const Bulletin=(()=>{
 function draw(body,run,actions,en,ui){
  const {el,attr,button,mark}=ui;
  const t=(zh,eng)=>en?eng:zh,d=run.snapshot,b=d.board;
  const member=id=>d.members.find(p=>p.id===id);
  const who=id=>member(id)?.name||'';
  const join=arr=>arr.join(en?', ':'、');
  const names=arr=>join(arr.map(who));
  const step=n=>t('第 '+n+' 步','Step '+n);
  const root=el('div','report',body);
  const title={
    split:['分别分工','Individual assignments'],independent:['独立答复','Independent replies'],
    auto:['自主分工','Autonomous work'],autoReview:['分工与互评','Assignments and reviews'],
    chat:['轮流发言','Group discussion'],review:['交叉评审','Peer review'],ask:['独立答复','Independent replies']
  }[b.kind]?.[+en]||t('任务进度','Task progress');
  const lead=el('div','boardLead',root);
  const leadIcon=el('div','boardIcon',lead);leadIcon.append(mark(b.individual?'mail':b.kind==='chat'?'chat':'board'));
  const intro=el('div','',lead);
  el('b','',intro,title);
  const ongoing=b.parallel.length,finish=b.rows.filter(r=>r.status==='done').length;
  const count=el('div','boardCount',intro);
  el('span','',count,d.archive?t(b.rows.length+' 条记录',b.rows.length+' events'):t('已收 '+finish+' 份回复',finish+' replies'));
  if(!d.complete&&ongoing)el('span','',count,t(ongoing+' 人处理中',ongoing+' active'));
  else if(b.decisions.length)el('span','',count,t('待决 '+d.facts.openQuestions,d.facts.openQuestions+' open'));
  else el('span','',count,word(d.status,en));
  if(b.rows.length&&(!d.archive||b.rows.length<=ui.windowSize)){
    const ledger=el('div','boardMeter',lead);
    for(const r of b.rows){
     const bar=el('span','',ledger);bar.dataset.state=r.problem?'error':r.status;
     bar.title=step(r.n)+' · '+who(r.who)+' · '+word(r.status,en);
    }
    attr(ledger,'aria-hidden','true');
  }
  const links=el('nav','boardLinks',root);
  attr(links,'aria-label',t('跳到议事板各节','Noticeboard sections'));
  const sections=[];
  function section(key,icon,title,short){
    const node=el('section','boardSection',root);
    node.dataset.section=key;
    const h=el('h3','',node);h.append(mark(icon),document.createTextNode(title));h.tabIndex=-1;
    sections.push({key,h,short:short||title});
    return node;
  }
  const tip=(node,text)=>el('p','boardTip',node,text);
  const jump=(node,spot,key)=>{
    if(!actions.pointAt||!d.connected)return;
    const link=button(node,'jumpOrigin','back',t('定位原单','Show in task'),()=>actions.pointAt(spot));
    link.dataset.key='origin-'+key;
    attr(link,'aria-label',t('返回并定位原单','Return to the task')+(spot?.n?' · '+step(spot.n):''));
  };
  const actionsFor=(node,r,detail=true)=>{
    if(!r)return;
    const footer=el('div','boardOps',node);
    if(detail&&r.status==='done'){
      const btn=button(footer,'boardReply','chat',t('读回复','Read reply'),()=>actions.reveal(r.key));
      btn.dataset.key='read-'+r.key+'-'+node.closest('section').dataset.section;
      if(d.complete||d.archive)button(footer,'locate','play',t('回看','Replay'),()=>actions.locate(r.key)).dataset.key='go-'+r.key+'-'+node.closest('section').dataset.section;
    }
    return footer;
  };
  if(b.issues.length){
    const help=section('issues','alert',t('需要核对','Needs attention'),t('异常','Check'));
    const actionsByKind={
      materials:['材料不全，核对原记录后再补充','Missing materials. Check the original before adding files.'],
      interrupted:['执行中断，先核对投递记录','Interrupted. Check delivery first.'],
      stopped:['已停止，保留已收到的回复','Stopped. Received replies remain.'],
      proof:['阅读凭证尚不完整','Reading evidence is incomplete.'],
      error:['本步未完成，请核对错误和原回执','Step incomplete. Check the error and original receipt.'],
      handoff:['需要授权接替会话','Approve a replacement session in the task.'],
      image:['核对原图与工具回执','Check the image and tool receipt.'],
      copy:['正文已收到，未保存副本','Reply received without a saved copy.'],
      plan:['规划需要修正','Check the plan.'],
      checkAction:['协作请求需要确认','Check the collaboration request.'],
      fileCheck:['核对原件的收件记录','Check the original file receipt.'],
      searchError:['检索未完成，请核对来源','Search incomplete. Check the source.'],
      uncertain:['仍有历史投递待核对，可能计费','An earlier send is unconfirmed and may be billed.'],
      check:['请核对这项任务的原回执','Check the original receipt.']
    };
    for(const [i,q] of b.issues.entries()){
      const r=b.rows[q.n-1],item=el('div','boardIssue',help);
      if(r)el('strong','',item,step(q.n)+' · '+who(q.who)+' · '+word(r.stage,en));
      el('p','',item,(actionsByKind[q.kind]||actionsByKind.check)[+en]);
      jump(item,r||{area:'issue'},i);
    }
    if(d.facts.recoverable)tip(help,t('原任务可继续未完成的步骤。小镇不会重发。','The original task can resume pending work. No automatic retries.'));
  }
  function results(){
    if(!b.results.length&&!b.decisions.length&&!b.summary&&!d.facts.end)return;
    const node=section('result','seal',t('结论与存稿','Decisions and versions'),t('结论','Outcomes'));
    const closing=({consensus:t('群聊已达成共识','Group consensus recorded'),quiet:t('无人继续发言，未确认一致','Discussion ended without confirmed consensus'),
      budget:t('按预算收尾','Closed on budget'),requested:t('按用户要求收尾','Closed on request')})[d.facts.end];
    if(closing)el('b','boardCaption',node,closing);
    if(b.summary){
      const s=b.summary,box=el('div','conclusions',node);
      el('div','boardWho',box,who(s.who)+' · '+step(s.n)+' · '+word(b.rows[s.n-1].stage,en));
      for(const head of s.headings){
        const title=({agreement:['共识','Agreement'],difference:['分歧','Differences'],question:['待决','Open questions']})[head.kind][+en];
        const control=button(box,'toFinding',head.kind==='agreement'?'check':head.kind==='difference'?'fork':'clock',
          t('查看「'+title+'」原文','Read '+title),()=>actions.reveal(s.key,head.line));
        control.dataset.key='head-'+head.kind;control.dataset.kind=head.kind;control.append(mark('next'));
      }
      if(!s.headings.length)button(box,'toFinding','paper',t('查看汇总原文','Read the summary'),()=>actions.reveal(s.key)).dataset.key='summary';
    }
    if(b.decisions.length){
      const decided=b.decisions.filter(Boolean).length;
      el('b','boardCaption',node,t('已记录决定 '+decided+' / '+b.decisions.length,'Decisions recorded '+decided+' / '+b.decisions.length));
      const list=el('div','decisions',node);
      b.decisions.forEach((accepted,i)=>{
        const tag=el('span',accepted?'answered':'open',list);
        tag.append(mark(accepted?'check':'clock'),document.createTextNode((i+1)+' · '+(accepted?t('已记录','Recorded'):t('待决定','Pending'))));
      });
      if(decided!==b.decisions.length)jump(node,{area:'decision'},'decision');
    }
    for(const r of b.results){
      const v=el('div','editions',node);
      el('strong','',v,who(r.who)+' · '+step(r.n));
      el('p','',v,Signals.versions(r.count,en));
      for(const e of r.editions){
        const stamp=el('div','stamp',v);
        el('b','',stamp,'V'+e.number);
        el('span','',stamp,e.restored?t('恢复存档','Restored'):t('已保存','Saved'));
        el('time','',stamp,new Date(e.at).toLocaleString(en?'en-GB':'zh-CN',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}));
      }
      actionsFor(v,b.rows[r.n-1]);
    }
    if(b.results.length)tip(node,t('仅列此回复对应的存稿。版本号按原成果标题分别编号。','Only saves for this reply. Each original title has its own numbering.'));
  }
  function changes(){
    if(!b.changes.length&&!b.recovered.length)return;
    const node=section('changes','fork',t('变更与接替','Updates and handoffs'),t('变更','Updates'));
    for(const change of b.changes){
      const n=change.count||0;
      const text={
        continued:t('整组续聊，沿用此前会话','The group continued in earlier sessions'),
        reused:t('沿用 '+n+' 个已有会话','Reusing '+n+' existing session(s)'),
        sameRoles:t('沿用相同分工，新开会话','Same roles, fresh sessions'),
        freshRoles:t('按指定分工新开会话','New sessions with assigned roles'),
        fresh:t('本次新开会话','New sessions for this task'),
        notes:t('共有 '+n+' 条补充，只影响后续派发',n+' update(s) for subsequent dispatches'),
        chat:t('有新插话，等下一次发言确认','New input awaiting the next turn'),
        inChat:t('发言已带入前 '+n+' 次插话','This turn includes '+n+' user update(s)'),
        round:t('本轮已加入新要求','Updated instructions for this round'),
        upcoming:t('有补充等待下一轮','An update is pending for the next round'),
        updates:t('从这一步带入第 '+n+' 条补充','Includes update '+n+' starting here'),
        replaced:t('接替会话从这里继续','Work continues in the replacement session'),
        replacementReady:t('已换会话，保留原席位','Session replaced at the same seat'),
        corrected:t('已修正分工计划','Assignments corrected')
      }[change.kind];
      const line=el('div','change',node);
      line.dataset.change=change.kind;
      if(change.who)el('b','',line,(change.n?step(change.n)+' · ':'')+who(change.who));
      el('span','',line,text);
    }
    for(const n of b.recovered){
      const row=b.rows[n-1];
      const line=el('div','change recovered',node);
      el('b','',line,step(n)+' · '+who(row.who));
      el('span','',line,row.patches?t('已补料 '+row.patches+' 次，本步已收到回复',row.patches+' material update(s), reply received'):t('重接后已收到回复','Reply received after recovery'));
      actionsFor(line,row);
    }
  }
  function reading(){
    if(!b.reads.length)return;
    const node=section('reading','book',t('材料与阅读凭证','Materials and reading evidence'),t('材料','Reading'));
    const fmt=x=>x.toLocaleString(en?'en-US':'zh-CN');
    for(const r of b.reads){
      const v=el('div','readingRow',node);
      el('strong','',v,step(r.n)+' · '+who(r.who));
      if(r.images){
        const img=el('div','pictures',v);
        img.append(mark('picture'),document.createTextNode(t('原图 '+r.images+' 张',r.images+' image(s)')+' · '+
          (r.status==='done'?t('已收回复','Reply received'):r.status==='sent'?t('已投递','Sent'):word(r.status,en))));
      }
      for(const p of r.pages){
        const percent=p.size===p.through?100:Math.min(99,Math.floor(p.through*100/p.size));
        const line=el('div','readNums',v);
        el('span','',line,t('工作区材料 ','Workspace file ')+p.index);
        el('b','',line,percent+'%');
        const progress=el('progress','',v);progress.max=p.size;progress.value=p.through;
        attr(progress,'aria-label',who(r.who)+' · '+t('连续读取的字节数','Consecutive bytes'));
        el('small','readBytes',v,fmt(p.through)+' / '+fmt(p.size)+t(' 字节连续读取',' consecutive bytes'));
      }
      const label=r.flagged?t('凭证待核对','Check evidence'):r.verified?
        t('全文凭证齐全','Full text verified')+(r.verifiedPages?t(' · '+r.verifiedPages+' 页',' · '+r.verifiedPages+' pages'):''):
        r.partial?t('分页未读完','Pages incomplete'):r.pages.length?t('分页读取完成','Page reads complete'):r.full?t('等待全文凭证','Waiting for evidence'):'';
      if(label)el('span',r.flagged?'proofFlag':'proofLabel',v,label);
      if(r.status==='done')actionsFor(v,b.rows[r.n-1]);
    }
    tip(node,t('只按投递记录和读取凭证展示，无法判断成员是否理解内容。','Delivery and read evidence do not measure comprehension.'));
  }
  function steps(){
    const node=section('steps','list',t('分工与进展','Work and dependencies'),t('进展','Steps'));
    if(b.individual)tip(node,t('每人一只任务夹，各自交回。此步不转交同伴的答复。','Each person returns a separate folder. This step does not forward replies to peers.'));
    if(b.workingTogether)el('p','together',node,t('同时进行 · ','In parallel · ')+names(b.parallel));
    if(b.standby.length)tip(node,t('尚未分工 · ','Not yet assigned · ')+names(b.standby));
    if(d.facts.knownMissing)tip(node,t('本批次还缺 '+d.facts.knownMissing+' 步',d.facts.knownMissing+' pending in this batch'));
    if(!b.rows.length)tip(node,t('等待任务发出第一步','Waiting for the first step.'));
    let rows=b.rows;
    if(d.archive&&rows.length>ui.windowSize){
      ui.pager(node,Math.ceil(rows.length/ui.windowSize));
      rows=rows.slice(ui.stepPage*ui.windowSize,(ui.stepPage+1)*ui.windowSize)
    }
    const path=el('ol','routeList',node);
    for(const r of rows){
      const li=el('li','routeStep',path);
      li.dataset.state=r.problem?'error':r.status;
      const ordinal=el('span','ordinal',li,String(r.n).padStart(2,'0'));
      attr(ordinal,'aria-label',step(r.n));
      const detail=el('div','routeBody',li);
      const head=el('div','routeTitle',detail);
      el('strong','',head,(d.archive&&d.receipts[r.n-1]?.author)||who(r.who));
      const p=member(r.who);
      const cue=p?.current===r.n&&r.status!=='done'?Signals.label(d,p,en):'';
      el('span','',head,r.problem?t('待核对','Check'):cue||word(r.status,en));
      const desc=[];
      if(r.round)desc.push(t('第 '+r.round+' 轮','Round '+r.round));
      desc.push(b.individual?r.assigned?t('单独分工','Assigned role'):t('独立答复','Independent reply'):word(r.stage,en));
      if(r.target&&r.stage==='review')desc.push(t('评 ','Reviews ')+who(r.target));
      if(r.updates)desc.push(t('含补充 '+r.updates,'Update '+r.updates));
      if(r.takeover)desc.push(t('接替','Replacement'));
      if(r.former)desc.push(t('原会话','Former session'));
      if(r.patches)desc.push(t('补料 × '+r.patches,r.patches+' material update(s)'));
      if(r.retries)desc.push(t('此前尝试 '+r.retries+' 次',r.retries+' earlier attempt(s)'));
      el('div','routeDesc',detail,desc.join(' · '));
      if(r.needs.length){
        const text=r.needs.map(i=>'#'+i+' '+who(b.rows[i-1].who));
        const waiting=r.needs.some(i=>b.rows[i-1].status!=='done')&&r.status==='waiting';
        el('div','routeFrom',detail,(waiting?t('等待 ','Waiting for '):t('接在 ','Follows '))+join(text)+(en||waiting?'':' 之后'));
      }else if(d.type==='flow'&&r.stage==='work')el('div','routeFrom',detail,t('可直接开始','No prerequisite'));
      if(r.status==='done')actionsFor(detail,r);
    }
  }
  if(b.decisions.length||b.results.length||d.complete)results();
  if(!d.complete||b.recovered.length)reading();
  changes();
  steps();
  if(d.complete&&!b.recovered.length)reading();
  if(!b.decisions.length&&!b.results.length&&!d.complete)results();
  links.hidden=sections.length<2;
  for(const {key,h,short} of sections){
    const tab=button(links,'','',short,()=>{
      h.focus({preventScroll:true});
      body.scrollTop+=h.getBoundingClientRect().top-body.getBoundingClientRect().top-links.offsetHeight-9;
    });
    tab.dataset.key='section-'+key;
  }
 }
 return {draw};
})();
export {Bulletin};
