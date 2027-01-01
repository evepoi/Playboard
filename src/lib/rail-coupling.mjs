// Saved fixed consists remain immutable. Join original spatial orders and
// suppress only the two facing cabs. Default partner is the same consist.
export function canCouple(rows){
 return Array.isArray(rows)&&rows.length>0&&rows.reduce((n,r)=>n+r.count,0)>=2
}
export function coupledVehicles(rows,partner=rows){
 if(!canCouple(rows)||!canCouple(partner))return rows
 const a=rows.map(r=>({...r})),b=partner.map(r=>({...r}))
 const last=a.pop(),first=b.shift()
 if(last.count>1)a.push({...last,count:last.count-1})
 a.push({...last,count:1,lampOffEnd:'right'})
 b.unshift({...first,count:1,lampOffEnd:'left'},...(first.count>1?[{...first,count:first.count-1}]:[]))
 return [...a,...b]
}
const lampLike=(r,g,b)=> (r>=208&&g>=208&&b>=150&&Math.max(r,g,b)-Math.min(r,g,b)<=70)||(r>=180&&g<=65&&b<=65)
// Same-facing original DTS Rev counterpart differs at the lamps, not the body.
// Match the cab silhouette first; never recolor the rest of the train.
export function extinguishCabLights(data,width,height,end,reference){
 if(end!=='left'&&end!=='right')return 0
 const nose=Math.max(1,Math.ceil(width/3)),candidates=[],steadyLamps=[]
 let stable=0,compared=0
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=(y*width+x)*4
  if(data[i+3]!==255||(data[i]===0&&data[i+1]===0&&data[i+2]===255))continue
  const same=reference&&reference[i+3]===255&&data[i]===reference[i]&&data[i+1]===reference[i+1]&&data[i+2]===reference[i+2]
  if(reference){compared++;if(same)stable++}
  if(end==='left'?x>=nose:x<width-nose)continue
  if(reference&&reference[i+3]===255&&!same&&lampLike(data[i],data[i+1],data[i+2]))candidates.push(i)
  // Some DTS cabs keep an auxiliary yellow lamp lit in both variants.
  if(same&&data[i]===252&&data[i+1]===252&&data[i+2]===192)steadyLamps.push(i)
 }
 // Only use a matching original cab variant; otherwise retain unverified livery.
 if(!reference||!compared||stable/compared<.80||!candidates.length)return 0
 const near=(a,b)=>Math.abs(a/4%width-b/4%width)<=2&&Math.abs(Math.floor(a/4/width)-Math.floor(b/4/width))<=2
 const changed=candidates.slice()
 candidates.push(...steadyLamps.filter(i=>changed.some(j=>near(i,j))))
 if(candidates.length>12)return 0
 for(const i of candidates){data[i]=64;data[i+1]=64;data[i+2]=64}
 return candidates.length
}
export function lampReferenceFrame(sets,id){
 const other=id.endsWith('_Rev')?id.slice(0,-4):id+'_Rev'
 const set=sets.find(s=>s.id===other)
 return set?.directions?.[7]??null
}
