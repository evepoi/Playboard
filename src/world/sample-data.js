// Minimal seed data for PLAYBOARD 2.0. Static definitions, never player progress.
export const regions = [{id:'seoul',name:'서울',tags:['urban','commerce']}]
export const npcTemplates = [{id:'shopkeeper',name:'김서윤',age:29,gender:'여성',homeRegion:'seoul',tags:['commerce']}]
export const missionTemplates = [
 {id:'delivery-intro',title:'소형 물품 배송',regionId:'seoul',npcTemplateId:'shopkeeper',when:{all:[{path:'player.regionId',op:'eq',value:'seoul'},{path:'player.cash',op:'gte',value:0},{path:'company.level',op:'gte',value:1}]}},
 {id:'business-contract',title:'상업 계약 제안',regionId:'seoul',npcTemplateId:'shopkeeper',when:{all:[{path:'player.regionId',op:'eq',value:'seoul'},{path:'player.cash',op:'gte',value:3000000},{path:'company.level',op:'gte',value:2}]}}
]
export const initialState = {player:{regionId:'seoul',cash:100000},company:{level:1}}
