import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {readBoardSave,exportBoardSave,writeBoardSave,isPristineBoardSave,BOARD_SAVE_KEY} from '../src/lib/board-save.mjs'
const storage=entries=>{const map=new Map(entries);let writes=0;return {map,get writes(){return writes},getItem:k=>map.get(k),setItem:(k,v)=>{writes++;map.set(k,v)}}}
test('the new project board does not advance, reset, or show old property gameplay',async()=>{
 const app=await readFile(new URL('../src/App.vue',import.meta.url),'utf8')
 const world=await readFile(new URL('../src/components/WorldPreview.vue',import.meta.url),'utf8')
 assert.match(app,/standardClock=\(\)=>\{if\(clock.hasDrift\(\)\)recoverClock\(\);return clock.now\(\)\}/)
 assert.match(app,/clock.resume\(\).then\(updateClockMode\)/)
 assert.match(app,/window.addEventListener\('pageshow',recoverClock\)/)
 assert.match(app,/API\+'\/api\/time'/)
 assert.match(world,/표준시간/)
 assert.match(app,/await synchronizeLogin\(\)/)
 assert.match(app,/\/api\/save/)
 assert.doesNotMatch(app,/setInterval|\/api\/property\/state/)
 assert.match(world,/aria-label="프로젝트 보드"/)
 assert.match(world,/aria-label="콘텐츠 메뉴"/)
 assert.match(world,/grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/)
 assert.match(world,/@media\(min-width:768px\) and \(hover:hover\) and \(pointer:fine\)/)
 assert.match(world,/grid-template-columns:230px minmax\(0,1fr\)/)
 assert.match(world,/grid-template-areas:'view' 'menu'/)
 assert.match(world,/grid-template-areas:'menu view'/)
 assert.match(world,/env\(safe-area-inset-bottom\)/)
 assert.match(world,/max-width:none!important/)
 for(const label of ['철도','항공','선박','루나 프로젝트'])assert.ok(world.includes(label))
 assert.match(world,/sessionStorage.setItem\(MENU_KEY,id\)/)
 assert.match(world,/id:'rail-editor'.*desktopOnly:true/)
 assert.match(world,/!menu.desktopOnly\|\|desktopMode.value/)
 assert.match(world,/label:'노선 에디터'/)
 assert.doesNotMatch(world,/<DtsGraphicsEditor|<RailFormationBoard/)
 assert.doesNotMatch(app,/\/api\/rail\/formations/)
 assert.doesNotMatch(world,/PropertyBoard|settleEstate|propertyAction|부동산 초기화/)
})
test('legacy user save is read without modifying storage or automatic progression',()=>{
 const raw={timeModel:'server-standard-v1',propertyGame:{cash:12345,owned:[{id:'abc'}]},custom:{note:'keep'}}
 const s=storage([[BOARD_SAVE_KEY,JSON.stringify(raw)]])
 const loaded=readBoardSave(s)
 assert.deepEqual(loaded,raw);assert.equal(s.writes,0)
 assert.deepEqual(exportBoardSave(loaded,100),raw)
 assert.equal(isPristineBoardSave(loaded),false)
 writeBoardSave(s,loaded);assert.equal(s.writes,1)
})
test('new empty board is pristine without creating a local or cloud record on entry',()=>{
 const s=storage([])
 assert.equal(isPristineBoardSave(readBoardSave(s)),true);assert.equal(s.writes,0)
})
