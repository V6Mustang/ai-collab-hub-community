// Convert source metadata to short, non-sensitive facts. No drafts, prompts,
// connector IDs, file paths, raw error messages or queries leave this module.
const Signals=(()=>{
  const rows=value=>Array.isArray(value)?value:[];
  const number=v=>Number.isSafeInteger(v)&&v>=0?v:null;
  const known=(value,choices)=>choices.includes(value)?value:'';
  const pending=s=>['waiting','queued','sent','running'].includes(s);
  const name=(d,id)=>d.members.find(m=>m.id===id)?.name||'';
  function readReceipt(job,task){
    if(job.status!=='done')return '';
    if(job.evidence?.verified===true&&number(job.evidence.pages)!==null)return 'full';
    const evidence=rows(job.readEvidence),pages=rows(job.pageReads);
    if(evidence.length){
      const count={file:0,workspace:0};
      const checked=evidence.length<=6&&evidence.every(r=>r&&Object.hasOwn(count,r.source)&&
        (r.source!=='file'||!count.workspace)&&r.index===++count[r.source]&&
        number(r.bytes)>0&&known(r.mode,['inline','pages','full-v1'])&&
        (job.agent==='codex'?r.mode!=='full-v1':r.mode==='full-v1')&&
        (r.mode!=='pages'||r.source==='workspace'&&pages.some(v=>v.index===r.index&&v.size===r.bytes&&v.through===v.size)));
      if(checked&&count.file===rows(job.effectiveFileIds??task.fileIds).length&&
        count.workspace===rows(job.effectiveRelayIds??task.relayIds).length)return 'full';
      return 'unverified';
    }
    if(job.requireFull||job.evidence?.verified===false)return 'unverified';
    if(pages.some(p=>number(p?.size)>0&&number(p?.through)!==null&&p.through<p.size))return 'partial';
    if(pages.length&&pages.every(p=>number(p?.size)>0&&p.through===p.size))return 'pages';
    return '';
  }
  // Autonomous work can temporarily include a raw file envelope, search
  // command or plan JSON before the delivery service has checked it. Never
  // forward those bytes. A verified handoffText may legitimately be empty.
  function answer(step){
    if(step.status!=='done'||step.kind==='plan')return '';
    const value=typeof step.handoffText==='string'?step.handoffText:step.text;
    if(typeof value!=='string')return '';
    return value.split(/^[ \t]*\[\s*\/?\s*(?:FILE|SEND|SEARCH|ASK)\b/im,1)[0].trimEnd();
  }
  function receipt(record,job,task){
    if(!record)return;
    if(job.status==='queued'){
      if(job.note==='等待上一项任务结束')record.queue='busy';
      if(job.note==='等待成员上线')record.queue='online';
    }
    if(job.status==='error'&&(job.blockedBeforeDispatch===true||/^(?:成员报告【材料不全】|派发前检查未通过，按成员报告【材料不全】)/.test(job.error||'')))
      record.problem='materials';
    if(task.toolMode==='image'||task.nativeImage===true){
      const image=record.files.some(f=>f.kind==='image');
      const confirmed=task.toolMode==='image'?job.toolReceipt?.status==='verified':typeof job.tool==='string'&&!!job.tool.trim();
      record.image=job.status==='done'&&image&&confirmed?'verified':pending(job.status)?'waiting':
        job.toolReceipt?.status==='unavailable'?'unavailable':image?'unverified':'missing';
      if(!['verified','waiting'].includes(record.image)&&!record.problem)record.problem='image';
    }
    if(job.status!=='done')return;
    if(number(job.savedVersions)>0&&job.runId)record.versions=job.savedVersions;
    if(job.copyMissing===true||job.outputId===null&&/^(?:已从原回执恢复，未重发。)?正文已保存，未生成共享文件。/.test(job.note||''))record.copyMissing=true;
    if(job.outputId&&/^f-[a-f0-9]{16}$/.test(job.outputId))record.saved=true;
    if(Array.isArray(task.relayIds)&&job.runId&&!record.files.length)record.noOriginal=true;
    const cover=readReceipt(job,task);
    if(cover)record.coverage=cover;
    if(cover==='full'&&job.evidence?.pages)record.pages=job.evidence.pages;
    const tools=Object.values(job.toolCounts||{}).reduce((n,v)=>n+(number(v)||0),0);
    if(tools>0)record.tools=tools;
    if(rows(job.supplements).length)record.supplemented=true;
  }
  function enrich(d,input,events,group){
    const {item}=input,flow=input.type==='flow',multi=input.type==='sessions';
    const chat=d.type==='chat',sessionsChat=multi&&item.mode==='chat';
    const member=id=>d.members.find(m=>m.id===id);
    const knownWho=id=>member(id)?.id||'';
    const steps=rows(item.steps);
    const waiting=events.filter(e=>e.status!=='done');
    const valid=events.filter(e=>e.status==='done');
    const problem=events.find(e=>e.problem==='materials')||events.find(e=>e.problem);
    const messages=chat?rows(item.messages):[];
    const active=d.status==='running'?knownWho(chat?item.activeAgent:sessionsChat?waiting.find(e=>e.status==='sent')?.who:null):'';
    d.mode=multi?known(item.mode,['ask','chat','auto','review']):chat?'chat':flow?'auto':group?'review':'ask';
    if(multi&&item.review&&item.mode==='auto')d.mode='autoReview';
    d.speaker=active;
    const searches=flow?rows(item.searches):[];
    const stalled=searches.find(q=>q.status==='error');
    const looking=searches.find(q=>q.status==='pending');
    const pausedConfirm=group?.auto===false&&d.status==='paused'&&!waiting.length;
    const searchStatus=stalled?'failed':d.stage==='research'&&d.status==='error'?'failed':looking?'searching':
      d.stage==='research'&&d.status==='running'?'reading':searches.some(q=>q.status==='skipped')?'skipped':'';
    const searchesDone=searches.filter(q=>q.status==='done');
    const fact=d.facts={
      attempts:number(multi?item.calls:flow?item.used:null),budget:number(item.budget),confirmed:multi?number(item.confirmed):null,
      retryAt:d.stage==='waiting_quota'&&Number.isFinite(Date.parse(item.retryAt))?Date.parse(item.retryAt):0,
      searchStatus,searches:searchesDone.length,sources:rows(item.sources).length,
      excerpts:searchesDone.reduce((n,q)=>n+(q.cached?0:rows(q.results).length),0),
      skipped:rows(item.skipped).length,files:valid.reduce((n,r)=>n+r.files.length,0),
      copies:valid.filter(r=>r.copyMissing).length,noOriginal:valid.filter(r=>r.noOriginal).length,
      interrupted:chat?Math.max(0,messages.filter(m=>m.kind==='user'&&m.author==='user').length-1):rows(item.notes).length,
      closing:chat&&!!item.finishRequested,end:chat?known(item.endReason,['consensus','quiet','budget','requested']):'',
      handoff:multi&&item.needsHandoff===true,recoverable:multi&&item.recoverable===true,
      inFlight:waiting.filter(e=>['running','sent'].includes(e.status)).length,
      replacement:searches.filter(q=>q.replaced===true).length,
      blocked:events.filter(e=>e.problem==='materials').map(e=>e.who),
      knownMissing:multi?rows(item.missing).length:0
    };
    if(group?.status==='done'&&group.currentId&&rows(group.decisions).length&&
        rows(group.steps).some(step=>step.id===group.currentId)){
      fact.questions=group.decisions.length;
      const answered=new Set(rows(input.answered).filter(n=>number(n)!==null&&n<fact.questions));
      fact.openQuestions=fact.questions-answered.size;
    }
    const mode=d.mode;
    if(chat){
      const authors=new Map(messages.filter(m=>m.kind!=='material'&&(knownWho(m.author)||m.author==='user')).map(m=>[m.id,m.author]));
      for(const r of valid){
        const msg=messages.find(m=>'m'+m.id===r.key);
        if(!msg)continue;
        const quote=msg.replyTo<msg.id?authors.get(msg.replyTo):null;
        if(quote&&quote!==r.who)r.quoted=quote;
        if(knownWho(msg.mention)&&msg.mention!==r.who)r.mentioned=msg.mention;
      }
      const tip=messages.at(-1);
      if(tip?.author==='user'&&tip.kind==='user'&&tip.id>1&&knownWho(tip.mention))fact.mentioned=tip.mention;
    }
    const merge=events.find(r=>r.stage==='merge'||r.stage==='summary');
    if(multi&&merge?.status==='done'){
      const expected=mode==='review'||mode==='autoReview'?'revise':'draft';
      for(const r of valid){
        if(r.stage===expected&&r.who!==merge.who){r.target=merge.who;r.route='merge'}
      }
    }
    if(flow&&!chat){
      const plan=valid.find(r=>r.stage==='plan');
      if(plan)plan.assignments=steps.filter(s=>s.kind==='work'&&knownWho(s.agent)).map(s=>{
        const need=steps.find(q=>q.key===rows(s.needs)[0]&&q.agent!==s.agent);
        return {who:s.agent,after:knownWho(need?.agent)};
      });
      for(const s of steps){
        const r=events.find(e=>e.key==='a'+s.key);
        if(!r)continue;
        const prerequisite=rows(s.needs).map(k=>steps.find(p=>p.key===k&&p.agent!==s.agent&&knownWho(p.agent))).filter(Boolean);
        const unresolved=prerequisite.find(p=>p.status!=='done');
        if(unresolved&&s.status==='waiting')r.waitingFor=unresolved.agent;
        if(r.stage==='help'&&prerequisite.length===1){
          r.target=prerequisite[0].agent;r.route='help';
        }
      }
    }
    // A request to hand off an original is different from a confirmed receipt.
    // Cross-check both sides against this run, including retries.
    d.transfers=[];
    if(flow&&item.handoff===true){
      for(const x of rows(item.transfers)){
        if(!x?.taskId||!x.runId||!x.key||!knownWho(x.from)||!knownWho(x.to)||x.from===x.to||x.lead!==item.lead)continue;
        const source=steps.find(s=>s.key===x.key&&s.agent===x.from&&s.taskId===x.taskId&&s.runId===x.runId&&s.status==='done');
        if(!source||!known(x.status,['pending','done','skipped']))continue;
        const receiving=x.receiver&&steps.find(s=>s.key===x.receiver&&s.agent===x.to);
        const receiver=receiving?.status==='done'?receiving:null;
        const status=x.status==='done'&&!receiver?'unverified':x.status;
        const file={from:x.from,to:x.to,status};
        if(status==='pending'&&receiving?.status==='running')file.processing=true;
        // A chat's private tool steps may share an author with a public
        // reply. Require the matching posted message on both sides.
        const receiptFor=step=>{
          if(!step)return;
          if(!chat)return valid.find(e=>e.key==='a'+step.key&&e.who===step.agent);
          if(!step.posted||!messages.some(m=>m.id===step.messageId&&m.step===step.key&&m.author===step.agent&&m.kind!=='material'))return;
          return valid.find(e=>e.key==='m'+step.messageId&&e.who===step.agent);
        };
        const sent=receiptFor(source),accepted=receiptFor(receiver);
        if(chat&&(!sent||status==='done'&&!accepted))continue;
        d.transfers.push(file);
        // A transfer manifest is not a public filename. Only the active
        // project's registered object may supply that field to a receipt.
        const registered=rows(input.deliveries).find(f=>f&&/^w-[a-f0-9]{16}$/.test(f.id)&&f.id===x.id&&
          f.taskId===source.taskId&&f.runId===source.runId&&f.owner===source.agent&&f.lead===item.lead&&
          f.sha256===x.sha256&&/^[0-9a-f]{64}$/.test(f.sha256)&&f.name===x.name&&f.size===x.size);
        const basename=typeof registered?.name==='string'?registered.name.split(/[\\/]/).pop().trim().slice(0,120).toWellFormed():'';
        const knownFile=basename&&!/[\u0000-\u001f:\u202a-\u202e]/u.test(basename)?{name:basename,kind:/\.(?:png|webp|jpe?g)$/i.test(basename)?'image':'file'}:null;
        if(sent){
          sent.sentOriginal=true;
          if(knownFile&&!sent.files.some(f=>f.name===basename)){sent.files.push(knownFile);fact.files++}
        }
        if(sent&&status==='done'&&accepted){
          (accepted.receivedFrom??=[]).push(x.from);
          const inbound=accepted.inbound??=[];
          let route=inbound.find(f=>f.source===sent.key);
          if(!route){
            route={source:sent.key,who:x.from,quantity:0};inbound.push(route);
          }
          route.quantity++;
          if(knownFile)(route.files??=[]).push(knownFile);
          const recipients=sent.recipients??=[];
          if(!recipients.includes(x.to))recipients.push(x.to);
          if(!sent.route){sent.target=x.to;sent.route='file'}
          else if(sent.route==='file'&&sent.target!==x.to){
            sent.route='multiple';delete sent.target;
          }
        }
      }
    }
    const issue=flow&&item.actionIssue;
    const needs=multi?rows(item.missing):[];
    for(const peer of d.members){
      const tasks=waiting.filter(e=>e.who===peer.id);
      const next=tasks.find(e=>e.problem||['sent','running','error','interrupted'].includes(e.status))||tasks[0];
      const missing=needs.find(m=>m.member===peer.name);
      const ask=stalled||looking;
      const incoming=d.transfers.find(x=>x.to===peer.id&&x.status==='pending');
      if(missing&&!next&&!d.complete)peer.status=d.status==='running'?'waiting':d.status;
      if(next?.waitingFor)peer.waitingFor=next.waitingFor;
      const assigned=!!(next||missing);
      const manual=multi&&next&&rows(input.adapters).some(a=>a.agent===peer.art&&a.manual===true);
      peer.cue=d.complete?'':next?.problem||(
        pausedConfirm?'confirm':
        fact.handoff&&assigned?'handoff':
        d.stage==='waiting_quota'&&(!needs.length||assigned)?'quota':
        next?.status==='error'||next?.status==='interrupted'?'recheck':
        d.status==='stopped'&&assigned?'stopped':
        manual&&next.status==='waiting'?'forward':
        manual&&next.status==='sent'?'register':
        d.status==='paused'&&(!next||!['running','sent'].includes(next.status))?'paused':
        ask?.agent===peer.id?stalled?'searchError':'search':
        issue?.agent===peer.id?issue.query?'searchError':'recheck':
        next?.image==='waiting'?'image':
        active===peer.id?'speaker':
        next?.waitingFor?'depends':
        incoming?.processing?'checking':
        incoming?'receiving':
        next?.status==='queued'?next.queue||'queued':
        next?.status==='waiting'||missing&&!next?'waiting':
        next?.status==='sent'?'sent':
        (chat||sessionsChat)&&active?'listen':'');
    }
    const relay=d.members.filter(p=>p.cue==='forward'||p.cue==='register');
    if(relay.length){
      fact.forward=relay.filter(p=>p.cue==='forward').length;
      fact.register=relay.length-fact.forward
    }
    fact.dependencies=d.members.filter(p=>p.waitingFor).map(p=>({who:p.id,needs:p.waitingFor}));
    const checkPlan=flow&&!chat&&item.stage==='plan'&&d.status==='error'&&steps.length===1&&steps[0].status==='done';
    d.problem=problem?.problem||'';
    d.note=d.problem||(fact.handoff?'handoff':pausedConfirm?'confirm':
      searchStatus==='failed'||issue?.query?'searchError':issue?'checkAction':checkPlan?'plan':
      relay.length?'manual':d.stage==='waiting_quota'?'quota':d.transfers.some(f=>f.status==='unverified')?'fileCheck':
      fact.copies?'copyMissing':d.status==='running'&&fact.closing?'closing':
      d.status==='running'&&['searching','reading'].includes(searchStatus)?'search':'');
    if(d.problem||fact.handoff||searchStatus==='failed'||issue||d.note==='fileCheck')d.attention=true;
  }
  const cues={
    forward:['待你转交','Forward via desk'],register:['待登记回信','Awaiting entry'],
    busy:['等上一单','Previous task'],online:['等上线','Waiting for connection'],checking:['核对原件','Checking file'],
    materials:['待补材料','Needs materials'],image:['等待原图','Awaiting image'],quota:['等调用名额','In queue'],
    handoff:['待会话交接','Needs handoff'],confirm:['待你确认','Needs approval'],recheck:['待核对','Check step'],
    paused:['派发暂停','Paused'],stopped:['已停止','Stopped'],search:['查找资料','Researching'],
    searchError:['检索待核对','Check search'],speaker:['正在发言','Speaking'],listen:['听发言','Listening'],
    receiving:['等原件','Awaiting file'],queued:['排队中','Queued'],waiting:['待派发','Waiting'],
    sent:['等回复','Awaiting reply'],depends:['等待前一步','Waiting on prior step']
  };
  function label(d,peer,en=false){
    if(peer.waitingFor&&peer.cue==='depends')return (en?'Waiting for ':'等 ')+name(d,peer.waitingFor);
    return cues[peer.cue]?.[+en]||'';
  }
  function summary(d,en=false){
    const t=(zh,eng)=>en?eng:zh;
    const f=d.facts,lines=[];
    if(f.attempts!==null){
      const usage=f.attempts+(f.budget==null?'':' / '+f.budget);
      lines.push(t((d.type==='sessions'?'已尝试 ':'已用调用 ')+usage,(d.type==='sessions'?'Attempts ':'Calls ')+usage)+
       (f.confirmed===null?'':t(' · 已确认投递 '+f.confirmed,' · Confirmed sends '+f.confirmed)));
    }
    if(f.forward||f.register)lines.push(t('人工接力 · 待转交 '+f.forward+' · 待登记回信 '+f.register,'Manual relay · '+f.forward+' to forward · '+f.register+' awaiting entry'));
    if(f.questions)lines.push(t('已记录决策 '+(f.questions-f.openQuestions)+' / '+f.questions+
      (f.openQuestions?' · 待决定 '+f.openQuestions+' 项':''),'Decisions recorded '+(f.questions-f.openQuestions)+' / '+f.questions));
    if(d.outstanding)lines.push(t('另有 '+d.outstanding+' 次投递待核对',d.outstanding+' uncertain send(s)'));
    for(const id of new Set(f.blocked))lines.push(name(d,id)+t(' 需要补充材料',' needs materials'));
    if(d.status==='paused'&&f.inFlight)lines.push(t('已派发，仍在等回复 '+f.inFlight+' 项','Awaiting '+f.inFlight+' in-flight response(s)'));
    if(f.knownMissing)lines.push(t('当前批次还缺 '+f.knownMissing+' 步','Current batch · '+f.knownMissing+' outstanding'));
    if(f.recoverable)lines.push(f.handoff?t('继续前需要交接会话','Session handoff required'):t('可回原任务继续未完成的步骤','Resume pending steps in the task'));
    if(d.speaker)lines.push(t('当前发言人 ','Speaking now · ')+name(d,d.speaker));
    if(f.interrupted)lines.push(t((d.type==='chat'?'用户插话 ':'补充说明 ')+f.interrupted+' 次',f.interrupted+' user update(s)')+
      (f.mentioned?t(' · 点名 ',' · Called on ')+name(d,f.mentioned):''));
    if(f.end)lines.push(({consensus:['达成共识，进入汇总','Consensus reached'],quiet:['无人继续发言，未必全票同意','No more comments, not necessarily unanimous'],
      budget:['按调用上限收尾','Closing on budget'],requested:['按用户要求收尾','Closed on request']})[f.end][+en]);
    else if(f.closing)lines.push(t('已请求提前汇总','Early wrap-up requested'));
    for(const dep of f.dependencies)lines.push(name(d,dep.who)+t(' 正在等 ',' is waiting for ')+name(d,dep.needs));
    if(f.sources||f.searches)lines.push(t('已读来源 '+f.sources+' · 已完成检索 '+f.searches+' · 新摘要 '+f.excerpts,
      'Sources '+f.sources+' · Searches '+f.searches+' · New excerpts '+f.excerpts));
    if(f.searchStatus)lines.push(({skipped:['有检索被跳过','Search skipped'],failed:['检索待核对','Check search'],
      reading:['正在读取资料','Reading sources'],searching:['正在检索','Running a search']})[f.searchStatus][+en]);
    if(f.replacement)lines.push(t('检索词已修改 '+f.replacement+' 次','Search terms updated '+f.replacement+' time(s)'));
    if(f.skipped)lines.push(t('跳过记录 '+f.skipped+' 条','Skipped items '+f.skipped));
    const states={done:['接收步骤已完成','Receiving step complete'],pending:['待接收','Pending'],skipped:['已跳过','Skipped'],unverified:['待核对','Check receipt']};
    const seen=new Map();
    for(const f of d.transfers){
      const text=name(d,f.from)+' → '+name(d,f.to)+' · '+states[f.status][+en]+(f.processing?t('确认',' confirmation'):'');
      seen.set(text,(seen.get(text)||0)+1);
    }
    for(const [text,n] of seen)lines.push(t('原件 ','File ')+text+(n>1?' × '+n:''));
    if(f.files)lines.push(t('已关联原件 '+f.files+' 份',f.files+' attached original(s)'));
    return lines;
  }
  function versions(n,en){
    return en?n+' saved version(s) from this reply':'此回复已存为成果 '+n+' 次';
  }
  function details(d,r,en=false){
    const t=(a,b)=>en?b:a,notes=[];
    const dest=name(d,r.target);
    if(dest)notes.push((r.route==='review'?t('评审对象 ','Reviews '):r.route==='help'?t('协助 ','Helping '):
      r.route==='file'?t('原件交给 ','File to '):t('交给 ','For '))+dest+(r.route==='merge'?t(' 汇总',' for summary'):''));
    if(r.recipients?.length>1)notes.push(t('原件分别交给 ','Files to ')+r.recipients.map(id=>name(d,id)).join(en?', ':'、'));
    if(r.quoted)notes.push(t('引用 ','Quoting ')+(r.quoted==='user'?t('用户','user'):name(d,r.quoted)));
    if(r.mentioned)notes.push(t('点名 ','Called on ')+name(d,r.mentioned));
    if(r.image)notes.push(({verified:['原图与工具凭证齐全','Original and tool receipt verified'],
      missing:['未关联原图','Original not linked'],unavailable:['生图工具不可用','Image tool unavailable'],
      unverified:['原图工具凭证待核对','Check image tool receipt']})[r.image]?.[+en]);
    if(r.versions)notes.push(versions(r.versions,en));
    if(r.copyMissing)notes.push(t('正文已收，副本未保存','Reply received, copy not saved'));
    else if(r.saved)notes.push(t('已保存正文副本','Text copy saved'));
    if(r.noOriginal&&!r.image)notes.push(t('未关联工作区原件','No matching workspace original'));
    if(r.coverage)notes.push(({full:['全文凭证齐全','Full-text evidence verified'],pages:['分页读取完成','Page reads complete'],
      partial:['分页未读完','Page reads incomplete'],unverified:['全文凭证待核对','Check full-text evidence']})[r.coverage][+en]+
      (r.pages?t(' · '+r.pages+' 页',' · '+r.pages+' pages'):''));
    if(r.tools)notes.push(t('工具调用 '+r.tools+' 次','Tool calls '+r.tools));
    if(r.supplemented)notes.push(t('补料后收到回复','After material update'));
    if(r.receivedFrom)notes.push(t('收到原件 · ','Received from ')+[...new Set(r.receivedFrom.map(id=>name(d,id)))].join('、'));
    return notes.filter(Boolean);
  }
  function brief(d,r,en=false){
    if(r.assignments?.length)return r.assignments.map(x=>name(d,x.who)+(x.after?
      (en?' · After ':' · 接在 ')+name(d,x.after)+(en?'':' 之后'):en?' · Starts directly':' · 直接开始')).join('\n');
    if(r.stage==='plan'&&d.type==='flow')return en?'Planning reply received. Check the original task for details.':'已收到规划回复，分工详情请回原任务核对。';
    if(r.sentOriginal)return en?'File handoff recorded. See the original task for the file.':'已记录原件交接，文件请回原任务查看。';
    return en?'Completed. Return to the original task to read this round.':'已完成。请回到原任务查看该轮正文。';
  }
  function warning(d,en=false){
    const t=(a,b)=>en?b:a,f=d.facts;
    if(!d.connected)return t('连接中断，保留上次进度。请勿重复发起任务。','Connection lost. Showing the last update. Do not resubmit.');
    if(d.complete&&d.outstanding)return t('回复已收齐。另有 '+d.outstanding+' 次历史投递可能计费，请核对原单。','All replies received. Check '+d.outstanding+' earlier unconfirmed attempt(s) for possible charges.');
    if(f.openQuestions)return t('回复已收齐，还有 '+f.openQuestions+' 项待你决定。可在工作桌处理。',
      'All replies received. '+f.openQuestions+' decision(s) at the desk.');
    if(d.note==='manual'){
      const prefix=d.status==='paused'?t('已暂停 · ','Paused · '):'';
      return prefix+(f.forward?t('工作桌有 '+f.forward+' 张接力单待转交','Open the desk to forward '+f.forward+' request'+(f.forward===1?'':'s')):
        t('收到回信后，请在工作桌登记','Record the replies at the desk when they arrive.'))
    }
    const notes={
      materials:['材料不全，请在工作桌核对。','Check missing materials at the desk.'],
      image:['原图或工具凭证待核对。请查看原任务。','Check the original image and tool receipt.'],
      handoff:['会话需要交接，回到任务核对后再继续。','Check the session handoff in the task before resuming.'],
      confirm:['本轮已收齐，等你回任务确认下一步。','Round complete. Approve the next step in the task.'],
      searchError:['检索遇到问题，回到任务核对。','Search stalled. Check the task.'],
      plan:['分工计划待修正，回到任务查看原文。','Check the assignments in the task.'],
      checkAction:['协作步骤待核对，请回到任务查看。','Check this step in the task.'],
      fileCheck:['原件接收记录待核对。','Check the file receipt.'],
      copyMissing:['正文已收，'+f.copies+' 份副本未保存。','Replies received. '+f.copies+' unsaved copies.'],
      closing:['已请求提前汇总。','Early wrap-up requested.'],
      search:['正在查找资料。','Research in progress.']
    };
    if(d.note==='materials'&&f.blocked.length)return name(d,f.blocked[0])+t(' · 材料不全，请在工作桌核对。',' · Check missing materials at the desk.');
    if(d.note==='quota')return t('正在等待调用名额','Waiting for capacity')+(f.retryAt?
      t(' · 预计重试 ',' · Next check ')+new Date(f.retryAt).toLocaleTimeString(en?'en-US':'zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false}):t('。','.'));
    if(notes[d.note])return notes[d.note][+en];
    if(d.attention)return t('有步骤待核对，请返回任务检查原回执。','Check the original receipt in the task.');
    if(d.status==='paused')return f.inFlight?t('派发已暂停，仍有 '+f.inFlight+' 项在等回复。','Dispatch paused, '+f.inFlight+' pending reply request(s).'):
      t('派发已暂停，已发出的请求仍可能收到回复。','Dispatch paused. Replies may still arrive.');
    if(d.status==='stopped')return t('任务已停止，保留已收到的回复。','Task stopped. Received replies are kept.');
    return '';
  }
  return {answer,receipt,enrich,label,warning,summary,details,brief,versions};
})();
export {Signals};
