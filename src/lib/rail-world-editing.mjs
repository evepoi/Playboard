const same=(a,b)=>a?.x===b?.x&&a?.y===b?.y
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
export function orderedRailBends(edge){const bends=edge.worldBends??[];return ([edge.a,edge.b].sort()[0]===edge.a?bends:[...bends].reverse()).map(p=>({...p}))}
// An eraser click on a control point removes that bend, not the underlying
// railway segment. An eraser click on the line resets its entire drawn shape.
export function eraseRailBends(bends,point,{clearLine=false,radius=2}={}){
 if(!point)return clearLine?[]:[...bends]
 const nearest=bends.map((p,i)=>({i,d:distance(p,point)})).sort((a,b)=>a.d-b.d)[0]
 if(nearest&&nearest.d<=radius)return bends.filter((_,i)=>i!==nearest.i)
 return clearLine?[]:[...bends]
}
export function insertRailBend(start,end,bends,point){
 const points=[start,...bends,end];if(!point||points.some(p=>same(p,point)))return [...bends]
 const nearest=points.slice(0,-1).map((p,i)=>{const q=points[i+1],dx=q.x-p.x,dy=q.y-p.y,t=Math.max(0,Math.min(1,((point.x-p.x)*dx+(point.y-p.y)*dy)/(dx*dx+dy*dy||1)));return {i,d:distance(point,{x:p.x+dx*t,y:p.y+dy*t})}}).sort((a,b)=>a.d-b.d||a.i-b.i)[0]
 const result=[...bends];result.splice(nearest.i,0,point);return result
}
