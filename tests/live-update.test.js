import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {versionEntry} from '../src/lib/version-assets.mjs'
test('entry and styles are same-origin, without treating modulepreloads as entry',()=>{
 const html='<link rel="modulepreload" href="/Playboard/assets/dep.js"><script type="module" src="/Playboard/assets/other.js"></script><link rel="stylesheet" href="/Playboard/assets/a.css"><link rel="stylesheet" href="https://outside.test/x.css">'
 assert.deepEqual(versionEntry(html,'https://evepoi.github.io/Playboard/'),{entry:'https://evepoi.github.io/Playboard/assets/other.js',styles:['https://evepoi.github.io/Playboard/assets/a.css']})
})
test('update applies new module without page navigation, preserves old view until ready',async()=>{
 const src=await readFile(new URL('../src/updates.js',import.meta.url),'utf8'),main=await readFile(new URL('../src/main.js',import.meta.url),'utf8')
 assert.doesNotMatch(src,/location\.(replace|reload|assign)\(/)
 assert.match(src,/await applyVersion\(/)
 assert.ok(main.indexOf('staged=factory(stagedRoot)')<main.indexOf('old.app.unmount()'))
 assert.match(main,/restore\(stagedRoot,view\)/)
})
