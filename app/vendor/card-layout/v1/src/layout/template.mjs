// A new document is independent of the optional packaging example.
export function blankSource(){return {
 schema:'box3d-layout',schemaVersion:1,title:'新建排版画板',
 page:{width:90,height:120,padding:5,fontFamily:'Noto Sans CJK SC, PingFang SC, sans-serif',fontSize:6.8,lineHeight:1.45,columns:2,gap:2.4},
 blocks:[{id:'content',kind:'richtext',title:'正文',span:2,content:{type:'doc',content:[
  {type:'heading',attrs:{level:2},content:[{type:'text',text:'在纸上，精确表达。'}]},
  {type:'paragraph',content:[{type:'text',text:'在左侧输入文字，右侧查看毫米尺寸下的实际排版。'}]}
 ]}}]
};}
