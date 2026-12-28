import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createAgentMcp,prepareInput} from '../server/agent-mcp.mjs';
import {createAgentClient} from '../server/agent-client.mjs';
import {buildDesign,createDesign,editDesign,geometryOf,templateInfo} from '../src/agent/design.js';
import {TPLS} from '../src/dieline/templates.js';
import {featureValuesOf} from '../src/dieline/featureParameters.js';

test('构建器对每个已实现盒型拒绝本次传入的未知特征参数', () => {
  for(const template of TPLS){
    assert.throws(()=>buildDesign({name:'契约回归',tpl:template.id,box:{parameterValues:{auditUnknownParameter:17}}}),
      /未声明特征参数 auditUnknownParameter/,template.id);
  }
});

test('构建器对每个已实现盒型接受现有默认特征键且保持刀线', () => {
  for(const template of TPLS){
    const original=buildDesign({name:'合法字段兼容',tpl:template.id});
    const parameterValues=structuredClone(original.box.parameterValues);
    const changed=editDesign(original,{box:{parameterValues}});
    assert.deepEqual(changed.box.parameterValues,parameterValues,template.id);
    assert.equal(geometryOf(changed).cutPath,geometryOf(original).cutPath,template.id);
    assert.deepEqual(buildDesign({name:'合法新建字段',tpl:template.id,box:{parameterValues}}).box.parameterValues,parameterValues,template.id);
  }
});

test('Agent 不把字符串、数组或 null 特征输入展开成可接受对象', () => {
  const original=createDesign({name:'输入类型回归',tpl:'rte'}),snapshot=structuredClone(original);
  for(const parameterValues of ['oops',[],[17],null,17]){
    assert.throws(()=>createDesign({name:'错误类型',tpl:'rte',box:{parameterValues}}),/parameterValues.*对象/);
    assert.throws(()=>editDesign(original,{box:{parameterValues}}),/parameterValues.*对象/);
  }
  assert.deepEqual(original,snapshot);
});

test('Agent 改稿拒绝未知/只读特征键并保留原工程', () => {
  const original=createDesign({name:'拒绝静默无效参数',tpl:'rte'}),snapshot=structuredClone(original);
  assert.throws(()=>editDesign(original,{box:{parameterValues:{tuckSideInste:9}}}),/未声明特征参数 tuckSideInste/);
  assert.throws(()=>editDesign(original,{box:{parameterValues:{L:100}}}),/未声明特征参数 L/);
  const pilot=createDesign({name:'只读派生值',tpl:'fitment-interlocking-lattice'});
  assert.throws(()=>editDesign(pilot,{box:{parameterValues:{halfHeight:40}}}),/未声明特征参数 halfHeight/);
  assert.deepEqual(original,snapshot);
});

test('读取旧工程保留未知扩展；新写入只校验本次 patch', () => {
  const original=createDesign({name:'旧工程兼容',tpl:'rte'});
  original.box.parameterValues.legacyExtension={owner:'older-version',value:4};
  const snapshot=structuredClone(original);
  assert.ok(geometryOf(original).panels.length);
  const changed=editDesign(original,{box:{H:160,parameterValues:{tuckSideInset:2}}});
  assert.deepEqual(changed.box.parameterValues.legacyExtension,original.box.parameterValues.legacyExtension);
  assert.equal(changed.box.H,160);
  assert.equal(changed.box.parameterValues.tuckSideInset,2);
  assert.throws(()=>editDesign(original,{box:{parameterValues:{legacyExtension:9}}}),/未声明特征参数 legacyExtension/);
  assert.deepEqual(original,snapshot);
});

for(const tpl of ['rte','ste','auto-bottom','lock-bottom']){
  test(`Agent ${tpl} 显式短切值进入手动模式并实际改变刀线`, () => {
    const original=createDesign({name:'短切回归',tpl}),baseline=geometryOf(original).cutPath;
    assert.equal(original.box.parameterValues.tuckRootCutMode,'auto');
    for(const requested of [0,8]){
      const changed=editDesign(original,{box:{parameterValues:{tuckRootCut:requested}}});
      assert.equal(changed.box.parameterValues.tuckRootCutMode,'manual');
      assert.equal(featureValuesOf(changed.box).tuckRootCut,requested);
      assert.notEqual(geometryOf(changed).cutPath,baseline);
      const created=createDesign({name:'新建短切回归',tpl,box:{parameterValues:{tuckRootCut:requested}}});
      assert.equal(created.box.parameterValues.tuckRootCutMode,'manual');
      assert.equal(featureValuesOf(created.box).tuckRootCut,requested);
    }
    assert.equal(original.box.parameterValues.tuckRootCutMode,'auto');
  });
}

test('Agent 尊重显式自动模式，非短切编辑保持原模式，catalog 声明模式及写入语义', () => {
  const original=createDesign({name:'自动模式回归',tpl:'rte'}),baseline=geometryOf(original).cutPath;
  const automatic=editDesign(original,{box:{parameterValues:{tuckRootCut:8,tuckRootCutMode:'auto'}}});
  assert.equal(automatic.box.parameterValues.tuckRootCutMode,'auto');
  assert.equal(featureValuesOf(automatic.box).tuckRootCut,3);
  assert.equal(geometryOf(automatic).cutPath,baseline);
  const resized=editDesign(original,{box:{L:100}});
  assert.equal(resized.box.parameterValues.tuckRootCutMode,'auto');
  assert.equal(featureValuesOf(resized.box).tuckRootCut,4);
  const mode=templateInfo('rte').features.find(p=>p.key==='tuckRootCutMode');
  assert.deepEqual(mode.values,['auto','manual']);
  assert.match(mode.meaning,/manual/);
  assert.throws(()=>editDesign(original,{box:{parameterValues:{tuckRootCutMode:'guess'}}}),/auto.*manual/);
  assert.throws(()=>createDesign({name:'不支持模式',tpl:'mailer',box:{parameterValues:{tuckRootCutMode:'auto'}}}),/未声明特征参数 tuckRootCutMode/);
});

test('Agent 自动模式也拒绝本次写入的非有限数值或越界短切值', () => {
  for(const tpl of ['rte','ste','auto-bottom','lock-bottom']){
    const original=createDesign({name:'自动模式原始值校验',tpl}),snapshot=structuredClone(original);
    for(const tuckRootCut of [null,{},[],false,'3',undefined,NaN,Infinity,-Infinity,-.01,8.01]){
      const box={parameterValues:{tuckRootCutMode:'auto',tuckRootCut}};
      assert.throws(()=>createDesign({name:'非法短切原始值',tpl,box}),/tuckRootCut.*0.*8/,tpl);
      assert.throws(()=>editDesign(original,{box}),/tuckRootCut.*0.*8/,tpl);
    }
    for(const tuckRootCut of [0,8]){
      const changed=editDesign(original,{box:{parameterValues:{tuckRootCutMode:'auto',tuckRootCut}}});
      assert.equal(changed.box.parameterValues.tuckRootCut,tuckRootCut);
      assert.equal(changed.box.parameterValues.tuckRootCutMode,'auto');
      assert.equal(featureValuesOf(changed.box).tuckRootCut,3);
    }
    assert.deepEqual(original,snapshot);
  }
});

test('Agent 仍可读取自动模式旧工程的被忽略原始值并修改其他参数', () => {
  const original=createDesign({name:'自动模式旧工程兼容',tpl:'rte'});
  original.box.parameterValues.tuckRootCut='legacy-ignored';
  const snapshot=structuredClone(original);
  assert.ok(geometryOf(original).panels.length);
  const changed=editDesign(original,{box:{H:160}});
  assert.equal(changed.box.H,160);
  assert.equal(changed.box.parameterValues.tuckRootCut,'legacy-ignored');
  assert.equal(featureValuesOf(changed.box).tuckRootCut,3);
  assert.deepEqual(original,snapshot);
});

test('MCP tools/call 经正式 Agent 预检拒绝无效写入且有效短切进入不可变计划', async t => {
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'box3d-parameter-mcp-'));
  const agent=createAgentClient({directory,origin:'http://127.0.0.1:0',request:()=>{throw Error('新建预检不应访问工程存储');}});
  const server=createAgentMcp(async()=>agent),client=new Client({name:'parameter-contract-regression',version:'1'});
  const [clientTransport,serverTransport]=InMemoryTransport.createLinkedPair();
  t.after(async()=>{await client.close();await server.close();await fs.rm(directory,{recursive:true,force:true});});
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  const call=(name,args)=>client.callTool({name,arguments:args});
  for(const parameterValues of [{tuckSideInste:9},'oops',{tuckRootCutMode:'auto',tuckRootCut:null},{tuckRootCutMode:'auto',tuckRootCut:9}]){
    const failed=await call('box3d_prepare',{action:'create',tpl:'rte',name:'不可接受的参数',box:{parameterValues}});
    assert.equal(failed.isError,true);
    assert.match(failed.content[0].text,/未声明特征参数|parameterValues/);
  }
  assert.deepEqual(await fs.readdir(directory),[],'失败预检不得留下计划');
  const catalog=await call('box3d_catalog',{tpl:'rte'});
  assert.ok(catalog.structuredContent.features.some(p=>p.key==='tuckRootCutMode'));
  const prepared=await call('box3d_prepare',{action:'create',tpl:'rte',name:'短切关闭',box:{parameterValues:{tuckRootCut:0}}});
  assert.equal(prepared.isError,undefined);
  const result=prepared.structuredContent;
  assert.equal(result.applied,false);
  assert.equal(result.project.box.parameterValues.tuckRootCutMode,'manual');
  assert.equal(featureValuesOf(result.project.box).tuckRootCut,0);
  const persisted=JSON.parse(await fs.readFile(path.join(directory,'agent','plans',`${result.planId}.json`),'utf8'));
  assert.equal(persisted.digest,result.digest);
  assert.deepEqual(persisted.project.box,result.project.box);
  assert.ok(geometryOf(persisted.project).panels.length);
});

test('MCP 与命令行使用同一严格计划输入，整份移入回收站不能混用图层操作',async t=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'box3d-explicit-action-'));
  const project=createDesign({name:'明确操作',tpl:'ste',layers:[{kind:'text',content:'保留',x:42,y:40,size:8}]});
  const agent={directory,async run(name) {
    if(name==='check') return {ok:true};
    if(name==='get') return {revision:'r',project};
    throw Error('unexpected operation '+name);
  }};
  const server=createAgentMcp(async()=>agent),client=new Client({name:'action-boundary',version:'1'});
  const [outgoing,incoming]=InMemoryTransport.createLinkedPair();
  t.after(async()=>{await client.close();await server.close();await fs.rm(directory,{recursive:true,force:true});});
  await server.connect(incoming);
  await client.connect(outgoing);
  const prepare=args=>client.callTool({name:'box3d_prepare',arguments:args});
  const base={id:project.meta.id,revision:'r',bindingId:'page'};
  const del={action:'delete',...base};
  for(const args of [
    {...del,removeLayerIds:[1]}, {action:'edit',...base,overwrite:false,name:'另存'},
    {action:'edit',...base,preserves:{layerIds:[1]}}, {action:'create',tpl:'ste',layer:[{}]}
  ]){
    assert.equal(prepareInput.safeParse(args).success,false);
    const result=await prepare(args);
    assert.ok(result.isError);
    assert.match(result.content[0].text,/unrecognized|unrecognised|unexpected/i);
  }
  for(const patch of [{updates:[{id:1,patch:{content:'不应忽略'}}]},{unlinkFinishLayerIds:[1]},
    {remove:[1]},{preserve:{layerIds:[1]}}]){
    const result=await prepare({action:'create',tpl:'ste',name:'新建',...patch});
    assert.ok(result.isError);
    assert.match(result.content[0].text,/edit 或 copy/);
  }
  const {tools}=await client.listTools();
  for(const name of ['prepare','import_image','render_material','apply','delete_material']){
    const {annotations}=tools.find(tool=>tool.name==='box3d_'+name);
    assert.equal(annotations.readOnlyHint,false);
    assert.equal(annotations.destructiveHint,['apply','delete_material'].includes(name));
  }
  const cli=spawnSync(process.execPath,[fileURLToPath(new URL('../scripts/box3d-agent.mjs',import.meta.url)),'prepare','-'],{
    encoding:'utf8',input:JSON.stringify({...del,removeLayerIds:[1]}),
    env:{PATH:process.env.PATH,HOME:directory,TMPDIR:directory}
  });
  assert.equal(cli.status,1);
  assert.match(JSON.parse(cli.stdout).error,/removeLayerIds/);
  for(const patch of [{unlinkFinishLayerIds:[1]},{preserve:{layerIds:[1]}},{materials:[]},
    {remove:[1]},{updates:[]},{layers:[]},{box:{L:30}},{name:'标题'}]){
    const result=await prepare({...del,...patch});
    assert.ok(result.isError);
    assert.match(result.content[0].text,/edit\/remove/);
  }
  assert.deepEqual(await fs.readdir(directory),[]);
  const result=await prepare(del);
  assert.equal(result.structuredContent?.summary.mode,'delete-to-trash',result.content[0].text);
  assert.equal(result.structuredContent.applied,false);
});
