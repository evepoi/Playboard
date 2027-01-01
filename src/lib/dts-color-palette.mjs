const validHex=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value)
const hex=(r,g,b)=>'#'+[r,g,b].map(n=>n.toString(16).padStart(2,'0')).join('')
const rgb=value=>[1,3,5].map(i=>Number.parseInt(value.slice(i,i+2),16))
export function normalizeColorRules(rules){
 if(!Array.isArray(rules)||!rules.length||rules.length>32)return null
 const map=new Map()
 for(const rule of rules){
  if(!validHex(rule?.from)||!validHex(rule?.to))return null
  const from=rule.from.toLowerCase(),to=rule.to.toLowerCase()
  if(from===to||from==='#0000ff'||map.has(from))return null
  map.set(from,to)
 }
 return [...map].map(([from,to])=>({from,to}))
}
export function sourcePalette(buffers,limit=36){
 const counts=new Map()
 for(const data of buffers)for(let i=0;i<data.length;i+=4){
  if(data[i+3]!==255)continue
  const color=hex(data[i],data[i+1],data[i+2]);if(color==='#0000ff')continue
  counts.set(color,(counts.get(color)??0)+1)
 }
 return [...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,limit).map(([color])=>color)
}
// Exact original-palette substitution, not chained. Preserve alpha, keyed blue
// and any cab-lamp pixels explicitly darkened for a coupled unit.
export function recolorPixels(data,rules,originalBeforeDarkening=null,protectedLamps=null){
 const valid=normalizeColorRules(rules);if(!valid)return 0
 const colors=new Map(valid.map(r=>[r.from,rgb(r.to)]));let changed=0
 for(let i=0;i<data.length;i+=4){
  if(data[i+3]!==255)continue
  if(originalBeforeDarkening&&(data[i]!==originalBeforeDarkening[i]||data[i+1]!==originalBeforeDarkening[i+1]||data[i+2]!==originalBeforeDarkening[i+2]))continue
  if(protectedLamps&&originalBeforeDarkening&&(protectedLamps[i]!==originalBeforeDarkening[i]||protectedLamps[i+1]!==originalBeforeDarkening[i+1]||protectedLamps[i+2]!==originalBeforeDarkening[i+2]))continue
  const value=colors.get(hex(data[i],data[i+1],data[i+2]));if(!value)continue
  data[i]=value[0];data[i+1]=value[1];data[i+2]=value[2];changed++
 }
 return changed
}
