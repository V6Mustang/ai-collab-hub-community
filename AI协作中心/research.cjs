'use strict';

// collect() accepts only explicitly selected public URLs. The separate
// search transport can contact only its fixed JSON endpoints. Neither
// path executes code, uses cookies or proxies, or follows embedded links.
// Everything returned (including titles) is untrusted reference data.
const dns = require('node:dns').promises;
const https = require('node:https');
const net = require('node:net');
const tls = require('node:tls');
const zlib = require('node:zlib');

const MAX_BYTES = 2 * 1024 * 1024;
const TIMEOUT = 24000;
const DENY = new net.BlockList();
for (const cidr of [
  '0.0.0.0/8','10.0.0.0/8','100.64.0.0/10','127.0.0.0/8','169.254.0.0/16',
  '172.16.0.0/12','192.0.0.0/24','192.0.2.0/24','192.88.99.0/24','192.168.0.0/16',
  '198.18.0.0/15','198.51.100.0/24','203.0.113.0/24','224.0.0.0/3','168.63.129.16/32'
]) {
  const [ip, bits] = cidr.split('/');
  DENY.addSubnet(ip, Number(bits), 'ipv4');
}

const messages = {
  urls: ['每次最多选 3 个不同的公开网页。','Choose up to three distinct public pages.'],
  address: ['仅接受公开 HTTPS 网页，不接受内网地址、登录信息或敏感参数。','Use a public HTTPS page without credentials, private addresses or sensitive parameters.'],
  private: ['无法验证为公网地址，已拒绝连接。','The address could not be verified as public. Connection refused.'],
  redirect: ['不跟随跨站或过多的重定向，请核实网页地址。','Too many redirects or a redirect to a different site. Check the URL.'],
  response: ['网站未提供可读正文，请核实网页地址和访问条件。','The site did not provide a readable page. Check the URL and access requirements.'],
  type: ['只读取 HTML、纯文本或 Markdown 正文，不下载附件。','Only HTML, plain text and Markdown pages are supported. Attachments are excluded.'],
  size: ['网页或解压后的正文超过 2 MiB。','The page or decompressed body exceeds 2 MiB.'],
  encoding: ['无法安全解码网页正文。','The page could not be decoded safely.'],
  empty: ['未能取得静态网页正文，请改用可直接阅读的公开页面。','No static text found. Choose a public page with readable content.'],
  timeout: ['读取公开网页超时，请检查网络与来源。','Reading public sources timed out. Check your network and the sources.'],
  cancelled: ['已取消读取公开网页。','Reading public sources was cancelled.'],
  network: ['无法安全连接公开网页，请检查网络、证书和来源。','Could not connect securely to the public page. Check your network, certificate and source.']
};

class ResearchError extends Error {
  constructor(reason, lang, index) {
    const en = lang === 'en';
    const label = index === undefined ? '' : (en ? 'Source ' + (index+1) + '. ' : '来源 ' + (index+1) + '。');
    super(label + messages[reason][Number(en)]);
    this.public = true;
    this.code = 'research_' + reason;
    this.status = this.statusCode = reason === 'timeout' ? 504 :
      ['urls','address','cancelled'].includes(reason) ? 400 : 502;
    this.reason = reason;
  }
}
function check(ok, reason = 'address') { if (!ok) throw new ResearchError(reason); }

function address(raw, base) {
  check(typeof raw === 'string' && raw.length > 0 && raw.length <= 2048 &&
    !/[\x00-\x20\x7f\\]|%(?:0[0-9a-f]|1[0-9a-f]|7f|5c)|^(?:https?:)?\/\/[^/?#]*@/i.test(raw));
  if (!base) check(/^https:\/\/[a-z0-9.-]+(?::443)?(?:[/?#]|$)/i.test(raw));
  let u;
  try { u = new URL(raw, base); } catch { throw new ResearchError('address'); }
  check(u.protocol === 'https:' && !u.port && !u.username && !u.password &&
    u.hostname.length <= 253 &&
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(u.hostname) &&
    !/\.(?:localhost|local|localdomain|internal|lan|intranet|home|corp|arpa|onion|test|invalid|example)$/.test(u.hostname));
  // Explicitly allow only common pagination and language selectors.
  for (const [key, value] of u.searchParams) {
    check(/^(?:id|p|page|lang|locale|year|pid)$/i.test(key) && /^[a-z0-9,_.-]{1,48}$/i.test(value));
  }
  u.hash = '';
  check(u.href.length <= 2048);
  return u;
}

function validateUrls(urls = [], {lang} = {}) {
  if (!Array.isArray(urls) || urls.length > 3) throw new ResearchError('urls', lang);
  const normalized = [];
  for (const raw of urls) {
    let url;
    try { url = address(raw).href; }
    catch { throw new ResearchError('address', lang, normalized.length); }
    if (normalized.includes(url)) throw new ResearchError('urls', lang);
    normalized.push(url);
  }
  return normalized;
}

function decodeBody(data, headers) {
  let bytes;
  try {
    switch ((headers['content-encoding'] || 'identity').toLowerCase()) {
      case 'identity': bytes = data; break;
      case 'gzip': bytes = zlib.gunzipSync(data, {maxOutputLength: MAX_BYTES}); break;
      default: throw new ResearchError('encoding');
    }
    const charset = /charset\s*=\s*["']?([\w-]+)/i.exec(headers['content-type'])?.[1] || 'utf-8';
    return new TextDecoder(charset, {fatal:true}).decode(bytes);
  } catch (e) {
    throw new ResearchError(e.code === 'ERR_BUFFER_TOO_LARGE' ? 'size' : 'encoding');
  }
}

// Connect to the exact IPv4 address checked below. SNI, Host and TLS identity
// use the selected domain, without permitting a second DNS lookup or proxy.
function download(u, ip, signal, index) {
  return new Promise((resolve, reject) => {
    const agent = new https.Agent({keepAlive:false, proxyEnv:{}, maxCachedSessions:0});
    const post = index?.body;
    const authorization = post ? 'Bearer '+index.key : undefined;
    const request = post ? https.request : https.get;
    const req = request({
      ...(post ? {method:'POST'} : {}),
      hostname:ip, family:4, port:443, path:u.pathname + u.search, agent, signal,
      servername:u.hostname, rejectUnauthorized:true, maxHeaderSize:16384,
      checkServerIdentity:(_, cert) => tls.checkServerIdentity(u.hostname, cert),
      headers:{
        Host:u.hostname, Accept:index ? 'application/json' : 'text/html, text/plain;q=0.8, text/markdown;q=0.8',
        'Accept-Encoding':'gzip, identity', 'User-Agent':'AI-Collab-Hub/2.5 (public reader)',
        ...(post ? {'Content-Type':'application/json',Authorization:authorization} : {})
      }
    }, res => {
      const stop = reason => { reject(new ResearchError(reason)); res.destroy(); };
      res.on('error', reject);
      res.on('aborted', () => reject(new ResearchError('network')));
      if ([301,302,303,307,308].includes(res.statusCode) && res.headers.location) {
        resolve({location:res.headers.location});
        res.destroy();
        return;
      }
      if (res.statusCode !== 200) {
        if (index) {
          reject(Object.assign(new ResearchError('response'), {httpStatus:res.statusCode}));
          res.destroy();
          return;
        }
        return stop('response');
      }
      const mime = (res.headers['content-type'] || '').split(';')[0].toLowerCase().trim();
      if (!(index ? ['application/json'] : ['text/html','text/plain','text/markdown']).includes(mime) ||
          res.headers['content-disposition']) return stop('type');
      if (Number(res.headers['content-length']) > MAX_BYTES) return stop('size');
      const chunks = [];
      let size = 0;
      res.on('data', bytes => {
        size += bytes.length;
        if (size > MAX_BYTES) return stop('size');
        chunks.push(bytes);
      });
      res.on('end', () => {
        if (!res.complete) return reject(new ResearchError('network'));
        try { resolve({mime, body:decodeBody(Buffer.concat(chunks), res.headers)}); }
        catch (error) { reject(error); }
      });
    });
    req.once('error', reject);
    req.once('close', () => agent.destroy());
    if (post) req.end(post);
  });
}

const entities = {amp:'&',lt:'<',gt:'>',nbsp:' ',quot:'"',apos:"'",rsquo:'’',lsquo:'‘',ldquo:'“',rdquo:'”',ndash:'–',mdash:'—',copy:'©',hellip:'…'};
function clean(text, html = true) {
  if (html) text = text.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,12});/ig, (all, key) => {
    if (key[0] !== '#') return Object.hasOwn(entities, key) ? entities[key] : all;
    const n = key[1].toLowerCase() === 'x' ? parseInt(key.slice(2),16) : Number(key.slice(1));
    return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : ' ';
  });
  return text.replace(/[\x00-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2066-\u2069\s]+/gu,' ').trim();
}

function visibleText(html) {
  // Static extraction only. No script, stylesheet, image, frame or form loads.
  // Bound the scan and ignore attributes, comments and non-content elements.
  const tagPattern = /<!--|<(?:!|\/?[A-Za-z])[^<>]{0,16384}>/g;
  const lines = [], body = [];
  let inner = 0, skip = null, last = 0;
  html = html.replace(/<input\b[^<>]*>/gi,' ');
  function add(text) {
    if (skip || !text) return;
    lines.push(text);
    if (inner > 0) body.push(text);
  }
  for (let m; (m = tagPattern.exec(html));) {
    const tag = m[0], name = /^<\/?([a-z][\w:-]*)/i.exec(tag)?.[1]?.toLowerCase();
    const closing = tag[1] === '/';
    add(html.slice(last, m.index));
    last = m.index + tag.length;
    if (tag === '<!--') {
      const end = html.indexOf('-->', last);
      last = tagPattern.lastIndex = end < 0 ? html.length : end + 3;
      continue;
    }
    if (skip) { if (closing && name === skip) skip = null; continue; }
    if (!closing && /^(?:script|style|svg|template|noscript|iframe|object|textarea|select|button|nav|footer|title)$/.test(name)) {
      if (!tag.endsWith('/>')) skip = name;
      continue;
    }
    if (name === 'main' || name === 'article') inner = Math.max(0,inner+(closing ? -1 : 1));
  }
  add(html.slice(last));
  const main = clean(body.join(' '));
  return main.length >= 100 ? main : clean(lines.join(' '));
}

function clip(text, cap) {
  const last = text.charCodeAt(cap - 1);
  return text.slice(0, last >= 0xd800 && last <= 0xdbff ? cap - 1 : cap);
}

function extract(page, u, keywords) {
  const html = page.mime === 'text/html';
  const title = html ? clean(/<title\b[^>]{0,256}>([^<]{1,2048})</i.exec(page.body)?.[1] || '') : '';
  let text = html ? visibleText(page.body) : clean(page.body, false);
  check(text.length > 0, 'empty');
  // Local keyword matching only. Neither the question nor the keywords leave
  // the machine as part of the web request. Empty or absent terms use the lead.
  if (text.length > 1200 && keywords.length) {
    const lower = text.toLowerCase();
    for (const term of keywords) {
      const index = lower.indexOf(term);
      if (index < 0) continue;
      let start = Math.max(0, Math.min(index - 300, text.length - 1200));
      if (/[\uDC00-\uDFFF]/.test(text[start])) start++;
      text = text.slice(start);
      break;
    }
  }
  return {url:u.href, title:clip(title || u.hostname,120), text:clip(text,1200)};
}

async function read(url, signal, keywords, index) {
  const resolver = new dns.Resolver({timeout:3000, tries:2});
  const cancel = () => resolver.cancel();
  signal.addEventListener('abort', cancel, {once:true});
  let u = new URL(url);
  try {
    for (let hops = 0; hops <= 2; hops++) {
      signal.throwIfAborted();
      const ips = await resolver.resolve4(u.hostname);
      check(ips.length && ips.every(ip => net.isIPv4(ip) && !DENY.check(ip, 'ipv4')), 'private');
      signal.throwIfAborted();
      const page = await download(u, ips[0], signal, index);
      if (index) {
        check(!page.location, 'redirect');
        return JSON.parse(page.body);
      }
      if (!page.location) return extract(page, u, keywords);
      const next = address(page.location, u);
      check(next.origin === u.origin, 'redirect');
      u = next;
    }
    throw new ResearchError('redirect');
  } finally { signal.removeEventListener('abort', cancel); }
}

async function collect(urls, {lang, signal, keywords} = {}) {
  const sources = validateUrls(urls, {lang});
  if (!sources.length) return [];
  const terms = (Array.isArray(keywords) ? keywords : [keywords]).slice(0,8)
    .filter(term => typeof term === 'string' && term.length > 0 && term.length <= 80)
    .map(term => term.trim().toLowerCase()).filter(Boolean);
  const controller = new AbortController();
  const timeout = AbortSignal.timeout(TIMEOUT);
  const abort = AbortSignal.any([controller.signal, timeout, ...(signal ? [signal] : [])]);
  // Treat incomplete batches as a visible failure. Cancel remaining requests
  // without pretending partial research is complete or repeating any request.
  try {
    return await Promise.all(sources.map(async (url, index) => {
      try { return await read(url, abort, terms); }
      catch (err) {
        const reason = timeout.aborted ? 'timeout' : signal?.aborted ? 'cancelled' :
          err instanceof ResearchError ? err.reason : 'network';
        throw new ResearchError(reason, lang, index);
      }
    }));
  } finally { controller.abort(); }
}

// No caller-supplied endpoint, headers, or request body. API credentials
// can only go to the fixed Tavily host and cannot follow any redirects.
async function readIndex(provider, query, signal) {
  const q = encodeURIComponent(query);
  if (provider === 'Purili')
    return read('https://puri.li/api/search?q='+q, signal, [], {});
  if (provider === 'MDN') {
    const locale = /[\p{Script=Han}]/u.test(query) ? 'zh-CN' : 'en-US';
    return read('https://developer.mozilla.org/api/v1/search?locale='+locale+'&q='+q, signal, [], {});
  }
  check(provider === 'Tavily');
  const key = process.env.AI_HUB_TAVILY_KEY;
  check(typeof key === 'string' && /^tvly-[a-z0-9_-]{8,240}$/i.test(key));
  const body = JSON.stringify({query, max_results:5, search_depth:'basic'});
  return read('https://api.tavily.com/search', signal, [], {body, key});
}

module.exports = {validateUrls, collect, readIndex};
