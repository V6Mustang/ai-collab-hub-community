'use strict';
const tPngUpload=globalThis.HubLocale?.text||((s,...a)=>typeof s==='string'?s:s.reduce((v,k,i)=>v+(i?String(a[i-1]):'')+k,''));

// Shared by the browser, the CLI and the file store. No decoding, no scanning
// for marker strings and no disclosure of anything following the first IEND.
(function(){
  const node = typeof module === 'object' && module.exports;
  const table = Uint32Array.from({length:256}, (_,n)=>{
    for(let k=0;k<8;k++) n = (n>>>1) ^ (n&1 ? 0xedb88320 : 0);
    return n;
  });
  const crc = node ? require('node:zlib').crc32 : (bytes,seed=0) => {
    let n=seed^0xffffffff;
    for(let i=0;i<bytes.length;i++) n=(n>>>8)^table[(n^bytes[i])&255];
    return (n^0xffffffff)>>>0;
  };
  function check(ok,msg){
    if(!ok) throw new Error(msg || tPngUpload('PNG 数据块损坏或不完整，无法生成副本。'));
  }
  // Shared files arrive in one piece. Workspace originals may span many
  // chunks. Retain only a header and CRC, never concatenate gigabytes.
  function reader(originalSize){
    const scratch=new Uint8Array(13), view=new DataView(scratch.buffer);
    let used=0, pos=0, phase='signature', remaining=0, type, sum;
    let data=false, width, height, size;
    check(Number.isSafeInteger(originalSize) && originalSize>=57,tPngUpload('PNG 文件不完整。'));
    function write(bytes){
      check(bytes instanceof Uint8Array && pos+bytes.length<=originalSize);
      let i=0;
      while(i<bytes.length){
        if(phase==='end'){pos+=bytes.length-i;return}
        if(phase==='payload'){
          const n=Math.min(remaining,bytes.length-i);
          const piece=bytes.subarray(i,i+n);
          sum=crc(piece,sum);
          if(type===0x49484452) scratch.set(piece,13-remaining);
          i+=n;pos+=n;remaining-=n;
          if(!remaining){
            if(type===0x49484452){width=view.getUint32(0);height=view.getUint32(4)}
            phase='crc';
          }
          continue;
        }
        const need=phase==='crc'?4:8,n=Math.min(need-used,bytes.length-i);
        scratch.set(bytes.subarray(i,i+n),used);
        i+=n;pos+=n;used+=n;
        if(used<need)continue;
        used=0;
        if(phase==='signature'){
          check(view.getUint32(0)===0x89504e47 && view.getUint32(4)===0x0d0a1a0a,tPngUpload('文件不是有效的 PNG。'));
          phase='header';
        }else if(phase==='header'){
          remaining=view.getUint32(0);type=view.getUint32(4);
          check(pos+remaining+4<=originalSize);
          if(pos===16) check(type===0x49484452 && remaining===13);
          else check(type!==0x49484452);
          if(type===0x49444154 && remaining)data=true;
          if(type===0x49454e44)check(remaining===0 && data);
          sum=crc(scratch.subarray(4,8));
          phase=remaining?'payload':'crc';
        }else{
          check(sum===view.getUint32(0),tPngUpload('PNG 数据块 CRC 校验失败，请重新导出。'));
          if(type===0x49454e44){size=pos;phase='end'}
          else phase='header';
        }
      }
    }
    function finish(){
      check(phase==='end' && pos===originalSize,tPngUpload('PNG 缺少完整的结束块 IEND，请重新导出。'));
      check(width>0 && height>0,tPngUpload('PNG 尺寸无效。'));
      return {originalSize,size,trailingBytes:originalSize-size,width,height};
    }
    return {write,finish};
  }
  function inspect(bytes){
    const scan=reader(bytes.length);
    scan.write(bytes);
    const info=scan.finish();
    const {width,height}=info;
    check(width<=16384 && height<=16384 && width*height<=64000000,
      tPngUpload('图片尺寸无效或过大，请将长边控制在 16384 像素内，总像素不超过 6400 万。'));
    return info;
  }
  const api=Object.freeze({inspect,reader});
  if(node) module.exports=api;
  else window.PngUpload=api;
})();
