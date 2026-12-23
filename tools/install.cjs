'use strict';

// Windows, Node.js 24+, no npm dependencies. Only the CLI at the end runs an
// installation. This helper never launches a downloaded script or changes PATH.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {spawnSync} = require('node:child_process');
const repo = 'V6Mustang/ai-collab-hub-community';
const api = 'https://api.github.com/repos/' + repo + '/releases/';
const versionRE = /^v(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})$/;
const shaRE = /^[a-f0-9]{64}$/i;
const maxZip = 64 * 1024 * 1024;
const folder = 'AI协作中心';
const usage = 'node tools/install.cjs --check | --install [--version v2.4.0] [--sha256 <hex>]';
class InstallError extends Error {}
class RateLimited extends InstallError {}
const manifest='https://v6mustang.github.io/ai-collab-hub-community/release.json';
function ensure(condition, message) {
  if (!condition) throw new InstallError(message);
}

function parse(args) {
  const [mode, ...rest] = args;
  ensure(['--check', '--install'].includes(mode) && rest.length % 2 === 0, usage);
  const options = {mode};
  for (let i = 0; i < rest.length; i += 2) {
    const value = rest[i + 1];
    if (rest[i] === '--version' && !options.version && versionRE.test(value)) options.version = value;
    else if (rest[i] === '--sha256' && !options.sha256 && shaRE.test(value)) options.sha256 = value.toLowerCase();
    else throw new InstallError(usage);
  }
  return options;
}

async function read(request, url, limit, asset = false) {
  const signal = AbortSignal.timeout(asset ? 120_000 : 20_000);
  // Only the asset endpoint may redirect, and only to GitHub's HTTPS asset hosts.
  for (let redirects = 0; redirects <= 2; redirects++) {
    const res = await request(url, {
      method:'GET', redirect:'manual', credentials:'omit', signal,
      headers:{'User-Agent':'AI-Collab-Hub-Community-Installer',
               Accept:asset ? 'application/octet-stream' : url===manifest ? 'application/json' : 'application/vnd.github+json'}
    });
    if (asset && [301,302,303,307,308].includes(res.status)) {
      await res.body?.cancel();
      const dest = new URL(res.headers.get('location'));
      ensure(dest.protocol === 'https:' && !dest.port && !dest.username && !dest.password &&
        ['release-assets.githubusercontent.com','objects.githubusercontent.com'].includes(dest.hostname),
        'Untrusted release redirect.');
      url = dest.href;
      continue;
    }
    if (res.status !== 200 || !res.body || Number(res.headers.get('content-length')) > limit) {
      await res.body?.cancel();
      if(url.startsWith(api)&&(res.status===429 || (res.status===403 && res.headers.get('x-ratelimit-remaining')==='0')))
        throw new RateLimited('GitHub anonymous API rate limit reached.');
      throw new InstallError('Release request failed (HTTP '+res.status+'). Check network, version and size.');
    }
    let size = 0;
    const chunks = [];
    for await (const chunk of res.body) {
      size += chunk.length;
      ensure(size <= limit, 'Download exceeds expected size.');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks, size);
  }
  throw new InstallError('Too many release redirects.');
}

async function release(options, request) {
  const endpoint = api + (options.version ? 'tags/' + options.version : 'latest');
  // Anonymous REST requests may share one outbound IP. Only use the separately
  // published manifest when GitHub explicitly reports a rate limit. Do not retry
  // the limited endpoint or ask for a user token. No untrusted download URLs.
  let data,source='github-release';
  try {
    data=JSON.parse((await read(request,endpoint,2*1024*1024)).toString('utf8'));
  } catch (err) {
    if (!(err instanceof RateLimited)) throw err;
    const meta=JSON.parse((await read(request,manifest,32768)).toString('utf8'));
    ensure(meta.source==='https://github.com/'+repo && meta.owner==='V6Mustang' &&
      meta.version==='v2.4.0' && meta.sha256==='e256d1c1c8c2f9bcc755b1db1853fa04604c2693d0fe51c8a3bda9ccb8ee17ee' && meta.bytes===18752616,
      'GitHub API rate limited and published manifest not recognized. Stop and verify the official release.');
    source='verified-pages-manifest';
    data={tag_name:meta.version,draft:false,prerelease:false,assets:[
      {name:meta.file,browser_download_url:meta.url,size:meta.bytes,state:'uploaded',digest:'sha256:'+meta.sha256}
    ]};
  }
  const version = data.tag_name;
  ensure(typeof version === 'string' && versionRE.test(version) &&
    (!options.version || version === options.version) && data.draft === false && data.prerelease === false &&
    Array.isArray(data.assets), 'Invalid or unpublished release.');
  const name = 'AI-Collab-Hub-' + version + '-Windows.zip';
  const url = 'https://github.com/' + repo + '/releases/download/' + version + '/' + name;
  const matches = data.assets.filter(a => a.name === name);
  const item = matches[0];
  ensure(matches.length === 1 && item.browser_download_url === url && item.state === 'uploaded' &&
    Number.isSafeInteger(item.size) && item.size > 0 && item.size <= maxZip &&
    typeof item.digest === 'string' && /^sha256:[a-f0-9]{64}$/i.test(item.digest),
    'Missing or ambiguous official Windows ZIP, size or GitHub SHA-256.');
  const sha256 = item.digest.slice(7).toLowerCase();
  ensure(!options.sha256 || options.sha256 === sha256, 'Release differs from pinned SHA-256.');
  return {version,sha256,url,size:item.size,source};
}

const stat = file => fs.lstatSync(file,{throwIfNoEntry:false});
function ordinary(dir) {
  const info = stat(dir);
  ensure(info?.isDirectory() && !info.isSymbolicLink() &&
    fs.realpathSync.native(dir).toLowerCase() === dir.toLowerCase(), 'Missing or redirected local directory.');
}

// Fixed command. Only verified ZIP bytes go over stdin. No shell interpolation
// of downloaded text, file paths, URLs, version numbers, or user arguments.
const unzip = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
$root = [IO.Path]::GetFullPath($env:HUB_STAGE) + '\'
$memory = [IO.MemoryStream]::new()
[Console]::OpenStandardInput().CopyTo($memory)
$memory.Position = 0
$zip = [IO.Compression.ZipArchive]::new($memory, [IO.Compression.ZipArchiveMode]::Read)
try {
  if ($zip.Entries.Count -lt 1 -or $zip.Entries.Count -gt 512) { throw 'count' }
  $seen = @{}
  $total = 0L
  $buffer = New-Object byte[] 65536
  foreach ($entry in $zip.Entries) {
    $key = $entry.FullName
    if (!$key.StartsWith($env:HUB_FOLDER + '/', [StringComparison]::Ordinal) -or $seen.ContainsKey($key) -or
        $key.Length -gt 160 -or $key -match '[^\p{L}0-9_. /-]' -or
        ($entry.ExternalAttributes -band 0x410) -or
        (($entry.ExternalAttributes -shr 16) -band 0xF000) -notin @(0,0x8000)) { throw 'invalid entry' }
    $seen[$key] = $true
    foreach ($part in $key.Split('/')) {
      if (!$part -or $part -match '^[. ]|[. ]$|^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\.|$)') { throw 'invalid path' }
    }
    $file = [IO.Path]::GetFullPath([IO.Path]::Combine($root,$key))
    if (!$file.StartsWith($root,[StringComparison]::OrdinalIgnoreCase) -or
        $entry.Length -lt 1 -or $entry.Length -gt 32MB) { throw 'invalid entry' }
    $total += $entry.Length
    if ($total -gt 128MB) { throw 'size limit' }
    [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($file))
    $src = $entry.Open()
    try {
      $dst = [IO.File]::Open($file,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
      try {
        $count = 0L
        while (($n = $src.Read($buffer,0,$buffer.Length)) -gt 0) {
          $count += $n
          if ($count -gt $entry.Length) { throw 'overflow' }
          $dst.Write($buffer,0,$n)
        }
        if ($count -ne $entry.Length) { throw 'truncated' }
      } finally { $dst.Dispose() }
    } finally { $src.Dispose() }
  }
} finally { $zip.Dispose(); $memory.Dispose() }
`;
function extract(bytes, stage, powershell) {
  const child = spawnSync(powershell,['-NoLogo','-NoProfile','-NonInteractive','-Command',unzip],{
    input:bytes, shell:false, windowsHide:true, timeout:120_000, maxBuffer:64 * 1024,
    env:{...process.env,HUB_STAGE:stage,HUB_FOLDER:folder}
  });
  ensure(!child.error && child.status === 0, 'Cannot extract this ZIP safely with Windows PowerShell.');
}

function validate(root, version) {
  const app = path.join(root,folder);
  ordinary(app);
  for (const name of ['connect.cjs','index.html','AGENTS.md','hub.cjs','launcher.cjs','第一次使用.html']) {
    const s = stat(path.join(app,name));
    ensure(s?.isFile() && !s.isSymbolicLink() && s.nlink === 1 && s.size > 0, 'Incomplete release.');
  }
  const title = '<title>AI 协作中心 V' + version.slice(1) + '</title>';
  ensure(fs.readFileSync(path.join(app,'index.html'),'utf8').includes(title), 'Release version mismatch.');
}

async function run(args, {request=fetch, local=process.env.LOCALAPPDATA}={}) {
  const options = parse(args);
  ensure(process.platform === 'win32' && Number(process.versions.node.split('.')[0]) >= 24,
    'Windows and Node.js 24+ are required.');
  ensure(local && /^[a-z]:[\\/]/i.test(local) && !local.split(/[\\/]/).includes('..'),
    'LOCALAPPDATA must point to a local directory.');
  const home = path.resolve(local);
  ordinary(home);
  const base = path.join(home,'AI-Collab-Hub');
  if (stat(base)) ordinary(base);
  const powershell = path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
  ensure(stat(powershell)?.isFile(), 'Windows PowerShell is required.');
  const info = await release(options,request);
  const target = path.join(base,info.version);
  const dir = path.join(target,folder);
  if (stat(target)) return {...info,dir,ok:false,status:'exists',message:'Version directory exists. Nothing overwritten. Verify the existing installation before use.'};
  if (options.mode === '--check') return {...info,dir,ok:true,status:'ready',
    next:'node tools/install.cjs --install --version '+info.version+' --sha256 '+info.sha256};

  const bytes = await read(request,info.url,info.size,true);
  ensure(bytes.length === info.size && createHash('sha256').update(bytes).digest('hex') === info.sha256,
    'Downloaded file does not match GitHub size and SHA-256.');
  ordinary(home);
  if (!stat(base)) fs.mkdirSync(base);
  ordinary(base);
  const stage = fs.mkdtempSync(path.join(base,'.install-'));
  try {
    ordinary(stage);
    extract(bytes,stage,powershell);
    validate(stage,info.version);
    ordinary(base);
    ensure(!stat(target),'Installation appeared during download. Nothing overwritten.');
    // Windows refuses to replace a directory with another directory on rename.
    fs.renameSync(stage,target);
  } catch (error) {
    ordinary(base);
    ordinary(stage);
    if (path.dirname(stage) === base && /^\.install-[a-zA-Z0-9]{6}$/.test(path.basename(stage))) {
      fs.rmSync(stage,{recursive:true,force:false});
    }
    throw error;
  }
  return {...info,dir,ok:true,status:'installed',next:'node connect.cjs --check',started:false};
}

module.exports = {run, parse};
if (require.main === module) {
  run(process.argv.slice(2)).catch(error => ({
    ok:false,status:'error',message:error instanceof InstallError ? error.message :
      'Installation stopped. Check GitHub connectivity, local permissions and available disk space.'
  })).then(result => {
    console.log(JSON.stringify(result));
    if (!result.ok) process.exitCode = 1;
  });
}
