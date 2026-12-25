'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {EventEmitter} = require('node:events');
const dns = require('node:dns').promises;
const https = require('node:https');
const {gzipSync} = require('node:zlib');
const {validateUrls, collect} = require('./research.cjs');

const first = 'https://museum.example.org/gallery';
const second = 'https://museum.example.org/library';
const ip = '93.184.216.34';

// No real DNS resolution or outbound request in this suite.
function network(t, packets = [], dnsAnswers = []) {
  const calls = [], hosts = [];
  t.mock.method(dns.Resolver.prototype,'resolve4', async host => {
    hosts.push(host);
    const result = dnsAnswers.shift() || [ip];
    if (result instanceof Error) throw result;
    return result;
  });
  t.mock.method(https, 'get', (options, callback) => {
    calls.push(options);
    const {code=200, headers={}, body='hello', error, complete=true} = packets.shift() || {};
    const req = new EventEmitter();
    queueMicrotask(() => {
      if (error) { req.emit('error',error); req.emit('close'); return; }
      const response = Object.assign(new EventEmitter(), {
        statusCode:code, headers:{'content-type':'text/html', ...headers}, complete,
        destroyed:false, destroy(){ this.destroyed = true; }
      });
      callback(response);
      if (!response.destroyed) response.emit('data', Buffer.from(body));
      if (!response.destroyed) response.emit('end');
      req.emit('close');
    });
    return req;
  });
  return {calls, hosts};
}

test('research requires an explicit, bounded, distinct set of public HTTPS URLs before DNS', async t => {
  const {calls, hosts} = network(t);
  assert.deepEqual(validateUrls(), []);
  assert.deepEqual(await collect([]), []);
  assert.deepEqual(validateUrls(['https://MUSEUM.example.org:443/gallery?lang=en#part']), [first+'?lang=en']);
  for (const bad of [null, {}, first, Array(1), [1], [first,first+'#other'], [first,second,first+'3',first+'4']])
    await assert.rejects(collect(bad), e => e.public && e.statusCode === 400);
  for (const raw of [
    'file:///D:/page','http://museum.example.org','data:text/plain,x','https://admin:pw@example.org',
    'https://127.0.0.1/','https://[::ffff:10.0.0.1]/','https://0x7f000001','https://2130706433/',
    'https://local.lan','https://example.internal','https://localhost','https://a.localhost','https://user%40museum.example.org/',
    first+'?api_key=private',first+'?X-Amz-Signature=s',first+'?%74oken=x',first+'?next=http://localhost',
    first.replace('.org/', '.org:8443/'),first+'%0aheader',first+'\\invalid',first+' '.repeat(100)
  ]) await assert.rejects(collect([first, raw]), {code:'research_address'});
  assert.deepEqual(hosts, []);
  assert.deepEqual(calls, []);
});

test('research refuses non-public or mixed DNS answers before connecting', async t => {
  const bad = ['0.0.0.0','10.1.2.3','127.99.1.1','100.65.2.3','169.254.169.254','172.31.255.255','192.168.0.6','192.0.2.10',
    '198.18.0.1','198.51.100.33','203.0.113.9','224.1.2.3','255.255.255.255','168.63.129.16','::1'];
  const {calls} = network(t, [], bad.map(x => [ip, x]));
  for (const _ of bad) await assert.rejects(collect([first]), {code:'research_private'});
  assert.equal(calls.length, 0);
});

test('research pins IP, validates TLS domain and sends no browser or task content', async t => {
  const body = gzipSync('<title>Art &amp; Light</title><main><p>Gallery &#x26; clock</p></main>');
  const {calls} = network(t,[{headers:{'content-encoding':'gzip'},body}]);
  const pages = await collect([first+'?page=2#frag'], {keywords:'internal task words'});
  assert.equal(calls.length, 1);
  const opt = calls[0];
  assert.equal(opt.hostname, ip);
  assert.equal(opt.port, 443);
  assert.equal(opt.path, '/gallery?page=2');
  assert.equal(opt.servername, 'museum.example.org');
  assert.equal(opt.headers.Host, opt.servername);
  assert.equal(opt.rejectUnauthorized, true);
  assert.equal(typeof opt.checkServerIdentity, 'function');
  assert.deepEqual(Object.keys(opt.headers).sort(), ['Accept','Accept-Encoding','Host','User-Agent']);
  assert.doesNotMatch(JSON.stringify(opt.headers), /internal task words/);
  assert.deepEqual(pages,[{url:first+'?page=2',title:'Art & Light',text:'Gallery & clock'}]);
});

test('research rechecks every redirect and DNS answer, refusing cross-origin or unbounded chains', async t => {
  const targets = ['https://outside.example.org/', '//127.0.0.1', 'http://museum.example.org/', '?token=private', '/new'];
  const hop = {code:301, headers:{location:'/gallery/', 'set-cookie':'session=secret'}};
  const packets = targets.map(location => ({code:302,headers:{location}}));
  const {calls} = network(t, [...packets,hop,{},hop,hop,hop], [...targets.map(() => [ip]), ['127.0.0.1']]);
  for (const _ of targets) await assert.rejects(collect([first]));
  assert.equal(calls.length,targets.length);
  assert.equal((await collect([first]))[0].url,first+'/');
  assert.equal(calls.at(-1).headers.Cookie,undefined);
  await assert.rejects(collect([first]), {code:'research_redirect'});
  assert.equal(calls.length,targets.length+5);
});

test('research returns inert bounded excerpts, never loads page references, and matches keywords locally', async t => {
  const body = '<title>'+'A'.repeat(180)+'</title><form><input type="hidden" value="'+'h'.repeat(22000)+'">'+
    '<main><script>fetch("https://hidden.example.org")</script><style>body{}</style><nav>hidden</nav>'+
    '<textarea>private</textarea><!--<img src="/skip.jpg">--><img src="/real.png">'+
    '<a href="https://third.example.org/">visit</a><p>'+'文'.repeat(2200)+' SEARCHME\u202e&#65; '+ '图'.repeat(1800)+'</p></main></form>';
  const {calls} = network(t,[{body}, {headers:{'content-type':'text/markdown'},body:'b'.repeat(1199)+'🌊'}]);
  const pages = await collect([first,second], {keywords:['no-match','searchme']});
  assert.deepEqual(pages.map(p => p.url),[first,second]);
  assert.equal(pages[0].title.length,120);
  assert.equal(pages[0].text.length,1200);
  assert.match(pages[0].text,/SEARCHME A/);
  assert.doesNotMatch(pages[0].text,/hidden|private|fetch|style|\.png|\u202e/i);
  assert.equal(pages[1].text.length,1199);
  assert.equal(calls.length,2);
});

test('research rejects attachments, bad encoding, interrupted and oversized content', async t => {
  const huge = Buffer.alloc(2*1024*1024+1,65);
  const packets = [{headers:{'content-type':'image/jpeg'}},{headers:{'content-disposition':'attachment'}},{code:401},
    {body:'<script>document.write("loading")</script>'},{headers:{'content-encoding':'br'}},{body:huge},
    {headers:{'content-encoding':'gzip'},body:gzipSync(huge)},{headers:{'content-length':huge.length}},{complete:false}];
  network(t, packets.slice());
  for (const _ of packets) await assert.rejects(collect([first]), e => e.public && e.statusCode === 502);
});

test('research fails a partial batch explicitly and never exposes raw errors', async t => {
  const secret = new Error('private test hostname and sensitive headers');
  const {calls} = network(t,[{}, {error:secret}],[[ip],[ip],secret]);
  await assert.rejects(collect([first,second], {lang:'en'}), e =>
    e.code === 'research_network' && e.message.startsWith('Source 2.') && !e.message.includes('private test'));
  await assert.rejects(collect([first]), e => e.public && !e.message.includes('private test'));
  assert.equal(calls.length,2);
});

test('research bounds the entire batch with one deadline, with caller cancellation', async t => {
  const {hosts} = network(t);
  await assert.rejects(collect([first], {signal:AbortSignal.abort()}), {code:'research_cancelled'});
  t.mock.method(AbortSignal,'timeout',ms => { assert.equal(ms,24000); return AbortSignal.abort(); });
  await assert.rejects(collect([first,second]), {code:'research_timeout',statusCode:504});
  assert.deepEqual(hosts,[]);
});
