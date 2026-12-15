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
