'use strict';
// Keep Pages self-contained without exposing the working installation.
const fs=require('node:fs'), path=require('node:path');
const root=path.resolve(__dirname,'..'), app=path.join(root,'AI协作中心'), docs=path.join(root,'docs');
const dest=path.join(docs,'art');
fs.mkdirSync(dest,{recursive:true});
const list=['brand.svg','pet-parts.js','pet-art.js','rice.js','pets.css','pet-motion.css','rice.css'];
for(const name of list)fs.copyFileSync(path.join(app,name),path.join(dest,name));
for(const image of ['white-dragon','claude-amber','gemini','gemini-base','costume','sleeves','rice-a3','rice-a3-base','rice-a3-trim','rice-book']){
 fs.copyFileSync(path.join(app,'avatars',image+'.png'),path.join(dest,image+'.png'));
}
fs.writeFileSync(path.join(docs,'.nojekyll'),'');
const release=JSON.parse(fs.readFileSync(path.join(docs,'release.json'),'utf8'));
// Ship the reviewed installer through Pages as well as the tagged source.
if(!/^v\d+\.\d+\.\d+$/.test(release.version))throw Error('Invalid version');
const installer=fs.readFileSync(path.join(root,'tools','install.cjs'));
const digest=require('node:crypto').createHash('sha256').update(installer).digest('hex');
if(digest!==release.installer.sha256)throw Error('Installer differs from the pinned release');
const mirror=path.join(docs,'installers',release.version);
fs.mkdirSync(mirror,{recursive:true});
fs.writeFileSync(path.join(mirror,'install.cjs'),installer);
const guide=release.source+'/blob/'+release.version+'/AI协作中心/USER_GUIDE.en.md';
for (const file of ['ARTWORK.md','ARTWORK.en.md']) {
 const markdown=fs.readFileSync(path.join(app,file),'utf8')
  .replaceAll('](./USER_GUIDE.en.md)',']('+guide+')')
  .replaceAll('](./LICENSE)','](./LICENSE.txt)');
 fs.writeFileSync(path.join(docs,file),markdown);
}
fs.copyFileSync(path.join(app,'LICENSE'),path.join(docs,'LICENSE.txt'));
console.log('Pages assets synced.');
