// 锁门禁自身也要验证负例；在内存篡改候选，不覆盖真实锁。
import assert from 'node:assert/strict';
import { createRuntimeLock, staticModuleSources, verifyRuntimeLock } from './check-parametric-lock.mjs';
const current=await createRuntimeLock();
verifyRuntimeLock(structuredClone(current),current);
assert.deepEqual(staticModuleSources('// import "fake";\nimport {\n a\n} from "./a.js"; export { b } from "./b.js";','fixture.js'),['./a.js','./b.js']);
assert.throws(()=>staticModuleSources('import("./a.js")','fixture.js'),/动态导入/);
assert.throws(()=>staticModuleSources('require("./a.js")','fixture.js'),/require/);
for(const change of [
 lock=>lock.templates.push(lock.templates[0]),
 lock=>lock.templates[0].templateId='unknown-template',
 lock=>lock.templates[0].contract.digest='sha256:'+'0'.repeat(64),
 lock=>lock.templates[0].generator.files.push('../outside.js'),
 lock=>lock.files[0].digest='sha256:'+'0'.repeat(64),
 lock=>lock.externalDependencies.three='0.0.0'
]){const modified=structuredClone(current);change(modified);assert.throws(()=>verifyRuntimeLock(modified,current));}
console.log('参数运行锁自检通过：合法闭包、语法识别、动态执行/未知/重复/越界/内容/依赖漂移拒绝；未改写锁。');
