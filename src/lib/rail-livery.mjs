import {normalizeColorRules} from './dts-color-palette.mjs'
export const liveryKey=livery=>['custom','manual'].includes(livery.kind)?livery.id:livery.sourcePath
export const TRAIN_TYPES=[{id:'ultra',label:'초고속열차'},{id:'highspeed',label:'고속열차'},{id:'conventional',label:'일반열차'},{id:'metro',label:'지하철'},{id:'freight',label:'화물열차'}]
export const STOCK_TYPES=[{id:'locomotive',label:'기관차'},{id:'coach',label:'객차'},{id:'wagon',label:'화차'}]
export const isRollingStockType=value=>STOCK_TYPES.some(t=>t.id===value)
export const trainTypeLabel=value=>[...TRAIN_TYPES,...STOCK_TYPES].find(t=>t.id===value)?.label??''
const norm=value=>String(value??'').toLowerCase().replace(/[^a-z0-9]/g,'')
const stem=path=>norm(path.split('/').at(-1).replace(/\.png$/i,''))
export function sameLiveryFolder(base,target){return !!base&&!!target&&base!==target&&base.slice(0,base.lastIndexOf('/'))===target.slice(0,target.lastIndexOf('/'))}
function spriteKey(path,id){
 const sprite=norm(id).replace(/^set/,''),prefix=stem(path)
 return sprite.startsWith(prefix)&&sprite.length>prefix.length?sprite.slice(prefix.length):null
}
// Match actual authored direction-seven definitions by exact vehicle suffix,
// including Rev and pantograph variants. Do not infer from a filename alone.
export function matchLiveryFrames(basePath,rows,targetPath,sets){
 if(!sameLiveryFolder(basePath,targetPath)||!rows.length)return null
 const frames=new Map()
 for(const row of rows){
  if(row.sourcePath!==basePath)return null
  const key=spriteKey(basePath,row.spriteSet)
  if(!key)return null
  const matches=sets.filter(s=>spriteKey(targetPath,s.id)===key&&s.directions?.[7]?.w===row.crop.w&&s.directions?.[7]?.h===row.crop.h)
  if(matches.length!==1)return null
  frames.set(row.spriteSet,{spriteSet:matches[0].id,crop:{...matches[0].directions[7]}})
 }
 return Object.fromEntries(frames)
}
const amount=rows=>(rows??[]).reduce((n,row)=>n+row.count,0)
export function liveryFitsSides(forward,reverse,livery){
 if(livery.kind==='manual'){
  const a=livery.formations?.forward?.vehicles,b=livery.formations?.reverse?.vehicles
  return !!a?.length&&!!b?.length&&(livery.variantType==='refit'||amount(a)===amount(forward)&&amount(b)===amount(reverse))
 }
 return liveryFits([...forward,...reverse],livery)
}
export function liveryFits(rows,livery){
 if(livery.kind==='manual')return !!livery.formations?.forward?.vehicles?.length&&!!livery.formations?.reverse?.vehicles?.length
 if(livery.kind==='custom')return rows.length>0&&!!normalizeColorRules(livery.colors)
 return rows.length>0&&rows.every(row=>sameLiveryFolder(row.sourcePath,livery.sourcePath)&&Object.hasOwn(livery.frames??{},row.spriteSet)&&livery.frames[row.spriteSet].crop.w===row.crop.w&&livery.frames[row.spriteSet].crop.h===row.crop.h)
}
export function liveryRows(rows,livery){
 if(!liveryFits(rows,livery))throw Error('이 도색은 현재 편성 차량과 일치하지 않습니다.')
 if(livery.kind==='custom')return rows.map(row=>({...row,liveryColors:livery.colors.map(rule=>({...rule}))}))
 return rows.map(row=>{const frame=livery.frames[row.spriteSet];return {...row,name:frame.spriteSet,sourcePath:livery.sourcePath,spriteSet:frame.spriteSet,crop:{...frame.crop},directions:{7:{...frame.crop}},lampReferenceCrop:null}})
}
export async function resolveLiverySides(forward,reverse,livery,resolve){
 if(livery.kind==='manual'){
  if(!liveryFitsSides(forward,reverse,livery))throw Error('도색 또는 개조 편성 구성이 올바르지 않습니다.')
  const read=side=>Promise.all(livery.formations[side].vehicles.map(row=>resolve(row,livery.revision)))
  return {name:livery.name,variantType:livery.variantType,speedKmh:livery.speedKmh,forward:await read('forward'),reverse:await read('reverse')}
 }
 const read=rows=>Promise.all(liveryRows(rows,livery).map(row=>resolve(row,livery.revision)))
 return {name:livery.name,forward:await read(forward),reverse:await read(reverse)}
}
export function chooseTrainLivery(formation,side,random=Math.random){
 const variants=(formation.liveries??[]).filter(l=>l[side]?.length)
 if(!variants.length)return {name:formation.baseLiveryName||'',vehicles:formation[side]}
 const choices=[{name:formation.baseLiveryName||'',vehicles:formation[side]},...variants.map(v=>({name:v.name,speedKmh:v.speedKmh,vehicles:v[side]}))]
 return choices[Math.min(choices.length-1,Math.floor(random()*choices.length))]
}
