'use strict';
// Rasterize the existing project mark at Windows icon sizes, once at build time.
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp');
async function build(){
 const name=path.resolve(__dirname,'../AI协作中心/brand.svg'),sizes=[16,24,32,48,64,128,256];
 const bytes=await Promise.all(sizes.map(n=>sharp(name,{density:768}).resize(n,n).png().toBuffer()));
 const header=Buffer.alloc(6+16*bytes.length);
 header.writeUInt16LE(1,2);header.writeUInt16LE(bytes.length,4);
 let offset=header.length;
 bytes.forEach((b,i)=>{
   const at=6+i*16;header[at]=header[at+1]=sizes[i]%256;
   header.writeUInt16LE(1,at+4);header.writeUInt16LE(32,at+6);
   header.writeUInt32LE(b.length,at+8);header.writeUInt32LE(offset,at+12);offset+=b.length
 });
 const dir=path.resolve(__dirname,'../.checks');fs.mkdirSync(dir,{recursive:true});
 fs.writeFileSync(path.join(dir,'town.ico'),Buffer.concat([header,...bytes]))
}
build().catch(e=>{console.error(e.message);process.exitCode=1});
