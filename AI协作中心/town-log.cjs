'use strict';
// Single-process project mailbox. No hub listing, task context, or book query
// reads the private table. All queries sort by an indexed, monotonically
// increasing rowid rather than a wall clock or an ever growing OFFSET.
const path=require('node:path'),fs=require('node:fs');
const {createHash}=require('node:crypto');
const {Notebook}=require('./town/notebook.mjs');
const {Seal}=require('./town/seal.mjs');
const hash=value=>createHash('sha256').update(value).digest('hex');
function check(test,msg='请重新打开工作桌核对任务。'){
 if(!test)throw Object.assign(Error(msg),{public:true})
}
const sequence=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const mail=mode=>mode==='private'?'sealed':mode==='public'?'publications':check(false,'请明确选择可见范围。');
const fields='seq,nonce,agent,name,text,time,answer,replied,state,kind,contact';
function createLog(dir){
 let db;
 const file=path.join(dir,'town-mail.sqlite');
 const statements=new Map();
 function regular(){
   for(const tail of ['','-shm','-wal','-journal']){
     const s=fs.lstatSync(file+tail,{throwIfNoEntry:false});
     if(s)check(s.isFile()&&!s.isSymbolicLink()&&s.nlink===1&&path.relative(file+tail,fs.realpathSync.native(file+tail))==='','手记目录存在异常文件，已停止访问。')
   }
 }
 function open(write=false){
   if(db)return true;
   if(!write&&!fs.existsSync(file))return false;
   regular();
   const {DatabaseSync}=require('node:sqlite');
   const store=new DatabaseSync(file,{timeout:900,allowExtension:false,readOnly:false});
   try{
     store.exec('PRAGMA trusted_schema=OFF; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA wal_autocheckpoint=500; PRAGMA temp_store=MEMORY; BEGIN IMMEDIATE;');
     for(const table of ['sealed','publications']){
       store.exec('CREATE TABLE IF NOT EXISTS '+table+' (seq INTEGER PRIMARY KEY,nonce TEXT NOT NULL UNIQUE,scope TEXT NOT NULL,contact TEXT NOT NULL,agent TEXT NOT NULL,name TEXT NOT NULL,text TEXT NOT NULL,time INTEGER NOT NULL,answer TEXT,replied INTEGER,state TEXT NOT NULL,kind TEXT NOT NULL) STRICT;'+
        'CREATE INDEX IF NOT EXISTS '+table+'_scope ON '+table+'(scope,seq);'+
        'CREATE INDEX IF NOT EXISTS '+table+'_recipient ON '+table+'(scope,contact,seq);'+
        'CREATE INDEX IF NOT EXISTS '+table+'_busy ON '+table+'(state);'+
        "UPDATE "+table+" SET state='uncertain' WHERE state IN ('sending','accepted');")
     }
     store.exec('CREATE TABLE IF NOT EXISTS books (seq INTEGER PRIMARY KEY,hash TEXT NOT NULL UNIQUE,name TEXT NOT NULL,n INTEGER NOT NULL,size INTEGER NOT NULL,saved INTEGER NOT NULL,body TEXT NOT NULL) STRICT;'+
       'CREATE TABLE IF NOT EXISTS letter_archive (seq INTEGER PRIMARY KEY,hash TEXT NOT NULL UNIQUE,size INTEGER NOT NULL,saved INTEGER NOT NULL,body TEXT NOT NULL) STRICT;'+
       'CREATE TABLE IF NOT EXISTS actions(nonce TEXT PRIMARY KEY,signature TEXT NOT NULL,result TEXT) STRICT; COMMIT;')
   }catch(e){store.close();throw e}
   db=store;return true
 }
 function q(sql){
   let stmt=statements.get(sql);if(!stmt){stmt=db.prepare(sql);statements.set(sql,stmt)}
   return stmt
 }
 function close(){statements.clear();db?.close();db=null}
 // Persist intent before crossing a connector or changing any other file.
 // Lost receipts can be looked up, but never authorize a second operation.
 function once(action,fn){
   const token=action.nonce;
   check(typeof token==='string'&&sequence.test(token),'缺少操作编号。');
   open(true);
   const signature=hash(JSON.stringify(action)),prior=q('SELECT signature,result FROM actions WHERE nonce=?').get(token);
   if(prior){
     check(prior.signature===signature,'该编号已用于其他操作。');
     check(prior.result,'操作结果待核对，请查看原记录，未重发。');
     return JSON.parse(prior.result)
   }
   q('INSERT INTO actions(nonce,signature) VALUES(?,?)').run(token,signature);
   const result=fn();
   q('UPDATE actions SET result=? WHERE nonce=?').run(JSON.stringify(result),token);
   return result
 }
 function append(mode,row){
   open(true);
   const {nonce,scope,contact,agent,name,text,time=Date.now(),kind='post',state='saved'}=row;
   check(sequence.test(nonce)&&typeof text==='string'&&!!text.trim()&&text.length<=4000&&text.isWellFormed()&&!text.includes('\0'),'消息格式无效。');
   const result=q('INSERT INTO '+mail(mode)+' (nonce,scope,contact,agent,name,text,time,state,kind) VALUES(?,?,?,?,?,?,?,?,?)')
     .run(nonce,scope,contact,agent,name,text,time,state,kind);
   return result.lastInsertRowid
 }
 function change(mode,nonce,state,answer=null){
   check(['accepted','replied','uncertain','failed'].includes(state));
   const changed=q("UPDATE "+mail(mode)+" SET state=?,answer=?,replied=? WHERE nonce=? AND state IN ('sending','accepted')").run(state,answer,answer?Date.now():null,nonce);
   check(changed.changes===1,'回执状态已改变。')
 }
 function page(scope,mode,contact='',before=0,filter=''){
   check(Number.isSafeInteger(before)&&before>=0&&typeof filter==='string'&&filter.length<=80);
   const table=mail(mode);
   if(mode==='private')check(contact,'请选择私信的收件人。');
   if(!open())return {rows:[],before:0};
   const binds=[scope];
   let where=' WHERE scope=?';
   if(contact){where+=' AND contact=?';binds.push(contact)}
   if(before){where+=' AND seq<?';binds.push(before)}
   if(filter){where+=" AND (instr(text,?)>0 OR instr(ifnull(answer,''),?)>0 OR instr(name,?)>0)";binds.push(filter,filter,filter)}
   // The operator flag is already durable in the matching action receipt.
   // Indexed by nonce and limited to this page. No schema migration needed.
   const rows=q('SELECT '+fields+', (SELECT result FROM actions WHERE actions.nonce='+table+'.nonce) AS delivery FROM '+table+where+' ORDER BY seq DESC LIMIT 51').all(...binds);
   for(const row of rows){
     if(row.delivery&&JSON.parse(row.delivery).manual===true)row.manual=true;
     delete row.delivery
   }
   const more=rows.length>50;
   if(more)rows.pop();
   return {rows:rows.reverse(),before:more?rows[0].seq:0}
 }
 // Tiny, indexed receipt for letters the current viewer itself sent. This
 // avoids reloading text or reconstructing the whole task on every update.
 function receipt(scope,mode,nonce){
   check(sequence.test(nonce)&&open(),'找不到对应的投递记录。');
   const row=q('SELECT state FROM '+mail(mode)+' WHERE scope=? AND nonce=?').get(scope,nonce);
   check(row,'请核对这封信的任务及可见范围。');
   return {state:row.state}
 }
 function privateRows(scope,contact){
   check(contact&&open(),'还没有可备份的私信。');
   const size=q("SELECT count(*) AS n,coalesce(sum(length(text)+length(ifnull(answer,''))),0) AS total FROM sealed WHERE scope=? AND contact=?").get(scope,contact);
   check(size.n>0,'还没有可备份的私信。');
   check(size.n<=50000&&size.total<12*1024*1024,'本次私信备份超出 12 MiB 或 5 万封上限。');
   const rows=q('SELECT text,answer,time,replied,state FROM sealed WHERE scope=? AND contact=? ORDER BY seq').all(scope,contact);
   check(Buffer.byteLength(JSON.stringify(rows))<=12*1024*1024-1600,'本次私信备份超出 12 MiB。');
   return rows
 }
 function vault(raw){
   try{Seal.inspect(raw)}catch{check(false,'请选择完整的加密私聊文件。')}
   const size=Buffer.byteLength(raw),digest=hash(raw);
   open(true);
   const prev=q('SELECT seq FROM letter_archive WHERE hash=?').get(digest);
   if(prev)return {seq:prev.seq,duplicate:true};
   check(q('SELECT coalesce(sum(size),0) AS total FROM letter_archive').get().total+size<=512*1024*1024,'私聊存档已达到 512 MiB。');
   const r=q('INSERT INTO letter_archive(hash,size,saved,body) VALUES(?,?,?,?)').run(digest,size,Date.now(),raw);
   return {seq:r.lastInsertRowid,duplicate:false}
 }
 function vaultList(before=0){
   check(Number.isSafeInteger(before)&&before>=0);
   return open()?q('SELECT seq,size,saved FROM letter_archive WHERE seq<? ORDER BY seq DESC LIMIT 30').all(before||Number.MAX_SAFE_INTEGER):[]
 }
 function vaultGet(seq){
   check(Number.isSafeInteger(seq)&&seq>0&&open());
   const row=q('SELECT body,hash FROM letter_archive WHERE seq=?').get(seq);
   check(row&&hash(row.body)===row.hash,'私聊存档不存在或已更改。');
   return {raw:row.body}
 }
 function publicRows(scope){
   if(!open())return [];
   const size=q("SELECT count(*) AS n,coalesce(sum(length(text)+length(ifnull(answer,''))),0) AS total FROM publications WHERE scope=?").get(scope);
   check(size.n<=50000&&size.total<Notebook.limit,'手记过大，请按任务导出。');
   return q('SELECT agent,name,text,time,kind,answer,replied FROM publications WHERE scope=? ORDER BY seq').all(scope)
 }
 function history(scope,mode,contact){
   if(!open())return [];
   const binds=[scope];
   if(mode==='private'){check(contact);binds.push(contact)}
   const rows=q("SELECT name,text,answer,state,kind FROM "+mail(mode)+" WHERE scope=?"+(mode==='private'?' AND contact=?':'')+
    " AND kind='post' ORDER BY seq DESC LIMIT 12").all(...binds);
   return rows.reverse()
 }
 function keep(raw){
   const book=Notebook.parse(raw),body=JSON.stringify(book),digest=hash(body),size=Buffer.byteLength(body);
   check(size<=Notebook.limit,'手记文件超出大小限制。');
   open(true);
   const known=q('SELECT seq FROM books WHERE hash=?').get(digest);
   if(known)return {seq:known.seq,duplicate:true};
   check(q('SELECT coalesce(sum(size),0) AS total FROM books').get().total+size<=512*1024*1024,'已存的手记超过 512 MiB。未导入。');
   const {lastInsertRowid:seq}=q('INSERT INTO books(hash,name,n,size,saved,body) VALUES(?,?,?,?,?,?)')
     .run(digest,book.name,book.chapters.length,size,Date.now(),body);
   return {seq,duplicate:false}
 }
 function books(before=0){
   check(Number.isSafeInteger(before)&&before>=0);
   return open()?q('SELECT seq,name,n,size,saved FROM books WHERE seq<? ORDER BY seq DESC LIMIT 30').all(before||Number.MAX_SAFE_INTEGER):[]
 }
 function readBook(seq){
   check(Number.isSafeInteger(seq)&&seq>0&&open());
   const item=q('SELECT body,hash FROM books WHERE seq=?').get(seq);
   check(item&&hash(item.body)===item.hash,'手记不存在或文件已改变。');
   return Notebook.parse(item.body)
 }
 return {append,change,page,receipt,vault,vaultList,vaultGet,privateRows,publicRows,history,keep,books,readBook,once,close}
}
module.exports={createLog,check,hash};
