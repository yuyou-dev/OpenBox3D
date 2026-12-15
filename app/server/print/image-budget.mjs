import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import sharp from 'sharp';

export function localPrintAsset(source) {
  const match=typeof source==='string'&&source.match(/^\/api\/project\/assets\/content\?key=([a-f0-9]{64}\.(png|jpg|webp))$/);
  if(match)return {key:match[1],mime:'image/'+(match[2]==='jpg'?'jpeg':match[2])};
}

// 同一次打包的预检、分版和工程附件复用原图，目录不写入诊断。
export function readPrintAsset(directory,key,cache) {
  if(cache?.has(key))return cache.get(key);
  const bytes=fs.readFile(path.join(directory,'assets',key)).catch(()=>{
    throw Object.assign(Error('本机图片缺失或不可读，请重新导入原图'),{status:422});
  });
  cache?.set(key,bytes);
  return bytes;
}

// Native image buffers are outside the worker's V8 heap limit. Budget the sum
// of unique decoded rasters, and share identical assets across placed layers.
export function createPrintImageDecoder(directory,{maxPixels=50_000_000,assetCache}={}) {
  const cache=new Map();let pixels=0;
  return source=>{
    const key=Buffer.isBuffer(source)?createHash('sha256').update(source).digest('hex'):source;
    if(!cache.has(key))cache.set(key,(async()=>{
      let bytes;
      if(Buffer.isBuffer(source))bytes=source;
      else {
        const asset=localPrintAsset(source);
        if(asset)bytes=await readPrintAsset(directory,asset.key,assetCache);
        else if(/^data:image\/(png|jpeg|webp);base64,/.test(source||''))bytes=Buffer.from(source.split(',')[1],'base64');
        else throw Error('图片必须为工作区散列资产或内嵌 PNG/JPEG/WebP');
      }
      const image=sharp(bytes,{limitInputPixels:maxPixels}),metadata=await image.metadata(),size=metadata.width*metadata.height;
      if(!Number.isSafeInteger(size)||size<=0||pixels+size>maxPixels)throw Object.assign(Error(`图稿累计解码像素超过 ${maxPixels/1_000_000}MP 安全预算；请缩小图片像素或减少不同图片`),{status:422,code:'IMAGE_PIXEL_BUDGET'});
      pixels+=size;
      return image.toColourspace('srgb').ensureAlpha().raw().toBuffer({resolveWithObject:true});
    })());
    return cache.get(key);
  };
}
