export const TRAIN_TYPES=['전철','일반열차','고속열차','초고속열차','화물열차']
export const TRACK_LABELS={1:'단선',2:'복선',4:'복복선'}
export function sectionKey(a,b){return JSON.stringify([a,b].sort())}
export function defaultTrackConfig(count=2){
 const trackCount=[1,2,4].includes(Number(count))?Number(count):2
 return {trackCount,groups:trackCount===4?[{id:'outer',types:['전철']},{id:'inner',types:TRAIN_TYPES.filter(t=>t!=='전철')}]:[{id:'main',types:[...TRAIN_TYPES]}]}
}
export function normalizeTrackConfig(input){
 const base=defaultTrackConfig(input?.trackCount)
 return {...base,groups:base.groups.map(g=>{
  const found=input?.groups?.find?.(x=>x?.id===g.id)
  return {id:g.id,types:Array.isArray(found?.types)?TRAIN_TYPES.filter(t=>found.types.includes(t)):g.types}
 })}
}
export function buildRailNetwork(routes,settings={}){
 const stations=new Map(),sections=new Map()
 for(const route of routes){
  for(const name of route.stations){
   if(!stations.has(name))stations.set(name,{name,routes:[]})
   const node=stations.get(name)
   if(!node.routes.includes(route.name))node.routes.push(route.name)
  }
  for(let i=1;i<route.stations.length;i++){
   const a=route.stations[i-1],b=route.stations[i]
   if(a===b)continue
   const id=sectionKey(a,b)
   if(!sections.has(id))sections.set(id,{id,a,b,routes:[],...normalizeTrackConfig(settings?.[id])})
   const edge=sections.get(id)
   if(!edge.routes.includes(route.name))edge.routes.push(route.name)
  }
 }
 return {stations:[...stations.values()],sections:[...sections.values()]}
}
export function updateTrackConfig(save,id,config){
 if(!id)throw Error('구간을 선택해 주세요.')
 const existing=save?.railSegmentSettings
 return {...save,railSegmentSettings:{...(existing&&typeof existing==='object'&&!Array.isArray(existing)?existing:{}),[id]:normalizeTrackConfig(config)}}
}
// First registered route is the horizontal trunk. Each remaining connected branch
// claims unused cells, while a station and an undirected section are drawn only once.
export function layoutRailNetwork(routes,network){
 const adjacency=new Map(network.stations.map(s=>[s.name,[]]))
 for(const s of network.sections){
  adjacency.get(s.a).push({name:s.b,dx:1});adjacency.get(s.b).push({name:s.a,dx:-1})
 }
 const positions=new Map(),visited=new Set()
 let rowOffset=0,maxCol=0
 for(const start of network.stations){
  if(visited.has(start.name))continue
  const component=new Set([start.name]),todo=[start.name]
  for(let i=0;i<todo.length;i++)for(const n of adjacency.get(todo[i])??[])if(!component.has(n.name)){component.add(n.name);todo.push(n.name)}
  for(const key of component)visited.add(key)
  const trunk=routes.find(r=>r.stations.some(n=>component.has(n)))?.stations??[start.name]
  const placed=new Map(),used=new Set(),queue=[]
  const place=(name,x,y)=>{placed.set(name,{x,y});used.add(x+','+y);queue.push(name)}
  for(const name of [...new Set(trunk.filter(n=>component.has(n)))])place(name,placed.size,0)
  if(!placed.size)place(start.name,0,0)
  for(let i=0;i<queue.length;i++){
   const name=queue[i],at=placed.get(name)
   for(const n of adjacency.get(name)??[]){
    if(placed.has(n.name))continue
    const x=at.x+n.dx;let y=at.y
    while(used.has(x+','+y))y++
    place(n.name,x,y)
   }
  }
  const values=[...placed.values()],minX=Math.min(...values.map(n=>n.x)),maxX=Math.max(...values.map(n=>n.x)),maxY=Math.max(...values.map(n=>n.y))
  for(const [name,p] of placed)positions.set(name,{x:p.x-minX,y:p.y+rowOffset})
  maxCol=Math.max(maxCol,maxX-minX);rowOffset+=maxY+2
 }
 return {positions,width:maxCol+1,height:Math.max(1,rowOffset-1)}
}
