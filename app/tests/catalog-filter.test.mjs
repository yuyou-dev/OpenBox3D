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

test('仅 RLB、RDR、RBM 开放设计审稿，其他精装盒不在入口、精确 ID、别名和客户定制搜索中出现',()=>{
 const allowed=['rigid-lid-base','rigid-drawer','rigid-book-magnetic'];
 const held=BOX_CATALOG.filter(e=>e.productClass==='rigid-set-up-box'&&!allowed.includes(e.tplId));
 assert.equal(held.length,14);
 assert.deepEqual(filterBoxCatalog(BOX_CATALOG,{tab:'rigid'}).map(e=>e.tplId),allowed);
 for (const tab of ['simple','rigid','all','custom']) {
   for (const query of ['精装','精装盒','硬盒','礼盒','磁吸','书型盒','翻盖盒',...held.flatMap(e=>[e.tplId,e.name])]) {
     assert.ok(filterBoxCatalog(BOX_CATALOG,{tab,query}).every(e=>e.productClass!=='rigid-set-up-box'||allowed.includes(e.tplId)),query);
   }
 }
});
test('搜索时当前入口的结果在前，同一盒型不重复',()=>{
 const results=filterBoxCatalog(BOX_CATALOG,{tab:'simple',query:'天地盖'});
 assert.equal(results[0].group.id,'cover');assert.ok(results.slice(1).every(e=>!e.group));
 assert.equal(new Set(results.map(e=>e.tplId)).size,results.length);
 assert.ok(results.every(e=>e.productClass!=='rigid-set-up-box'||e.tplId==='rigid-lid-base'));
 assert.ok(filterBoxCatalog(BOX_CATALOG,{tab:'simple'}).every(e=>e.group));
});
