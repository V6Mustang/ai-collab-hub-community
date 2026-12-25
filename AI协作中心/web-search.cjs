'use strict';

// A flow grants permission to send a short public query. No task, filename,
// transcript, local path, cookie, URL or custom provider supplied by a model.
const {validateUrls, readIndex} = require('./research.cjs');

const reasons = {
  query:['请使用 2–100 字的单行公开关键词，不要包含个人信息、凭据、路径、文件名、网址或指令。','Use 2–100 characters of public keywords on one line. Omit personal data, credentials, paths, filenames, URLs and commands.'],
  cancelled:['检索已取消。','Search cancelled.'],
  timeout:['检索超时，未自动重试。','Search timed out. No automatic retry.'],
  empty:['未找到可核验的 HTTPS 搜索摘要。请检查关键词或改用指定网页。','No verifiable HTTPS snippets found. Check the query or use specific pages.'],
  invalid:['检索响应格式不符，未当作搜索结果使用。','Invalid response. No search results accepted.'],
  private:['检索服务地址未通过公网校验，已拒绝连接。','The search host failed public address validation. Connection refused.'],
  blocked:['检索服务拒绝了请求，请检查访问条件或密钥。','The service rejected the search. Check access and credentials.'],
  limit:['检索服务已限流，请稍后再试。未自动重试。','Search rate limited. Try later. No automatic retry.'],
  key:['请核对 AI_HUB_TAVILY_KEY 的格式。','Check the format of AI_HUB_TAVILY_KEY.'],
  network:['无法安全连接检索服务，请检查网络或证书。','Could not securely reach the search service. Check the network and certificate.']
};
function problem(reason,lang,provider='') {
  const [zh,en] = reasons[reason].map(msg => provider ? provider+' · '+msg : msg);
  const statusCode = ['query','cancelled','key'].includes(reason) ? 400 :
    reason==='timeout' ? 504 : reason==='limit' ? 429 : 502;
  return Object.assign(Error(lang==='en' ? en : zh), {
    public:true, en, code:'search_'+reason, statusCode, status:statusCode
  });
}

// This is a guard against obvious leaks, not a classifier for proprietary
// terms. Users should grant search only on tasks suitable for public queries.
const sensitive = /(?:\b(?:api[ _-]?key|secret|cookie|bearer|token|password|passwd|authorization|private[ _-]?key|session[ _-]?id|credential|localhost|intranet|internal|confidential|ssh-rsa|BEGIN RSA)\b|密码|口令|密钥|秘钥|验证码|内部资料|机密|凭据|身份证|内网|(?:sk|gh[pousr]|github_pat|tvly|xox[baprs]|AKIA)[_-][a-z0-9-]{4}|(?:[a-f0-9]{12,})|[a-f0-9]{8}-(?:[a-f0-9]{4}-){2}|(?:\d[ ().-]*){8,}|(?:\d{1,3}\.){3}\d{1,3})/i;
const filename = /(?:^|[^\p{L}\p{N}])(?:www\.|(?:[\p{L}\p{N}_-]+\.)+(?:com|net|org|edu|gov|int|mil|info|online|xyz|tech|ai|io|co|cn|us|me|uk|de|fr|tw|hk|jp|ru|in|dev|app|cloud|site|local|lan|corp|home|invalid|test|internal|html?|php|tsx?|jsx?|cjs|mjs|md|log|json|txt|pdf|docx?|xlsx?|pptx?|csv|ps1|cmd|bat|exe|dll|py|png|jpe?g|webp|svg|mp[34]|zip|7z|rar|pem|key|env|ini|ya?ml)\b)/iu;
function validateQuery(raw,{lang='zh'}={}) {
  const fail = () => {throw problem('query',lang)};
  if (typeof raw!=='string' || !raw.isWellFormed() || raw.length>200 ||
      /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(raw)) fail();
  const q = raw.normalize('NFKC').trim().replace(/ +/g,' ');
  if (q.length<2 || q.length>100 || !/^[\p{L}\p{N}][\p{L}\p{N}\p{M} .,'’#+()_?，。、？-]*$/u.test(q) ||
      sensitive.test(q) || filename.test(q.replace(/\b(?:node|vue|next|three|nuxt|react|d3|angular)\.js\b/gi,'js')) || /\.\.|(?:^| )\.|[a-zA-Z0-9_+-]{36,}|(?:^| )[awpt]-[0-9a-z]{10}/i.test(q) ||
      /^MDN$/i.test(q) ||
      /^(?:shell|cmd|powershell|curl|wget) /i.test(q)) fail();
  const user = process.env.USERNAME;
  if (user && user.length>=4 && q.toLowerCase().includes(user.toLowerCase())) fail();
  return q;
}

function snippet(value,max) {
  if (typeof value!=='string'||!value.isWellFormed()) return '';
  const key = process.env.AI_HUB_TAVILY_KEY;
  if (key && value.includes(key)) return '';
  return value.replace(/<[^<>]{0,1024}>/g,' ').replace(/[\p{Cc}\p{Cf}\s]+/gu,' ').trim()
    .slice(0,max).replace(/[\ud800-\udbff]$/,'');
}
function results(data,provider,lang) {
  const list = provider==='MDN' ? data?.documents : data?.results;
  if (!Array.isArray(list) || data.error || data.errors?.length)
    throw problem('invalid',lang,provider);
  const output = [];
  for (const row of list.slice(0,20)) {
    if (!row || typeof row!=='object') continue;
    let raw = row.url;
    if (provider==='MDN') {
      if (typeof row.mdn_url!=='string' || !/^\/(?:en-US|zh-CN)\/docs\//i.test(row.mdn_url)) continue;
      raw = 'https://developer.mozilla.org'+row.mdn_url;
    }
    let url;
    try {
      url = validateUrls([raw])[0];
      // The hub links to sources, never to a search-engine redirector.
      const u = new URL(url);
      const target = decodeURIComponent(u.pathname+u.search);
      if (/(?:^|\.)(?:puri\.li|tavily\.com|bit\.ly|t\.co|tinyurl\.com)$/i.test(u.hostname) ||
          /(?:tvly-|sk-|ghp_)[a-z0-9_-]{8,}/i.test(u.hostname+target) ||
          /\/(?:redirect|out|go|link)(?:\/|\?|$)|https?:|[\\\p{Cc}\p{Cf}]/iu.test(target)) continue;
    } catch { continue; }
    if (output.some(x => x.url===url)) continue;
    const title = snippet(row.title,120);
    const text = snippet(row[provider==='MDN'?'summary':provider==='Tavily'?'content':'description'],480);
    if (title && text && text!==title) output.push({title,url,text,provider});
    if (output.length===3) break;
  }
  if (!output.length) throw problem('empty',lang,provider);
  return output;
}

async function search(raw,{lang='zh',signal}={}) {
  const query = validateQuery(raw,{lang});
  const key = process.env.AI_HUB_TAVILY_KEY;
  // A standalone MDN keyword scopes a query to Mozilla's documentation.
  // A configured Tavily key is explicit opt-in, never a paid fallback.
  const provider = /(?:^| )MDN(?: |$)/i.test(query) ? 'MDN' : key ? 'Tavily' : 'Purili';
  if (provider==='Tavily' && !/^tvly-[a-z0-9_-]{8,240}$/i.test(key)) throw problem('key',lang);
  const term = provider==='MDN' ? query.replace(/(?:^| )MDN(?= |$)/ig,' ').trim().replace(/ +/g,' ') : query;
  if (!term) throw problem('query',lang);
  const deadline = AbortSignal.timeout(24000);
  const abort = signal ? AbortSignal.any([deadline,signal]) : deadline;
  let data;
  try {
    abort.throwIfAborted();
    data = await readIndex(provider,term,abort);
    abort.throwIfAborted();
  } catch (err) {
    const reason = signal?.aborted ? 'cancelled' : deadline.aborted ? 'timeout' :
      err.httpStatus===429 ? 'limit' : [401,402,403,432,433].includes(err.httpStatus) ? 'blocked' :
      err.reason==='private' ? 'private' : err instanceof SyntaxError ||
      ['redirect','type','encoding','size'].includes(err.reason) ? 'invalid' : 'network';
    throw problem(reason,lang,provider);
  }
  return results(data,provider,lang);
}

module.exports = {search,validateQuery};
