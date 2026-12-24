import test from 'node:test';
import assert from 'node:assert/strict';
import {BOX_CATALOG} from '../src/catalog/boxCatalog.js';
import {filterBoxCatalog} from '../src/catalog/filter.js';
test('搜索、制造体系、家族和状态联合筛选',()=>{
 const result=filterBoxCatalog(BOX_CATALOG,{category:'folding-carton',family:'tube',availability:'available',query:'插'});
 assert.ok(result.length);assert.ok(result.every(e=>e.productClass==='folding-carton'&&e.familyId==='tube'&&e.availability==='available'));
 assert.equal(filterBoxCatalog(BOX_CATALOG,{query:'不存在的盒型'}).length,0);
 assert.ok(filterBoxCatalog(BOX_CATALOG,{availability:'planned'}).every(e=>!e.tplId));
});
test('精装入口列出全部灰板盒型，从任何入口都能按常用叫法搜到',()=>{
 const rigid=BOX_CATALOG.filter(e=>e.productClass==='rigid-set-up-box').map(e=>e.tplId);
 const ids=options=>filterBoxCatalog(BOX_CATALOG,options).map(e=>e.tplId);
 assert.ok(rigid.length);assert.deepEqual(ids({tab:'rigid'}),rigid);
 for(const tab of ['simple','rigid','all','custom']) {
  for(const query of ['精装','精装盒','硬盒','礼盒']) assert.ok(rigid.every(id=>ids({tab,query}).includes(id)),`${tab} · ${query}`);
  for(const query of ['磁吸','书型盒','翻盖盒']) assert.ok(ids({tab,query}).includes('rigid-book-magnetic'),`${tab} · ${query}`);
  assert.deepEqual(ids({tab,query:'rigid-drawer'}),['rigid-drawer']);
 }
});
test('搜索时当前入口的结果在前，同一盒型不重复',()=>{
 const results=filterBoxCatalog(BOX_CATALOG,{tab:'simple',query:'天地盖'});
 assert.equal(results[0].group.id,'cover');assert.ok(results.slice(1).every(e=>!e.group));
 assert.equal(new Set(results.map(e=>e.tplId)).size,results.length);
 assert.equal(filterBoxCatalog(BOX_CATALOG,{tab:'rigid',query:'天地盖'})[0].productClass,'rigid-set-up-box');
 assert.ok(filterBoxCatalog(BOX_CATALOG,{tab:'simple'}).every(e=>e.group));
});
