export const finishNames={
  none:['Ink','四色'],foil:['Gold foil','烫金'],silver:['Silver foil','烫银'],
  emboss:['Emboss','击凸'],uv:['Spot UV','局部 UV'],gloss:['Gloss','亮面'],holo:['Holographic','镭射']
}

const faces={
  front:'正面',back:'背面',top:'顶面 顶盖',bottom:'底面 底盖',left:'左侧面',right:'右侧面',
  side:'侧面',wall:'侧墙',drawer:'内盒 抽屉',sleeve:'外套 套筒',tube:'筒身',face:'侧面',
  base:'底盒',lid:'盒盖',mailer:'飞机盒'
}

export function findLayers(layers,query){
  const term=query.trim().toLowerCase()
  if(!term)return layers.slice()
  if(/^#(?:-?\d+|".*")$/.test(term))return layers.filter(l=>'#'+JSON.stringify(l.id)===query.trim())
  const words=term.split(/\s+/)
  return layers.filter(l=>{
    const panel=l.panelId||'sheet'
    const names=panel==='sheet'?['跨面整版']:panel.split('-').map(k=>faces[k])
    const finish=l.finish||'none'
    const fields=[l.name,l.content,l.kind,panel,...names,finish,...(finishNames[finish]||[])]
    const text=fields.join('|').toLowerCase().replace(/\s+/g,'')
    return words.every(word=>text.includes(word))
  })
}
