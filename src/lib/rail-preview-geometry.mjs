// One geometry source for the rendered tracks, moving markers and stationary markers.
export const LOOP_HALF_WIDTH=40,LOOP_STRAIGHT_HALF=30,LOOP_OFFSET=-13
export function railTrackPoints(edge,offset,point){
 const a=point(edge.a),b=point(edge.b),mid=(a.x+b.x)/2+offset
 return [{x:a.x,y:a.y+offset},{x:mid,y:a.y+offset},{x:mid,y:b.y+offset},{x:b.x,y:b.y+offset}]
}
export function railLoopPoints(p){
 return [{x:p.x-LOOP_HALF_WIDTH,y:p.y},{x:p.x-LOOP_STRAIGHT_HALF,y:p.y+LOOP_OFFSET},{x:p.x+LOOP_STRAIGHT_HALF,y:p.y+LOOP_OFFSET},{x:p.x+LOOP_HALF_WIDTH,y:p.y}]
}
export function railPointsPath(points){
 return points.map((p,i)=>(i?'L ':'M ')+p.x+' '+p.y).join(' ')
}
// A horizontal single-track through station can use the displayed passing loop.
export function trainLoopStation(train,direction,point){
 if(direction!=='forward'||!train.meeting)return null
 const name=train.meeting,legs=train.paths.forward,p=point(name)
 const before=legs.find(l=>l.to===name),after=legs.find(l=>l.from===name)
 if(before?.trackCount!==1||after?.trackCount!==1)return null
 const x1=point(before.from).x-p.x,x2=point(after.to).x-p.x
 return Math.abs(x1)>=2*LOOP_HALF_WIDTH&&Math.abs(x2)>=2*LOOP_HALF_WIDTH&&x1*x2<0?name:null
}
function loopEntry(p,neighbor){
 const side=Math.sign(neighbor.x-p.x)
 return [{x:p.x,y:p.y+LOOP_OFFSET},{x:p.x+side*LOOP_STRAIGHT_HALF,y:p.y+LOOP_OFFSET},{x:p.x+side*LOOP_HALF_WIDTH,y:p.y}]
}
export function railLegPoints(edge,leg,point,loopStation=null){
 const offset=(leg.trackId-1-(edge.trackCount-1)/2)*4
 let points=railTrackPoints(edge,offset,point)
 if(loopStation===edge.a&&edge.trackCount===1)points=[...loopEntry(point(edge.a),point(edge.b)),...points.slice(1)]
 if(loopStation===edge.b&&edge.trackCount===1)points=[...points.slice(0,-1),...loopEntry(point(edge.b),point(edge.a)).reverse()]
 if(leg.from!==edge.a)points.reverse()
 return points
}
export function railPointOnPath(points,progress){
 if(!points.length)return null
 const lengths=points.slice(1).map((p,j)=>Math.hypot(p.x-points[j].x,p.y-points[j].y))
 let remaining=lengths.reduce((sum,n)=>sum+n,0)*Math.max(0,Math.min(1,progress))
 let lastAngle=0
 for(let j=0;j<lengths.length;j++){
  const length=lengths[j];if(!length)continue
  const from=points[j],to=points[j+1]
  lastAngle=Math.atan2(to.y-from.y,to.x-from.x)*180/Math.PI
  if(remaining<=length){const q=Math.min(1,remaining/length);return {x:from.x+(to.x-from.x)*q,y:from.y+(to.y-from.y)*q,angle:lastAngle}}
  remaining-=length
 }
 return {...points.at(-1),angle:lastAngle}
}
export function railPreviewPosition(train,edges,point){
 const leg=train.leg??train.lastLeg??train.paths[train.direction]?.[train.index]
 if(!leg)return null
 const edge=edges.get(leg.sectionId)
 if(!edge)return null
 const direction=train.leg?train.direction:train.lastLeg?train.lastDirection:train.direction
 const progress=train.leg?train.progress:train.lastLeg?1:0
 return railPointOnPath(railLegPoints(edge,leg,point,trainLoopStation(train,direction,point)),progress)
}

// The topology is arranged in a logical left-to-right plane. Transpose the
// same geometry for the vertical board, including every marker's heading.
export function verticalRailPoint(point){return {x:point.y,y:point.x}}
export function verticalRailMarker(marker){return {...verticalRailPoint(marker),angle:90-marker.angle}}
