export const PREVIEW_TRAIN_KINDS=[
 {id:'metro-local',label:'지하철 완행',trackType:'전철',color:'#73d6a0'},
 {id:'metro-express',label:'지하철 급행',trackType:'전철',color:'#54d1e6'},
 {id:'local',label:'일반 완행',trackType:'일반열차',color:'#e8c16e'},
 {id:'express',label:'일반 급행',trackType:'일반열차',color:'#f29c57'},
 {id:'high-speed',label:'고속열차',trackType:'고속열차',color:'#7ea7ff'},
 {id:'super-high-speed',label:'초고속열차',trackType:'초고속열차',color:'#d6b2ff'},
 {id:'freight',label:'화물열차',trackType:'화물열차',color:'#d3a783'}
]
export const TRAIN_PLATFORM_LABELS={high:'고상홈',low:'저상홈',mixed:'고상·저상홈',none:'여객 승강장 없음',unspecified:'미설정'}
export const PREVIEW_DENSITY_LABELS={low:'적게',normal:'보통',high:'많이'}
export const DEFAULT_PREVIEW_SETTINGS={enabled:true,density:'normal'}
export function previewTrainKind(id){return PREVIEW_TRAIN_KINDS.find(t=>t.id===id)??PREVIEW_TRAIN_KINDS[0]}
const text=(v,max)=>typeof v==='string'&&v.trim()&&v.trim().length<=max&&!/[\x00-\x1f\x7f]/.test(v)?v.trim():null
const integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max
export function normalizeRailTrain(input){
 const id=text(input?.id,120),name=text(input?.name,100)
 const formation=input?.formation==='locomotive'?'locomotive':'fixed',locomotives=input?.locomotives,coaches=input?.coaches
 const hasLocomotiveCounts=locomotives!==undefined||coaches!==undefined
 if(formation==='locomotive'&&hasLocomotiveCounts&&(!integer(locomotives,1,8)||!integer(coaches,0,199)||locomotives+coaches>200))return null
 if(!id||!name||!PREVIEW_TRAIN_KINDS.some(k=>k.id===input.kind)||(input.cars!==undefined&&!integer(input.cars,1,200))||!integer(input.maxSpeed,10,600)||!Object.hasOwn(TRAIN_PLATFORM_LABELS,input.platform)||!integer(input.weight,1,5)||typeof input.enabled!=='boolean')return null
 return {id,name,kind:input.kind,...(formation==='locomotive'?(hasLocomotiveCounts?{formation,locomotives,coaches,cars:locomotives+coaches}:{formation}):{...(input.cars!==undefined?{cars:input.cars}:{}),...(input.formation==='fixed'?{formation:'fixed'}:{})}),maxSpeed:input.maxSpeed,platform:input.kind==='freight'?'none':input.platform,weight:input.weight,enabled:input.enabled}
}
export function normalizeRailTrainList(input=[]){
 if(!Array.isArray(input)||input.length>1000)return null
 const rows=[],ids=new Set(),names=new Set()
 for(const raw of input){const t=normalizeRailTrain(raw);if(!t||ids.has(t.id)||names.has(t.name.toLowerCase()))return null;ids.add(t.id);names.add(t.name.toLowerCase());rows.push(t)}
 return rows
}
export function normalizeRailPreviewSettings(input={}){
 if(input===null||typeof input!=='object'||Array.isArray(input))return null
 if(input.enabled!==undefined&&typeof input.enabled!=='boolean')return null
 if(input.density!==undefined&&!Object.hasOwn(PREVIEW_DENSITY_LABELS,input.density))return null
 return {enabled:input.enabled??true,density:input.density??'normal'}
}
export function readRailTrains(data){return normalizeRailTrainList(data?.railTrains)??[]}
export function readRailPreviewSettings(data){return normalizeRailPreviewSettings(data?.railPreviewSettings)??{...DEFAULT_PREVIEW_SETTINGS}}
export function upsertRailTrain(data,draft){
 const t=normalizeRailTrain(draft)
 if(!t)throw Error('열차명, 최고속도 및 종류를 확인해 주세요.')
 const rows=readRailTrains(data)
 if(rows.some(r=>r.id!==t.id&&r.name.toLowerCase()===t.name.toLowerCase()))throw Error('동일한 이름의 열차가 이미 있습니다.')
 const i=rows.findIndex(r=>r.id===t.id)
 if(i<0)rows.push(t);else rows[i]=t
 return {...data,railTrains:rows}
}
export function removeRailTrain(data,id){return {...data,railTrains:readRailTrains(data).filter(t=>t.id!==id)}}
export function updateRailPreviewSettings(data,settings){
 const safe=normalizeRailPreviewSettings(settings)
 if(!safe)throw Error('관람 설정을 확인해 주세요.')
 return {...data,railPreviewSettings:safe}
}
export function eligiblePreviewModels(trains){
 // With no registered models, retain all seven illustrative defaults.
 if(!trains.length)return PREVIEW_TRAIN_KINDS.map(k=>({...k,modelId:null,modelName:k.label,cars:null,maxSpeed:null,weight:1}))
 return trains.filter(t=>t.enabled).map(t=>({...previewTrainKind(t.kind),modelId:t.id,modelName:t.name,cars:t.cars,maxSpeed:t.maxSpeed,weight:t.weight,platform:t.platform}))
}

// Use the same enabled model list for the railway map legend and its preview.
export function railPreviewLegend(catalog=[],settings=DEFAULT_PREVIEW_SETTINGS){
 const config=normalizeRailPreviewSettings(settings)??DEFAULT_PREVIEW_SETTINGS
 return config.enabled?eligiblePreviewModels(normalizeRailTrainList(catalog)??[]):[]
}
