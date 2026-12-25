'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {EventEmitter} = require('node:events');
const {gzipSync} = require('node:zlib');
const dns = require('node:dns').promises;
const https = require('node:https');
const {validateQuery,search} = require('./web-search.cjs');
const {validateUrls} = require('./research.cjs');

const pub = '93.184.216.34';
const first = {title:'A title',url:'https://example.org/article',description:'A ranked search snippet.'};

function configure(t, value) {
  const old = process.env.AI_HUB_TAVILY_KEY;
  if (value===undefined) delete process.env.AI_HUB_TAVILY_KEY;
  else process.env.AI_HUB_TAVILY_KEY=value;
  t.after(()=>{
    if (old===undefined) delete process.env.AI_HUB_TAVILY_KEY;
    else process.env.AI_HUB_TAVILY_KEY=old;
  });
}
// This suite performs no real DNS queries, searches or account calls.
function network(t,packets=[],addresses=[]) {
  const hosts=[],requests=[];
  t.mock.method(dns.Resolver.prototype,'resolve4',async hostname=>{
    hosts.push(hostname);
    const ips=addresses.shift()||[pub];
    if (ips instanceof Error) throw ips;
    return ips;
  });
  function request(options,callback) {
    const packet=packets.shift()||{};
    const {statusCode=200,headers={},complete=true}=packet;
    const req=new EventEmitter();
    const record={options};
    requests.push(record);
    req.end=body=>{record.body=body};
    queueMicrotask(()=>{
      if(packet.error)req.emit('error',packet.error);
      else {
        const res=Object.assign(new EventEmitter(),{
          statusCode,headers:{'content-type':'application/json; charset=utf-8',...headers},
          complete,destroyed:false,destroy(){this.destroyed=true}
        });
        callback(res);
        if(!res.destroyed)res.emit('data',packet.body??Buffer.from(JSON.stringify(packet.json??{results:[first]})));
        if(!res.destroyed)res.emit('end');
      }
      req.emit('close');
    });
    return req;
  }
  t.mock.method(https,'get',request);
  t.mock.method(https,'request',request);
  return {hosts,requests};
}

test('public keyword validation is synchronous, normalized and refuses obvious private data before DNS',async t=>{
  configure(t);
  const {hosts}=network(t);
  assert.equal(validateQuery('   上海天文馆   展厅   设计  '),'上海天文馆 展厅 设计');
  assert.equal(validateQuery(' Node.js    AbortController.abort() '),'Node.js AbortController.abort()');
  assert.equal(validateQuery('Http methods'),'Http methods');
  assert.equal(validateQuery('词'.repeat(100)).length,100);
  for(const bad of [null,{},'','a','词'.repeat(101),'x\ny','a\tb','a\u202eb','a\ud800',
    'https://example.com','https：／／example.com','www.example.org','server.internal','127.0.0.1','localhost',
    'plan.txt','财务记录.pdf','notes.js','name@domain.net','C:\\private','/etc/passwd','./file','..',
    'token abc','API_KEY abc','password hidden','tvly-test-0123','a-0123456789abcdef','电话 13612345678',
    '1234-5678-9012-3456','[SEARCH] nested','$(shell)','cmd echo','MDN']){
    assert.throws(()=>validateQuery(bad),e=>e.public&&e.en&&e.code==='search_query');
    await assert.rejects(search(bad,{lang:'en'}),e=>e.statusCode===400&&e.message===e.en);
  }
  assert.deepEqual(hosts,[]);
});

test('Purili search sends only normalized keywords to a fixed public host, returns up to three inert snippets',async t=>{
  configure(t);
  const body=gzipSync(JSON.stringify({results:[first,{...first,url:first.url+'#same'},
    {title:'B'.repeat(150),url:'https://example.org/02',description:'<mark>图</mark>\u202e '+'文'.repeat(477)+'🚀'},
    {...first,url:'https://example.org/03'},{...first,url:'https://example.org/04'}]}));
  const {hosts,requests}=network(t,[{body,headers:{'content-encoding':'gzip'}}]);
  const rows=await search(' 上海天文馆   设计 ',{topic:'private',headers:{Cookie:'secret'},provider:'https://invalid.example'});
  assert.deepEqual(hosts,['puri.li']);
  const opt=requests[0].options;
  assert.equal(requests.length,1);
  assert.equal(opt.hostname,pub);
  assert.equal(opt.servername,'puri.li');
  assert.equal(opt.headers.Host,'puri.li');
  assert.equal(opt.port,443);
  assert.equal(opt.rejectUnauthorized,true);
  assert.equal(typeof opt.checkServerIdentity,'function');
  assert.equal(opt.path,'/api/search?q='+encodeURIComponent('上海天文馆 设计'));
  assert.deepEqual(Object.keys(opt.headers).sort(),['Accept','Accept-Encoding','Host','User-Agent']);
  assert.equal(rows.length,3);
  assert.deepEqual(rows[0],{title:first.title,url:first.url,text:first.description,provider:'Purili'});
  assert.equal(rows[1].title.length,120);
  assert.ok(rows[1].text.isWellFormed()&&rows[1].text.length<=480);
  assert.doesNotMatch(rows[1].text,/<mark>|\u202e/);
  for(const r of rows)assert.deepEqual(validateUrls([r.url]),[r.url]);
});

test('MDN searches are scoped and cannot send credentials or import a remote destination from the response',async t=>{
  configure(t,'tvly-synthetic-key-only');
  const valid={title:'中止',mdn_url:'/zh-CN/docs/Web/API/AbortController',summary:'中止异步操作。'};
  const json={documents:[{...valid,mdn_url:'//other.example.org/page'},valid]};
  const {hosts,requests}=network(t,[{json},{json}]);
  const rows=await search('MDN 中止');
  assert.equal(rows.length,1);
  assert.equal(rows[0].url,'https://developer.mozilla.org'+valid.mdn_url);
  assert.equal(rows[0].provider,'MDN');
  await search('AbortController MDN');
  assert.deepEqual(hosts,['developer.mozilla.org','developer.mozilla.org']);
  for(const {options,body} of requests){
    assert.equal(options.headers.Authorization,undefined);
    assert.equal(body,undefined);
  }
  assert.match(requests[0].options.path,/locale=zh-CN/);
  assert.match(requests[1].options.path,/locale=en-US&q=AbortController$/);
});

test('Tavily is explicit opt-in, token only in fixed POST auth header, never in model results or redirects',async t=>{
  const key='tvly-synthetic-key-only';
  configure(t,key);
  const {hosts,requests}=network(t,[
    {json:{results:[{...first,content:key},{...first,url:first.url+'?id='+key,content:'private'},{...first,content:'Public content'}]}},
    {statusCode:302,headers:{location:'https://other.example.org/'}},
    {statusCode:403,body:Buffer.from(key)}
  ]);
  const rows=await search('public terms');
  assert.equal(rows[0].provider,'Tavily');
  assert.equal(rows[0].text,'Public content');
  assert.equal(JSON.stringify(rows).includes(key),false);
  const {options,body}=requests[0];
  assert.equal(options.headers.Authorization,'Bearer '+key);
  assert.equal(options.method,'POST');
  assert.equal(options.path,'/search');
  assert.deepEqual(JSON.parse(body),{query:'public terms',max_results:5,search_depth:'basic'});
  await assert.rejects(search('public terms'),{code:'search_invalid'});
  await assert.rejects(search('public terms'),e=>e.code==='search_blocked'&&!e.message.includes(key));
  process.env.AI_HUB_TAVILY_KEY='bad\nheader';
  await assert.rejects(search('public terms'),{code:'search_key'});
  assert.deepEqual(hosts,Array(3).fill('api.tavily.com'));
});

test('search ignores unverified URLs, result redirectors and title-only responses',async t=>{
  configure(t);
  const bad=['http://example.org/a','file:///a','javascript:alert(1)','https://internal.home/x',
    'https://localhost/x','https://10.0.0.1/','https://user:pass@example.org/','https://example.org/?key=secret',
    'https://example.org/redirect/hidden','https://bit.ly/hidden','https://example.org/%0a',
    'https://example.org/https%3A%2F%2Fother.example.org'];
  const {requests}=network(t,[{json:{results:[null,{},...bad.map(url=>({...first,url})),
    {...first,description:first.title},{...first,description:''}]}}]);
  await assert.rejects(search('public words'),{code:'search_empty'});
  assert.equal(requests.length,1);
});

test('search never follows redirects or retries failures, private addresses and unsafe response bodies',async t=>{
  configure(t);
  const packets=[
    {statusCode:301,headers:{location:'/new'}},
    {statusCode:429},{statusCode:403},{headers:{'content-type':'text/html'}},
    {headers:{'content-disposition':'attachment'}},{body:Buffer.from('not JSON')},
    {body:gzipSync(Buffer.alloc(2*1024*1024+1,65)),headers:{'content-encoding':'gzip'}},
    {json:{error:'private details',results:[first]}},{json:{results:[]}},
    {error:Error('private details')},{complete:false}];
  const {requests}=network(t,packets.slice(),[[pub,'127.0.0.1'],[pub,'10.0.0.1']]);
  const codes=['private','private','invalid','limit','blocked','invalid','invalid','invalid','invalid','invalid','empty','network','network'];
  for(const reason of codes)await assert.rejects(search('public words',{lang:'en'}),
    e=>e.public&&e.message===e.en&&e.code==='search_'+reason&&!e.message.includes('private details'));
  assert.equal(requests.length,packets.length);
});

test('keyword search cancels before DNS and has a single bounded deadline',async t=>{
  configure(t);
  const {hosts}=network(t);
  await assert.rejects(search('public words',{signal:AbortSignal.abort()}),{code:'search_cancelled'});
  t.mock.method(AbortSignal,'timeout',ms=>{assert.equal(ms,24000);return AbortSignal.abort()});
  await assert.rejects(search('public words'),{code:'search_timeout',statusCode:504});
  assert.deepEqual(hosts,[]);
});
