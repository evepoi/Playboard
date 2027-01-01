const trainTypes=new Set(['ultra','highspeed','conventional','metro','freight','locomotive','coach','wagon'])
const roles=new Set(['lead','middle','tail','engine','wagon'])
const shortText=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=max&&!/[\x00-\x1f\x7f]/.test(v)?v.trim():null
const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max
const sourcePath=p=>typeof p==='string'&&p.length<=300&&/^src\/(locomotive|metro|wagon)\/[\p{L}\p{N}_ .\/-]+\.png$/iu.test(p)&&p.split('/').every(s=>s&&s!=='.'&&s!=='..')
export function normalizeRailFormation(input){
 const name=shortText(input?.name,80),source=input?.source
 if(!name||source?.repository!=='DTS-NewGRF/DTS_World'||!(/^[a-f0-9]{40}$/.test(source.revision))||input.order!=='left-to-right')return null
 if(input.couplingEnabled!==undefined&&typeof input.couplingEnabled!=='boolean')return null
 if(input.formationMode!==undefined&&input.formationMode!=='free'&&input.formationMode!=='fixed')return null
 if(input.trainType!==undefined&&!trainTypes.has(input.trainType))return null
 if(['locomotive','coach','wagon'].includes(input.trainType)&&input.couplingEnabled===true)return null
 const baseLiveryName=input.baseLiveryName===undefined?undefined:shortText(input.baseLiveryName,80)
 if(baseLiveryName===null)return null
 const speed=input.speedKmh
 if(speed!==undefined&&!integer(speed,10,600))return null
 const formations={}
 for(const [key,travel] of [['forward','left'],['reverse','right']]){
  const side=input.formations?.[key]
  if(side?.direction!==7||side.travel!==travel||!Array.isArray(side.vehicles)||!side.vehicles.length||side.vehicles.length>100)return null
  let total=0;const vehicles=[]
  for(const row of side.vehicles){
   const label=shortText(row?.name,120),spriteSet=shortText(row?.spriteSet,160),crop=row?.crop
   if(!label||!spriteSet||!/^\w+$/.test(spriteSet)||!roles.has(row.role)||!integer(row.count,1,100)||!sourcePath(row.sourcePath)||row.direction!==7||!crop||!integer(crop.x,0,8192)||!integer(crop.y,0,8192)||!integer(crop.w,1,1024)||!integer(crop.h,1,1024)||crop.x+crop.w>8192||crop.y+crop.h>8192)return null
   total+=row.count;if(total>100)return null
   const cleanCrop={x:crop.x,y:crop.y,w:crop.w,h:crop.h}
   for(const k of ['offsetX','offsetY'])if(integer(crop[k],-4096,4096))cleanCrop[k]=crop[k]
   vehicles.push({name:label,role:row.role,count:row.count,sourcePath:row.sourcePath,crop:cleanCrop,direction:7,spriteSet,directions:{7:{...cleanCrop}},chromaKey:row.chromaKey!==false})
  }
  formations[key]={direction:7,travel,vehicles}
 }
 const liveries=[]
 if(input.liveries!==undefined){
  if(!Array.isArray(input.liveries)||input.liveries.length>12)return null
  const baseRows=[...formations.forward.vehicles,...formations.reverse.vehicles],basePath=baseRows[0].sourcePath,seen=new Set(),baseIds=new Set(baseRows.map(v=>v.spriteSet))
  const folder=p=>p.slice(0,p.lastIndexOf('/'))
  for(const livery of input.liveries){
   const liveryName=shortText(livery?.name,80),path=livery?.sourcePath,frames=livery?.frames
   if(livery?.kind==='manual'){
    const id=shortText(livery.id,64)
    if(!liveryName||!id||!/^manual-[a-z0-9_-]+$/i.test(id)||seen.has(id)||!['livery','refit'].includes(livery.variantType)||!/^[a-f0-9]{40}$/.test(livery.revision))return null
    const variant=normalizeRailFormation({name:liveryName,source:{repository:source.repository,revision:livery.revision},order:'left-to-right',speedKmh:livery.speedKmh,formations:livery.formations})
    if(!variant)return null
    const count=side=>side.vehicles.reduce((sum,row)=>sum+row.count,0)
    if(livery.variantType==='livery'&&(count(variant.formations.forward)!==count(formations.forward)||count(variant.formations.reverse)!==count(formations.reverse)))return null
    seen.add(id);liveries.push({kind:'manual',id,name:liveryName,variantType:livery.variantType,revision:livery.revision,...(variant.speedKmh===undefined?{}:{speedKmh:variant.speedKmh}),formations:variant.formations});continue
   }
   if(livery?.kind==='custom'){
    const id=shortText(livery.id,64),colors=livery.colors,seenColors=new Set(),rules=[]
    if(!liveryName||!id||!/^custom-[a-z0-9_-]+$/i.test(id)||seen.has(id)||!Array.isArray(colors)||!colors.length||colors.length>32)return null
    for(const rule of colors){if(!/^#[0-9a-f]{6}$/i.test(rule?.from)||!/^#[0-9a-f]{6}$/i.test(rule?.to))return null;const from=rule.from.toLowerCase(),to=rule.to.toLowerCase();if(from===to||from==='#0000ff'||seenColors.has(from))return null;seenColors.add(from);rules.push({from,to})}
    seen.add(id);liveries.push({kind:'custom',id,name:liveryName,revision:source.revision,colors:rules});continue
   }
   if(!liveryName||!sourcePath(path)||path===basePath||folder(path)!==folder(basePath)||seen.has(path)||!/^[a-f0-9]{40}$/.test(livery.revision)||!frames||typeof frames!=='object'||Array.isArray(frames)||Object.keys(frames).length>200)return null
   if(baseRows.some(v=>v.sourcePath!==basePath)||Object.keys(frames).some(k=>!baseIds.has(k)))return null
   const entries=[]
   for(const row of baseRows){
    if(entries.some(([id])=>id===row.spriteSet))continue
    const frame=Object.hasOwn(frames,row.spriteSet)?frames[row.spriteSet]:null,crop=frame?.crop,id=shortText(frame?.spriteSet,160)
    if(!id||!/^\w+$/.test(id)||!crop||!integer(crop.x,0,8192)||!integer(crop.y,0,8192)||crop.w!==row.crop.w||crop.h!==row.crop.h||crop.x+crop.w>8192||crop.y+crop.h>8192)return null
    const cleanCrop={x:crop.x,y:crop.y,w:crop.w,h:crop.h};for(const k of ['offsetX','offsetY'])if(integer(crop[k],-4096,4096))cleanCrop[k]=crop[k]
    entries.push([row.spriteSet,{spriteSet:id,crop:cleanCrop}])
   }
   seen.add(path);liveries.push({name:liveryName,sourcePath:path,revision:livery.revision,frames:Object.fromEntries(entries)})
  }
 }
 return {name,source:{repository:source.repository,revision:source.revision},order:'left-to-right',...(speed===undefined?{}:{speedKmh:speed}),...(input.couplingEnabled===true?{couplingEnabled:true}:{}),...(input.formationMode==='free'?{formationMode:'free'}:{}),...(input.trainType?{trainType:input.trainType}:{}),...(baseLiveryName?{baseLiveryName}:{}),...(liveries.length?{liveries}:{}),formations}
}
export function normalizedOwnerEmail(value){
 return typeof value==='string'&&value.trim().length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())?value.trim().toLowerCase():''
}
export function isVerifiedRailOwner(email,verified,configured){
 const expected=normalizedOwnerEmail(configured)
 return !!expected&&(verified===true||verified==='true')&&normalizedOwnerEmail(email)===expected
}

// An existing fixed train name owns its base sprite source; other source
// graphics are added as named variants, never implicitly replacing that base.
export function sameFixedFormationBase(previous,next){
 if(!previous||previous.deleted===true||next?.formationMode==='free'||previous.formationMode==='free')return true
 const source=f=>f?.formations?.forward?.vehicles?.[0]?.sourcePath??f?.formations?.reverse?.vehicles?.[0]?.sourcePath
 const before=source(previous),after=source(next)
 return !before||before===after
}
