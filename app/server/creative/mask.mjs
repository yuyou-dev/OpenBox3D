import sharp from 'sharp';
// Explicit production mask conversion, never inferred background removal.
// Input: native-generated white ink on black. Output: solid ink RGB + luminance alpha.
export async function importMask(bytes, color = '#ffffff') {
  if (!/^#[0-9a-f]{6}$/i.test(color)) throw Error('遮罩油墨颜色须为 #RRGGBB');
  const {data,info}=await sharp(bytes,{limitInputPixels:16_000_000}).removeAlpha().toColourspace('srgb').raw().toBuffer({resolveWithObject:true});
  const alpha=Buffer.alloc(info.width*info.height);let min=255,max=0;
  for(let i=0;i<alpha.length;i++) {
    const r=data[i*info.channels],g=data[i*info.channels+1],b=data[i*info.channels+2];
    // 原生黑白生图的抗锯齿像素可能带轻微色偏；仍拒绝明显彩色图稿。
    if(Math.max(r,g,b)-Math.min(r,g,b)>24) throw Error('遮罩转换仅接受黑白图；彩色图或棋盘底请重新生成');
    const value=Math.round((r+g+b)/3);alpha[i]=value<8?0:value>247?255:value;min=Math.min(min,alpha[i]);max=Math.max(max,alpha[i]);
  }
  if(min!==0 || max!==255) throw Error('遮罩需包含纯黑背景与纯白图案');
  return sharp({create:{width:info.width,height:info.height,channels:3,background:color}}).joinChannel(alpha,{raw:{width:info.width,height:info.height,channels:1}}).png().toBuffer();
}
