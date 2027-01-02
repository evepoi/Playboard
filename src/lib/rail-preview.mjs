// Illustrative traffic until the actual fleet and timetable exist.
// Each configured inter-location track is a preview block, not real signalling.
const key=(a,b)=>JSON.stringify([a,b].sort())
const blockKey=leg=>JSON.stringify([leg.sectionId,leg.trackId])
const regularNode=node=>node&&['station','closed','junction'].includes(node.type)
const passingNode=node=>node?.type==='station'&&node.stationLayout?.tracks?.some(t=>t.role==='loop')
function candidates(edge,from){
 const direction=edge.a===from?'forward':'reverse'
 return edge.tracks.filter(t=>(t.direction==='both'||t.direction===direction)&&t.types.length)
}
function makeLeg(edge,track,from,to){
 return {sectionId:edge.id,trackId:track.id,trackCount:edge.trackCount,from,to,
  single:edge.trackCount===1||track.direction==='both',
  duration:Math.max(2.4,Math.min(8,4.6*120/(track.speed||120)))}
}
function makePlan(names,edges,nodes){
 const forward=[],reverse=[]
 let allForward=true,allReverse=true
 for(let i=1;i<names.length;i++){
  const from=names[i-1],to=names[i],edge=edges.get(key(from,to))
  if(!edge)return null
  const a=candidates(edge,from),b=candidates(edge,to)
  let x=a[0],y=b.find(t=>t.id!==x?.id)??b[0]
  if(x&&y&&x.id===y.id){const alternative=a.find(t=>t.id!==y.id);if(alternative)x=alternative}
  if(!x)allForward=false;else forward.push(makeLeg(edge,x,from,to))
  if(!y)allReverse=false;else reverse.unshift(makeLeg(edge,y,to,from))
 }
 if(!allForward&&!allReverse)return null
 const paths={forward:allForward?forward:[],reverse:allReverse?reverse:[]}
 const both=allForward&&allReverse
 const constrained=both&&forward.some((leg,i)=>leg.single||reverse[reverse.length-1-i].single)
 const midpoint=(names.length-1)/2
 const meeting=constrained?names.slice(1,-1).filter(n=>passingNode(nodes.get(n))).sort((a,b)=>Math.abs(names.indexOf(a)-midpoint)-Math.abs(names.indexOf(b)-midpoint))[0]??null:null
 return {paths,both,constrained,meeting}
}
export function createRailPreview(routes,network){
 const nodes=new Map(network.stations.map(n=>[n.name,n])),edges=new Map(network.sections.map(e=>[e.id,e]))
 const trains=[],blocks=new Map(),seen=new Set()
 function add(plan,route,index,direction,pairId){
  const legs=plan.paths[direction],id=String(route.id??route.name)+':'+index+':'+direction
  trains.push({id,route:route.name,direction,paths:plan.paths,index:0,station:legs[0].from,leg:null,lastLeg:null,lastDirection:null,progress:0,dwell:.4+(trains.length%5)*.4,wait:'출발 대기',meeting:pairId?plan.meeting:null,pairId,meetRound:0,held:[],heldThrough:-1})
 }
 for(const route of routes){
  const parts=[];let part=[]
  for(const n of route.stations){
   if(regularNode(nodes.get(n)))part.push(n)
   else{if(part.length>1)parts.push(part);part=[]}
  }
  if(part.length>1)parts.push(part)
  for(const [index,names] of parts.entries()){
   const routeKey=JSON.stringify([names, [...names].reverse()].sort()[0])
   if(seen.has(routeKey))continue
   seen.add(routeKey)
   const plan=makePlan(names,edges,nodes)
   if(!plan)continue
   const two=plan.both&&(!plan.constrained||plan.meeting)
   const pairId=two&&plan.meeting?String(route.id??route.name)+':'+index:null
   if(plan.paths.forward.length)add(plan,route,index,'forward',pairId)
   if(plan.paths.reverse.length&&(!plan.paths.forward.length||two))add(plan,route,index,'reverse',pairId)
  }
 }
 return {nodes,trains,blocks}
}
function release(preview,train){
 for(const id of train.held)if(preview.blocks.get(id)===train.id)preview.blocks.delete(id)
 train.held=[];train.heldThrough=-1
}
function startLeg(preview,train){
 const legs=train.paths[train.direction],leg=legs[train.index]
 if(!leg)return false
 if(!train.held.length){
  let end=train.index
  // Reserve the single-track stretch through to the next configured passing station.
  if(leg.single){
   while(end+1<legs.length&&legs[end+1].single&&!passingNode(preview.nodes.get(legs[end].to)))end++
  }
  const ids=[...new Set(legs.slice(train.index,end+1).map(blockKey))]
  if(ids.some(id=>preview.blocks.has(id)&&preview.blocks.get(id)!==train.id))return false
  for(const id of ids)preview.blocks.set(id,train.id)
  train.held=ids;train.heldThrough=end
 }
 train.leg=leg;train.progress=0;train.wait='';return true
}
export function advanceRailPreview(preview,seconds){
 const dt=Math.max(0,Math.min(.5,seconds))
 if(!dt)return preview
 for(const train of preview.trains){
  if(train.leg){
   train.progress=Math.min(1,train.progress+dt/train.leg.duration)
   if(train.progress<1)continue
   train.station=train.leg.to;train.lastLeg=train.leg;train.lastDirection=train.direction;train.leg=null;train.progress=0
   if(train.index>=train.heldThrough)release(preview,train)
   const reachedMeeting=train.meeting===train.station
   if(reachedMeeting)train.meetRound++
   const arrivalType=preview.nodes.get(train.station)?.type
   train.dwell=reachedMeeting?1.4:arrivalType==='station' ? .55 : 0
   train.wait=reachedMeeting?'대피선 교행 대기':arrivalType==='station'?'정차':'진행 대기'
   train.index++
   if(train.index>=train.paths[train.direction].length){
    const reverse=train.direction==='forward'?'reverse':'forward'
    if(train.paths[reverse].length)train.direction=reverse
    else train.wait='재출발 대기'
    train.index=0;train.dwell=1.8;if(train.wait!=='재출발 대기')train.wait='회차 대기'
   }
   continue
  }
  if(train.dwell>0){train.dwell=Math.max(0,train.dwell-dt);continue}
  if(train.meeting===train.station&&train.pairId){
   const other=preview.trains.find(t=>t.pairId===train.pairId&&t!==train)
   if(other&&other.meetRound<train.meetRound){train.wait='대피선 교행 대기';continue}
  }
  if(train.wait==='재출발 대기'){train.station=train.paths[train.direction][train.index].from;train.lastLeg=null;train.lastDirection=null}
  if(!startLeg(preview,train))train.wait='폐색 예약 대기'
 }
 return preview
}
export function railPreviewBlockKey(sectionId,trackId){return JSON.stringify([sectionId,trackId])}
