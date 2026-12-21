// Nationwide city-level administrative destinations; districts/counties intentionally excluded.
// City access is a simplified travel network, not a surveyed road-border map.
const cities=[{"id":"seoul","name":"서울","province":"서울특별시"},{"id":"undefined-부산","name":"부산","province":"부산광역시"},{"id":"undefined-대구","name":"대구","province":"대구광역시"},{"id":"incheon","name":"인천","province":"인천광역시"},{"id":"undefined-광주","name":"광주","province":"광주광역시"},{"id":"undefined-대전","name":"대전","province":"대전광역시"},{"id":"undefined-울산","name":"울산","province":"울산광역시"},{"id":"undefined-세종","name":"세종","province":"세종특별자치시"},{"id":"suwon","name":"수원","province":"경기도"},{"id":"gg-성남","name":"성남","province":"경기도"},{"id":"gg-의정부","name":"의정부","province":"경기도"},{"id":"gg-안양","name":"안양","province":"경기도"},{"id":"gg-부천","name":"부천","province":"경기도"},{"id":"gg-광명","name":"광명","province":"경기도"},{"id":"gg-평택","name":"평택","province":"경기도"},{"id":"gg-동두천","name":"동두천","province":"경기도"},{"id":"gg-안산","name":"안산","province":"경기도"},{"id":"gg-고양","name":"고양","province":"경기도"},{"id":"gg-과천","name":"과천","province":"경기도"},{"id":"gg-구리","name":"구리","province":"경기도"},{"id":"namyangju","name":"남양주","province":"경기도"},{"id":"gg-오산","name":"오산","province":"경기도"},{"id":"gg-시흥","name":"시흥","province":"경기도"},{"id":"gg-군포","name":"군포","province":"경기도"},{"id":"gg-의왕","name":"의왕","province":"경기도"},{"id":"gg-하남","name":"하남","province":"경기도"},{"id":"gg-용인","name":"용인","province":"경기도"},{"id":"gg-파주","name":"파주","province":"경기도"},{"id":"gg-이천","name":"이천","province":"경기도"},{"id":"gg-안성","name":"안성","province":"경기도"},{"id":"gimpo","name":"김포","province":"경기도"},{"id":"gg-화성","name":"화성","province":"경기도"},{"id":"gg-광주","name":"광주","province":"경기도"},{"id":"gg-양주","name":"양주","province":"경기도"},{"id":"gg-포천","name":"포천","province":"경기도"},{"id":"gg-여주","name":"여주","province":"경기도"},{"id":"gw-춘천","name":"춘천","province":"강원특별자치도"},{"id":"gw-원주","name":"원주","province":"강원특별자치도"},{"id":"gw-강릉","name":"강릉","province":"강원특별자치도"},{"id":"gw-동해","name":"동해","province":"강원특별자치도"},{"id":"gw-태백","name":"태백","province":"강원특별자치도"},{"id":"gw-속초","name":"속초","province":"강원특별자치도"},{"id":"gw-삼척","name":"삼척","province":"강원특별자치도"},{"id":"cb-청주","name":"청주","province":"충청북도"},{"id":"cb-충주","name":"충주","province":"충청북도"},{"id":"cb-제천","name":"제천","province":"충청북도"},{"id":"cn-천안","name":"천안","province":"충청남도"},{"id":"cn-공주","name":"공주","province":"충청남도"},{"id":"cn-보령","name":"보령","province":"충청남도"},{"id":"cn-아산","name":"아산","province":"충청남도"},{"id":"cn-서산","name":"서산","province":"충청남도"},{"id":"cn-논산","name":"논산","province":"충청남도"},{"id":"cn-계룡","name":"계룡","province":"충청남도"},{"id":"cn-당진","name":"당진","province":"충청남도"},{"id":"jb-전주","name":"전주","province":"전북특별자치도"},{"id":"jb-군산","name":"군산","province":"전북특별자치도"},{"id":"jb-익산","name":"익산","province":"전북특별자치도"},{"id":"jb-정읍","name":"정읍","province":"전북특별자치도"},{"id":"jb-남원","name":"남원","province":"전북특별자치도"},{"id":"jb-김제","name":"김제","province":"전북특별자치도"},{"id":"jn-목포","name":"목포","province":"전라남도"},{"id":"jn-여수","name":"여수","province":"전라남도"},{"id":"jn-순천","name":"순천","province":"전라남도"},{"id":"jn-나주","name":"나주","province":"전라남도"},{"id":"jn-광양","name":"광양","province":"전라남도"},{"id":"gb-포항","name":"포항","province":"경상북도"},{"id":"gb-경주","name":"경주","province":"경상북도"},{"id":"gb-김천","name":"김천","province":"경상북도"},{"id":"gb-안동","name":"안동","province":"경상북도"},{"id":"gb-구미","name":"구미","province":"경상북도"},{"id":"gb-영주","name":"영주","province":"경상북도"},{"id":"gb-영천","name":"영천","province":"경상북도"},{"id":"gb-상주","name":"상주","province":"경상북도"},{"id":"gb-문경","name":"문경","province":"경상북도"},{"id":"gb-경산","name":"경산","province":"경상북도"},{"id":"gn-창원","name":"창원","province":"경상남도"},{"id":"gn-진주","name":"진주","province":"경상남도"},{"id":"gn-통영","name":"통영","province":"경상남도"},{"id":"gn-사천","name":"사천","province":"경상남도"},{"id":"gn-김해","name":"김해","province":"경상남도"},{"id":"gn-밀양","name":"밀양","province":"경상남도"},{"id":"gn-거제","name":"거제","province":"경상남도"},{"id":"gn-양산","name":"양산","province":"경상남도"},{"id":"jj-제주","name":"제주","province":"제주특별자치도"},{"id":"jj-서귀포","name":"서귀포","province":"제주특별자치도"}];
const specialties={
'서울특별시':['technology','retail','food','services'],
'부산광역시':['logistics','hospitality','retail'],
'인천광역시':['logistics','hospitality','retail'],
'경기도':['manufacturing','technology','food','retail'],
'강원특별자치도':['hospitality','agriculture','services'],
'충청북도':['manufacturing','agriculture','logistics'],
'충청남도':['manufacturing','agriculture','logistics'],
'전북특별자치도':['agriculture','food','art'],
'전라남도':['agriculture','food','logistics'],
'경상북도':['manufacturing','agriculture','art'],
'경상남도':['manufacturing','logistics','hospitality'],
'제주특별자치도':['hospitality','agriculture','food']
}
const legacyNeighbors={"seoul":["suwon","gimpo","incheon","namyangju"],"suwon":["seoul","incheon"],"gimpo":["seoul","incheon"],"incheon":["seoul","suwon","gimpo"],"namyangju":["seoul"]};
export const places=cities.map((city,i)=>({...city,neighbors:legacyNeighbors[city.id]||[],fields:specialties[city.province]||['retail','food','services','technology'],index:i}));
export const provinces=[...new Set(places.map(p=>p.province))];
export const hubs=[
{id:'gimpo-airport',name:'김포공항',region:'gimpo',fields:['logistics','hospitality','food','retail']},
{id:'incheon-airport',name:'인천공항',region:'incheon',fields:['logistics','hospitality','food','retail']}
];
const surnames=['김','이','박','최','정','강','윤','한'],given=['서윤','지우','민준','하린','도현','수빈','지훈','유진'];
export function extraFor(field,seed){const n=Math.abs(seed|0);return {id:'extra-'+field+'-'+n,name:surnames[n%8]+given[Math.floor(n/8)%8],field,experience:0}}
export function optionsFor(region){return places.find(p=>p.id===region)?.neighbors||[]}
export function travelMinutes(from,to){
 const a=places.find(p=>p.id===from),b=places.find(p=>p.id===to);
 if(!a||!b)return null;
 if(a.id===b.id)return 0;
 if(a.province===b.province)return 60;
 if((a.province==='서울특별시'&&b.province==='경기도')||(b.province==='서울특별시'&&a.province==='경기도'))return 75;
 return 180; // Game estimate; not a real-world ETA.
}
export function moveTo(state,destination,now=Date.now()){
 const minutes=travelMinutes(state.region||'seoul',destination);
 if(state.active||state.travel||minutes===null||minutes===0)return state;
 return {...state,travel:{destination,endAt:now+minutes*60000}};
}
