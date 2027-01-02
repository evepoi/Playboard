import { createApp } from 'vue'
import App from './App.vue'
import './style.css'
import './phone.css'
import {watchUpdates} from './updates.js'
import {canApplyUpdate} from './lib/update-safety.mjs'
import {pendingWrites} from './data-engine.js'

const revision=__PB_BUILD_REVISION__
const key='__playboardLiveRuntime'
const runtime=window[key]??={candidates:new Map(),active:null,styles:[],pending:null}
window[key]=runtime
function capture(root){
 window.dispatchEvent(new Event('playboard:before-update'))
 const seen=new Set(),view=[]
 for(const selector of ['.estate-panel','.board main','.content-view','.network-scroll','[data-pb-scroll]']){
  for(const [index,el] of [...root.querySelectorAll(selector)].entries()){
   if(seen.has(el))continue
   seen.add(el);view.push({selector,index,top:el.scrollTop||0,left:el.scrollLeft||0})
  }
 }
 return view
}
function restore(root,view){
 requestAnimationFrame(()=>{for(const item of view||[]){const el=root.querySelectorAll(item.selector)[item.index??0];if(el){el.scrollTop=item.top;el.scrollLeft=item.left}}})
}
function mountVersion(root){
 const app=createApp(App)
 try{app.mount(root)}catch(error){try{app.unmount()}catch{};throw error}
 root.addEventListener('gesturestart',event=>{if(event.cancelable)event.preventDefault()},{passive:false})
 return {root,app,revision,stop:null,activate(){
  const watcher=watchUpdates({
   current:revision,
   onStatus:({status})=>{
    const notice=document.getElementById('pb-update-notice')
    if(notice){notice.hidden=!status.startsWith('새 버전')&&!status.startsWith('업데이트 대기')&&status!=='업데이트 적용 중';notice.textContent=status==='업데이트 적용 중'?'업데이트 적용 중':status.startsWith('업데이트 대기')?'업데이트 대기':status}
   },
   canReload:()=>canApplyUpdate()&&pendingWrites===0&&!document.querySelector('#app > .pb-loading, input:focus, textarea:focus, select:focus'),
   applyVersion:payload=>applyVersion(payload)
  })
  this.stop=()=>watcher.stop()
 }}
}
function stylesheet(href){
 const link=document.createElement('link');link.rel='stylesheet';link.href=href
 const ready=new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('css timeout')),10000)
  link.onload=()=>{clearTimeout(timer);resolve()};link.onerror=()=>{clearTimeout(timer);reject(Error('css load'))}
 })
 document.head.append(link);return {link,ready}
}
async function applyVersion({revision:next,entry,styles}){
 const old=runtime.active
 if(!old||runtime.pending)return false
 runtime.pending=next
 let staged=null,stagedRoot=null
 const added=[]
 try{
  if(!runtime.candidates.has(next))await import(/* @vite-ignore */ entry)
  const factory=runtime.candidates.get(next)
  if(!factory)throw Error('incompatible update module')
  // Keep the old view mounted while the new stylesheet and application prepare.
  for(const href of styles){if(!runtime.styles.some(link=>link.href===href)){const asset=stylesheet(href);added.push(asset)}}
  await Promise.all(added.map(asset=>asset.ready))
  if(document.hidden||!canApplyUpdate()||pendingWrites!==0||document.querySelector('input:focus, textarea:focus, select:focus'))return false
  const view=capture(old.root)
  stagedRoot=document.createElement('main');stagedRoot.style.visibility='hidden';stagedRoot.style.pointerEvents='none';stagedRoot.setAttribute('aria-hidden','true');document.body.append(stagedRoot)
  staged=factory(stagedRoot)
  if(!stagedRoot.childElementCount)throw Error('empty staged view')
  old.stop?.();old.app.unmount()
  old.root.replaceWith(stagedRoot);stagedRoot.id='app';stagedRoot.style.removeProperty('visibility');stagedRoot.style.removeProperty('pointer-events');stagedRoot.removeAttribute('aria-hidden')
  const keep=runtime.styles.filter(link=>styles.includes(link.href))
  for(const link of runtime.styles)if(!keep.includes(link))link.remove()
  runtime.styles=[...keep,...added.map(asset=>asset.link)]
  runtime.active=staged
  document.querySelector('meta[name="playboard-revision"]')?.setAttribute('content',next)
  restore(stagedRoot,view)
  staged.activate()
  return true
 }finally{
  if(runtime.active!==staged){try{staged?.app.unmount()}catch{};stagedRoot?.remove();for(const asset of added)asset.link.remove()}
  runtime.pending=null
 }
}
runtime.candidates.set(revision,mountVersion)
if(!runtime.active&&!runtime.pending){
 runtime.styles=[...document.querySelectorAll('link[rel="stylesheet"]')].filter(link=>new URL(link.href).origin===location.origin)
 const root=document.getElementById('app')
 runtime.active=mountVersion(root);runtime.active.activate()
}
