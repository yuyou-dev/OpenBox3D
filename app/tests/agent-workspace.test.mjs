import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorkspaceRegistry, acknowledgementOf } from '../server/agent/workspace.mjs';
import { compileAssets } from '../src/creative/workflow.js';

test('工作台返回首页后清除上一份工程及回执，保留未保存保护',()=>{
  const r=createWorkspaceRegistry();
  const page={sessionId:'tab',projectId:'a',projectName:'原稿',selectedLayerId:3,selection:{face:'front'},
    revision:'r2',lastAppliedRevision:'r1',lastAppliedPlanId:'plan',presentation:'ready',view:'three',focused:true};
  r.heartbeat(page);
  const original=r.bind({sessionId:'tab',projectId:'a',taskId:'old'});
  assert.equal(r.check(original.bindingId).session.projectName,'原稿');
  // Older clients may keep sending the last open document after returning home.
  r.heartbeat({...page,projectId:null,view:'home',saving:true,dirty:true});
  assert.throws(()=>r.check(original.bindingId),/切换工程/);
  const home=r.bind({sessionId:'tab',projectId:null,taskId:'new'});
  assert.throws(()=>r.check(home.bindingId),/未保存/);
  const [current]=r.list();
  assert.equal(current.view,'home');
  assert.equal(current.presentation,'pending');
  assert.equal(current.focused,true);
  for(const key of ['projectName','revision','selectedLayerId','selection','lastAppliedPlanId','lastAppliedRevision']){
    assert.ok(current[key]==null,key);
  }
  r.heartbeat({...page,projectId:null,view:'home',presentation:'background'});
  assert.equal(r.check(home.bindingId).session.presentation,'background');
});

test('绑定不跟随焦点；切换工程再切回来也不能复活旧目标；其他任务不能抢占',()=>{
  let now=0;const r=createWorkspaceRegistry(()=>now);
  r.heartbeat({sessionId:'tab1',projectId:'a',revision:'r1'});
  r.heartbeat({sessionId:'tab2',projectId:'b',revision:'r2',focused:true});
  const b=r.bind({sessionId:'tab1',projectId:'a',taskId:'task1'});
  assert.equal(r.check(b.bindingId).session.projectId,'a');
  assert.throws(()=>r.bind({sessionId:'tab1',projectId:'a',taskId:'task2'}),/其他任务/);
  r.heartbeat({sessionId:'tab1',projectId:'b',revision:'r2'});
  r.heartbeat({sessionId:'tab1',projectId:'a',revision:'r1'});
  assert.throws(()=>r.check(b.bindingId),/切换/);
  const next=r.bind({sessionId:'tab1',projectId:'a',taskId:'task1'});
  r.heartbeat({sessionId:'tab1',projectId:'a',revision:'r1',dirty:true});
  assert.throws(()=>r.check(next.bindingId),/未保存/);
  r.heartbeat({sessionId:'tab1',projectId:'a',revision:'r1',saving:true});
  assert.throws(()=>r.check(next.bindingId),/正在保存/);
  r.heartbeat({sessionId:'tab1',projectId:'a',revision:'r1'});
  assert.throws(()=>r.check(next.bindingId,{revision:'old'}),/修订/);
  now=16000;assert.throws(()=>r.check(next.bindingId),/断开/);
});

test('整体验收门禁、跨面图集裁切和独立工艺图层',()=>{
  const run={approvedConceptId:null,assets:[]};assert.throws(()=>compileAssets(run),/确认整体/);
  run.approvedConceptId='c1';
  run.assets=[{conceptId:'c1',name:'山水',role:'artwork',layerImage:{imgSrc:'asset',imgW:2048,imgH:768,pxw:2048},placements:[{panelId:'front',x:0,y:0,w:80,h:60,crop:[0,0,.5,1]},{panelId:'right',x:80,y:0,w:80,h:60,crop:[.5,0,.5,1]}]},
    {conceptId:'c1',name:'金箔纹样',role:'foil-mask',layerImage:{imgSrc:'mask'},placements:[{panelId:'front',x:1,y:1,w:10,h:10}]}];
  const layers=compileAssets(run);assert.equal(layers.length,3);assert.equal(layers[0].imgSrc,layers[1].imgSrc);assert.deepEqual(layers[1].crop,[.5,0,.5,1]);assert.equal(layers[2].finish,'foil');
  run.approvedConceptId='c2';assert.throws(()=>compileAssets(run),/旧概念/);
});

test('黑白遮罩导入得到真实透明像素，彩色图不被猜测去背景',async()=>{
  const {importMask}=await import('../server/creative/mask.mjs'); const {default:sharp}=await import('sharp');
  const input=await sharp(Buffer.from([0,0,0,255,255,255]),{raw:{width:2,height:1,channels:3}}).png().toBuffer();
  const output=await importMask(input,'#123456');
  const {data,info}=await sharp(output).raw().toBuffer({resolveWithObject:true});
  assert.equal(info.channels,4);assert.deepEqual([...data],[18,52,86,0,18,52,86,255]);
  const tintedEdge=await sharp(Buffer.from([0,0,0,150,160,172,255,255,255]),{raw:{width:3,height:1,channels:3}}).png().toBuffer();
  const tintedOutput=await importMask(tintedEdge,'#123456');
  const tintedData=await sharp(tintedOutput).raw().toBuffer();
  assert.equal(tintedData[3],0);assert.ok(tintedData[7]>0&&tintedData[7]<255);
  const colorful=await sharp({create:{width:2,height:1,channels:3,background:'#ff0000'}}).png().toBuffer();
  await assert.rejects(importMask(colorful),/仅接受黑白/);
});


test('网页已接收的修订与后来缩略图保存分开确认',()=>{
  const binding={lastResult:{planId:'p',revision:'applied'}};
  assert.equal(acknowledgementOf(binding,{revision:'older'}).received,false);
  const session={lastAppliedPlanId:'p',lastAppliedRevision:'applied',revision:'thumbnail-saved'};
  assert.equal(acknowledgementOf(binding,session).status,'synced-then-updated');
  assert.equal(acknowledgementOf(binding,session).received,true);
});

test('E03 两个真实回执快照重放：后续保存不撤销已收到状态，新计划不沿用旧回执',async()=>{
  const {rememberAppliedRevision}=await import('../src/agent/workspace/receipt.js');
  const projectId='6836b225-f176-4130-ae77-6ea596e04eb2', planId='24665cb9-accd-456f-b4b2-90a05847e4b8';
  const A='adaef1cd7aca77d032ce4409590116f5b8ab061eec5bdb41e1beb013fbc098f0';
  const B='5534ff140b26d80bf1f4311bd14c7bd4f3a381406db681cea01683829d589718';
  const C='350517801cca4a4a05c0630b0609c482f81a6def741dafed90c5c1af9eb56391';
  const sessionId='a47486b5-ffc4-4c4c-b93a-d5f24a85f242', base={sessionId,projectId,dirty:false,saving:false,lastAppliedPlanId:planId};
  const r=createWorkspaceRegistry();r.heartbeat({...base,revision:'before'});
  const binding=r.bind({sessionId,projectId,taskId:'E03'});
  r.applied({bindingId:binding.bindingId,result:{projectId,planId,revision:A,appliedAt:'2026-09-12T10:28:39.651Z'}});
  const before=r.heartbeat({...base,revision:B,lastAppliedRevision:A}); // 08-context-ack
  assert.equal(acknowledgementOf(binding,before.session).status,'synced-then-updated');
  const after=r.heartbeat({...base,revision:C,lastAppliedRevision:B}); // 13-context-after-inspection
  assert.equal(acknowledgementOf(binding,after.session).received,true);
  assert.equal(acknowledgementOf(binding,after.session).status,'synced-then-updated');
  assert.equal(binding.receipt.revision,A);
  const remounted=r.heartbeat({...base,revision:C});
  assert.equal(acknowledgementOf(binding,remounted.session).received,true,'同一绑定丢失内存 revision 后仍保留已收到事实');

  // Hook 直接复用此纯逻辑；接受同计划后续版本 B/C 不会覆盖首次实际接收的 A。
  const first=rememberAppliedRevision(null,{projectId,planId,revision:A});
  assert.equal(rememberAppliedRevision(first,{projectId,planId,revision:B}),first);
  assert.equal(rememberAppliedRevision(first,{projectId,planId,revision:C}),first);
  assert.equal(rememberAppliedRevision(first,{projectId:'other',planId,revision:B}).revision,B);
  const secondPlan='next-plan', next=rememberAppliedRevision(first,{projectId,planId:secondPlan,revision:'next-applied'});
  assert.equal(next.planId,secondPlan);assert.equal(next.revision,'next-applied');
  r.applied({bindingId:binding.bindingId,result:{projectId,planId:secondPlan,revision:'next-applied',appliedAt:'2026-09-12T11:00:00Z'}});
  assert.equal(acknowledgementOf(binding,r.check(binding.bindingId).session).received,false);
  const unreceived=r.heartbeat({...base,lastAppliedPlanId:secondPlan,revision:C,lastAppliedRevision:A});
  assert.equal(acknowledgementOf(binding,unreceived.session).status,'pending');
  const received=r.heartbeat({...base,lastAppliedPlanId:secondPlan,revision:'next-applied'});
  assert.equal(acknowledgementOf(binding,received.session).status,'synced');

  // 历史回执不参与写入授权，原 dirty / saving / revision / 解绑保护继续生效。
  r.heartbeat({...base,lastAppliedPlanId:secondPlan,revision:'next-applied',dirty:true});
  assert.throws(()=>r.check(binding.bindingId),/未保存/);
  r.heartbeat({...base,lastAppliedPlanId:secondPlan,revision:'next-applied',saving:true});
  assert.throws(()=>r.check(binding.bindingId),/正在保存/);
  r.heartbeat({...base,lastAppliedPlanId:secondPlan,revision:'next-applied'});
  assert.throws(()=>r.check(binding.bindingId,{revision:A}),/修订/);
  r.release(sessionId);assert.throws(()=>r.check(binding.bindingId),/解除绑定/);
  const rebound=r.bind({sessionId,projectId,taskId:'E03'});
  assert.equal(rebound.receipt,undefined,'新绑定不继承历史回执');
});

test('过期心跳不能复活绑定，缺失插件版本保持未知',()=>{
  let now=0;
  const registry=createWorkspaceRegistry(()=>now);
  const page={sessionId:'page',projectId:'project'};
  registry.heartbeat(page);
  const old=registry.bind({...page,taskId:'first',clientVersion:'0.4.0'});
  assert.equal(old.clientVersion,'0.4.0');
  now=16001;
  assert.equal(registry.heartbeat(page).binding,null);
  assert.throws(()=>registry.check(old.bindingId),/重新握手/);
  assert.equal(registry.bind({...page,taskId:'second'}).clientVersion,undefined);
});

test('摘要只保存字段类别、面板和保护层编号，不包含文字、路径和图像',async()=>{
  const {changeSummary,changeText}=await import('../src/agent/workspace/change.js');
  const {designDiff}=await import('../server/agent-plans.mjs');
  const before={meta:{name:'保密'},design:{layers:[{id:1,panelId:'front',content:'保密'}]}};
  const after=structuredClone(before);
  Object.assign(after.design.layers[0],{content:'新文案',imgSrc:'file:///private',color:'#ff0000'});
  const change=changeSummary(designDiff(before,after),before,after,{layerIds:[4],fonts:true});
  assert.match(changeText(change),/正面 #1 文字、图片、颜色/);
  assert.deepEqual(change.protectedItems,['图层 #4','字体字重']);
  assert.doesNotMatch(JSON.stringify(change),/保密|新文案|private|ff0000/);
});

test('摘要以当前版本层序表示旧稿字符串身份，删除层使用原序号，保护范围有总数',async()=>{
  const {changeSummary,changeText}=await import('../src/agent/workspace/change.js');
  const {designDiff}=await import('../server/agent-plans.mjs');
  const before={meta:{},design:{layers:[
    {id:'private/folder',panelId:'back'},{id:'private-name',panelId:'front',content:'old'},
    ...Array.from({length:14},(_,i)=>({id:'private-'+i,panelId:'top'}))
  ]}};
  const after=structuredClone(before);
  after.design.layers.shift();
  after.design.layers[0].content='new';
  const preserve={logoLayerIds:['private-0'],layerIds:after.design.layers.slice(2).map(l=>l.id)};
  const summary=changeSummary(designDiff(before,after),before,after,preserve);
  assert.doesNotMatch(JSON.stringify(summary),/private|folder|old|new/);
  assert.match(changeText(summary),/背面 第1层 移除 · 正面 第1层 文字/);
  assert.ok(summary.protectedItems.includes('标志内容 第2层'));
  assert.ok(summary.protectedItems.includes('图层共 13 层'));
});

test('副本不要求源页接收，源页脏稿和同名计划都不能认领该回执',()=>{
  const lastResult={projectId:'copy',planId:'p',revision:'r2'};
  const session={projectId:'source',revision:'r1',dirty:true,lastAppliedPlanId:'p',lastAppliedRevision:'r2'};
  const ack=acknowledgementOf({lastResult},session);
  assert.equal(ack.received,false);
  assert.equal(ack.status,'copied');
});

test('只唤醒当前绑定页，不发送内容；旧监听清理与过期写入不能覆盖新监听',()=>{
  const r=createWorkspaceRegistry(),events=[];
  for(const sessionId of ['a','b'])r.heartbeat({sessionId,projectId:'p',revision:'r1'});
  assert.throws(()=>r.listen('c',()=>{}),/断开/);
  const drop=r.listen('a',()=>events.push('old'));
  const close=r.listen('a',(...args)=>events.push(['a',...args]));
  r.listen('b',()=>events.push('b'));
  drop();
  const {bindingId}=r.bind({sessionId:'a',projectId:'p',taskId:'t'});
  r.enqueue({bindingId,projectId:'p',revision:'r1'});
  r.applied({bindingId,result:{appliedAt:'02'}});
  r.applied({bindingId,result:{appliedAt:'01'}});
  r.release('a');
  r.applied({bindingId,result:{appliedAt:'03'}});
  close();
  const next=r.bind({sessionId:'a',projectId:'p',taskId:'s'});
  assert.throws(()=>r.release('a',bindingId),/绑定已变化/);
  assert.equal(r.check(next.bindingId).binding.taskId,'s');
  r.release('a',next.bindingId);
  assert.deepEqual(events,[['a'],['a'],['a']]);
});
