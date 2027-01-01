import {parseSideSpriteSets,relatedGraphicScripts} from './dts-side-sprites.mjs'
import {lampReferenceFrame} from './rail-coupling.mjs'
import {validSpriteCrop} from './dts-formation.mjs'

export function dtsRawUrl(repository,revision,path){return 'https://raw.githubusercontent.com/'+repository+'/'+revision+'/'+path.split('/').map(encodeURIComponent).join('/')}
export async function resolveCurrentFrame(catalog,row,readScript){
 if(!catalog.entries.some(e=>e.path===row.sourcePath))throw Error('DTS에서 원본 파일을 찾지 못했습니다: '+row.sourcePath)
 for(const path of relatedGraphicScripts(row.sourcePath,catalog.graphicScripts)){
  const source=await readScript(path)
  const frame=parseSideSpriteSets(source,row.sourcePath,catalog.templateSource).find(s=>s.id===row.spriteSet)?.directions[7]
  if(frame)return frame
 }
 throw Error('DTS에서 기존 스프라이트 ID를 찾지 못했습니다: '+row.spriteSet)
}
const readText=async url=>{const r=await fetch(url);if(!r.ok)throw Error('DTS 원본 정의를 불러오지 못했습니다.');return r.text()}
const readImage=url=>new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve({url,width:image.naturalWidth,height:image.naturalHeight});image.onerror=()=>reject(Error('DTS 원본 이미지를 불러오지 못했습니다.'));image.src=url})
export function createDtsResolver(catalog,{fetchText=readText,fetchImage=readImage}={}){
 const scripts=new Map(),images=new Map(),frames=new Map(),lampFrames=new Map()
 const cached=(map,key,read)=>{if(!map.has(key))map.set(key,Promise.resolve().then(()=>read(key)));return map.get(key)}
 async function resolve(row,storedRevision,{latest=true}={}){
  const revision=latest?catalog.revision:storedRevision
  let crop=row.crop
  if(revision!==storedRevision){
   const key=row.sourcePath+'\n'+row.spriteSet
   crop=await cached(frames,key,()=>resolveCurrentFrame(catalog,row,path=>cached(scripts,dtsRawUrl(catalog.repository,revision,path),fetchText)))
  }
  const url=dtsRawUrl(catalog.repository,revision,row.sourcePath),image=await cached(images,url,fetchImage)
  if(!validSpriteCrop(crop,image.width,image.height))throw Error('DTS 스프라이트 좌표가 원본 이미지 범위를 벗어났습니다.')
  let lampReferenceCrop=null
  if(/(?:engine|head|front|tail|back|cab)/i.test(row.spriteSet||'')){
   try{lampReferenceCrop=await cached(lampFrames,revision+'\n'+row.sourcePath+'\n'+row.spriteSet,async()=>{
    for(const path of relatedGraphicScripts(row.sourcePath,catalog.graphicScripts)){
     try{const source=await cached(scripts,dtsRawUrl(catalog.repository,revision,path),fetchText),sets=parseSideSpriteSets(source,row.sourcePath,catalog.templateSource)
      const frame=lampReferenceFrame(sets,row.spriteSet)
      if(frame&&frame.w===crop.w&&frame.h===crop.h&&validSpriteCrop(frame,image.width,image.height))return frame
     }catch{}
    }
    return null
   })}catch{}
  }
  return {...row,lampReferenceCrop,crop:{...crop},directions:{7:{...crop}},sourceUrl:url,sourceWidth:image.width,sourceHeight:image.height,resolvedRevision:revision}
 }
 return {resolve}
}
