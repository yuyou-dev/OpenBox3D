import test from 'node:test'
import assert from 'node:assert/strict'
import {readdirSync,readFileSync} from 'node:fs'
import {dirname,resolve,relative,join} from 'node:path'
import {root,version} from '../server/config.mjs'

const read=path=>readFileSync(resolve(root,path),'utf8')
const files=path=>readdirSync(resolve(root,path),{withFileTypes:true}).flatMap(entry=>{
  const name=join(path,entry.name)
  return entry.isDirectory()?files(name):[name]
})

test('the two landing pages, agent guides and workbench offer the same installation',()=>{
  assert.equal(readdirSync(resolve(root,'.github')).some(s=>/^readme($|\.)/i.test(s)),false)
  const ui=read('app/src/ui/common.jsx')
  for(const [page,guide] of [['README.md','docs/agent/README.md'],['docs/zh-CN/README.md','docs/agent/zh-CN.md']]){
    const source=read(page)
    const prompt=source.match(/```text\s+([^`]+)```/)[1].trim().replace(/([，。])\n/g,'$1').replace(/\s+/g,' ')
    assert.ok(prompt.includes(version)&&prompt.includes(guide))
    assert.ok(ui.includes(prompt)&&read(guide).includes(prompt))
    assert.ok(source.includes('npm ci\nnpm run build\nnpm start'))
    for(const id of ['tea','mist','cocoa']){
      assert.ok(source.includes('?example='+id)&&source.includes('examples/'+id+'.boxproj'))
    }
  }
})

test('documentation paths resolve within the installed source with exact casing',()=>{
  for(const file of ['README.md',...files('docs'),...files('.github'),...files('plugins')]){
    if(!file.endsWith('.md'))continue
    for(const [,url] of read(file).matchAll(/\]\(([^)\s]+)\)/g)){
      if(/^(?:https?:|#)/.test(url))continue
      const path=decodeURIComponent(url.split(/[?#]/)[0])
      let folder=dirname(resolve(root,file))
      assert.ok(!relative(root,resolve(folder,path)).startsWith('..'),url)
      for(const seg of path.split('/')){
        if(seg&&seg!=='.'&&seg!=='..')assert.ok(readdirSync(folder).includes(seg),file+' → '+path)
        folder=resolve(folder,seg)
      }
    }
  }
})
