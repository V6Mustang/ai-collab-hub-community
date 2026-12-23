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
fs.copyFileSync(path.join(app,'ARTWORK.md'),path.join(docs,'ARTWORK.md'));
fs.copyFileSync(path.join(app,'LICENSE'),path.join(docs,'LICENSE.txt'));
console.log('Pages assets synced.');
