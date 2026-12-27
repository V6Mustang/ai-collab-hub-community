// Portable personal mail is deliberately not a Notebook. It is opened only in
// the owner's mailbox. A file can never name a live contact, trigger dispatch
// or supply a prompt, a project memory, a reply, or a replay event.
const Seal=(()=>{
 const magic='TOWNMAIL1.',max=16*1024*1024,encoder=new TextEncoder();
 const fail=()=>{throw Error('Invalid private archive')};
 const need=value=>{if(!value)fail()};
 function shape(v,names){
   return v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===names.length&&names.every(k=>Object.hasOwn(v,k))
 }
 const validText=(v,n)=>typeof v==='string'&&v.length<=n&&!!v.trim()&&v.isWellFormed()&&!v.includes('\0');
 const stamp=v=>Number.isSafeInteger(v)&&v>=0&&v<8640000000000000;
 const present=(s,n)=>validText(s,n)&&!/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(s);
 function check(v){
   need(shape(v,['name','agent','topic','letters'])&&present(v.name,100)&&present(v.topic,220)&&
    ['codex','claude','gemini','deepseek'].includes(v.agent)&&Array.isArray(v.letters)&&v.letters.length>0&&v.letters.length<=50000);
   for(const r of v.letters){
     need(shape(r,['text','answer','time','replied','state'])&&validText(r.text,1200)&&stamp(r.time)&&
       ['sending','accepted','replied','uncertain','failed'].includes(r.state));
     if(r.state==='replied')need(validText(r.answer,24000)&&stamp(r.replied));
     else need(r.answer===null&&r.replied===null)
   }
   return v
 }
 function inspect(raw){
   need(typeof raw==='string'&&raw.length<=max&&raw.startsWith(magic)&&raw.length>magic.length+60);
   const b=raw.slice(magic.length);
   need(b.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(b));
   return b
 }
 function encode(bytes){
   if(bytes.toBase64)return bytes.toBase64();
   const pieces=[];
   for(let i=0;i<bytes.length;i+=24576)pieces.push(btoa(String.fromCharCode(...bytes.subarray(i,i+24576))));
   return pieces.join('')
 }
 function decode(base){
   if(Uint8Array.fromBase64)return Uint8Array.fromBase64(base,{lastChunkHandling:'strict'});
   const out=new Uint8Array(base.length/4*3-(base.endsWith('==')?2:base.endsWith('=')?1:0));
   for(let i=0;i<base.length;i+=32768){
     const part=atob(base.slice(i,i+32768));
     for(let j=0;j<part.length;j++)out[i*3/4+j]=part.charCodeAt(j)
   }
   need(encode(out)===base);
   return out
 }
 const validPass=s=>typeof s==='string'&&s.length<=256&&s.isWellFormed()&&Array.from(s.trim()).length>=10;
 async function derive(pass,salt){
   need(validPass(pass));
   const data=encoder.encode(pass);
   const material=await crypto.subtle.importKey('raw',data,'PBKDF2',false,['deriveKey']);
   data.fill(0);
   return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
 }
 const params=iv=>({name:'AES-GCM',iv,tagLength:128,additionalData:encoder.encode(magic)});
 async function pack(data,pass){
   const bytes=encoder.encode(JSON.stringify(check(data)));
   need(bytes.length<=12*1024*1024-80);
   const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
   const key=await derive(pass,salt);
   const encrypted=await crypto.subtle.encrypt(params(iv),key,bytes);
   bytes.fill(0);
   const out=new Uint8Array(28+encrypted.byteLength);
   out.set(salt);out.set(iv,16);out.set(new Uint8Array(encrypted),28);
   return magic+encode(out)
 }
 async function unpack(raw,pass){
   const bytes=decode(inspect(raw)),key=await derive(pass,bytes.subarray(0,16));
   const plain=new Uint8Array(await crypto.subtle.decrypt(params(bytes.subarray(16,28)),key,bytes.subarray(28)));
   try{return check(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(plain)))}
   finally{plain.fill(0)}
 }
 return {pack,unpack,check,inspect,validPass,max}
})();
export {Seal};
