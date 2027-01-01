const roles=new Set(['lead','middle','tail','engine','wagon'])
const shortText=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=max&&!/[\x00-\x1f\x7f]/.test(v)?v.trim():null
const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max
const sourcePath=p=>typeof p==='string'&&p.length<=300&&/^src\/(locomotive|metro|wagon)\/[\p{L}\p{N}_ .\/-]+\.png$/iu.test(p)&&p.split('/').every(s=>s&&s!=='.'&&s!=='..')
export function normalizeRailFormation(input){
 const name=shortText(input?.name,80),source=input?.source
 if(!name||source?.repository!=='DTS-NewGRF/DTS_World'||!(/^[a-f0-9]{40}$/.test(source.revision))||input.order!=='left-to-right')return null
 if(input.couplingEnabled!==undefined&&typeof input.couplingEnabled!=='boolean')return null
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
 return {name,source:{repository:source.repository,revision:source.revision},order:'left-to-right',...(speed===undefined?{}:{speedKmh:speed}),...(input.couplingEnabled===true?{couplingEnabled:true}:{}),formations}
}
export function normalizedOwnerEmail(value){
 return typeof value==='string'&&value.trim().length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())?value.trim().toLowerCase():''
}
export function isVerifiedRailOwner(email,verified,configured){
 const expected=normalizedOwnerEmail(configured)
 return !!expected&&(verified===true||verified==='true')&&normalizedOwnerEmail(email)===expected
}
