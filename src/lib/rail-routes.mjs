const clean=value=>typeof value==='string'?value.trim():''
export function parseStationLines(value){
 return typeof value==='string'?value.split(/\r?\n/).map(clean).filter(Boolean):[]
}
export function readRailRoutes(save){
 const routes=Array.isArray(save?.railRoutes)?save.railRoutes:[]
 return routes.filter(r=>r&&typeof r.id==='string'&&clean(r.name)&&Array.isArray(r.stations)&&r.stations.length>=2&&r.stations.every(s=>typeof s==='string'&&clean(s))).map(r=>({id:r.id,name:clean(r.name),stations:r.stations.map(clean)}))
}
export function upsertRailRoute(save,draft){
 const name=clean(draft?.name),id=clean(draft?.id),stations=Array.isArray(draft?.stations)?draft.stations.map(clean).filter(Boolean):parseStationLines(draft?.stations)
 if(!name||!id)throw Error('노선명을 입력해 주세요.')
 if(stations.length<2)throw Error('역을 두 개 이상 입력해 주세요.')
 const routes=readRailRoutes(save)
 if(routes.some(r=>r.id!==id&&r.name.toLowerCase()===name.toLowerCase()))throw Error('같은 이름의 노선이 이미 있습니다.')
 const route={id,name,stations}
 const index=routes.findIndex(r=>r.id===id)
 if(index===-1)routes.push(route);else routes[index]=route
 return {...save,railRoutes:routes}
}
export function removeRailRoute(save,id){
 const routes=readRailRoutes(save).filter(r=>r.id!==id)
 if(routes.length)return {...save,railRoutes:routes}
 const {railRoutes,...rest}=save??{}
 return rest
}
