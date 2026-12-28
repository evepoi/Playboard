import {randomOfferTons,randomNpcSchedule} from './transport-quantity.mjs';
// Fictional MYON test regions. Coordinates are shared static gameplay data, in km.
export const REGIONS=[
 ['중앙 허브',0,0],['세라 물류단지',12,18],['노바 항만',42,14],['루멘 농업지구',-58,28],['아르카 산업도시',125,75],
 ['오르비스 기술지구',-130,-95],['벨라 주거지구',40,-80],['카이론 자원기지',310,-180],['엘리온 항공터미널',-280,220],['아스텔 외곽기지',490,320]
];
export const CARGO=[
 ['농업','농산물',60000,5],['농업','종자',65000,5],['축산','사료',65000,5],['수산','냉동수산물',90000,10],
 ['식품','식자재',50000,5],['식품','냉동식품',90000,10],['유통','생활용품',50000,5],['택배','소화물',50000,0],
 ['건설','철근',80000,10],['건설','건축자재',75000,10],['건설','유리',85000,10],['제조','산업 원자재',80000,5],
 ['자동차','완성차',90000,10],['자동차','차량부품',80000,5],['전자','전자부품',75000,5],['전자','서버 장비',120000,10],
 ['에너지','연료',100000,10],['에너지','전력설비',110000,10],['의료','의약품',90000,5],['의료','의료장비',110000,10],
 ['환경','재활용품',60000,5],['중공업','산업기계',100000,10],['중공업','대형 중장비',150000,15],['이사','가구',70000,5],
 ['문화','전시 장비',75000,10],['자원','금속 광석',80000,10],['기술','모듈 부품',100000,5],['교육','실습 장비',70000,5]
];
export function missionBatch(count=256,random=Math.random){
 const pick=(min,max)=>min+Math.floor(random()*(max-min+1));
 return Array.from({length:count},()=>{
  const [field,name,rate,handling]=CARGO[pick(0,CARGO.length-1)];
  const from=pick(0,REGIONS.length-1);let to=pick(0,REGIONS.length-2);if(to>=from)to++;
  const a=REGIONS[from],b=REGIONS[to],distanceKm=Math.max(1,Math.round(Math.hypot(a[1]-b[1],a[2]-b[2])));
  const routeType=distanceKm<75?'단거리':distanceKm<300?'중거리':'장거리';
  // Travel duration is related to the same fixed route and handling time.
  const normalMinutes=Math.max(5,Math.ceil((distanceKm/180*60+handling)/5)*5);
  const rarity=random();
  const specialDays=rarity<0.001?pick(31,90):rarity<0.02?pick(8,30):rarity<0.10?pick(3,7):0;
  const minutes=normalMinutes+specialDays*1440;
  const total=Math.round(minutes*rate/60/100)*100;
  return {field,name,origin:a[0],destination:b[0],distanceKm,routeType,...(specialDays?{missionClass:'장기 특수 운송'}:{}),minutes,total,quantityTons:randomOfferTons(random),...randomNpcSchedule(random),profit:Math.round(total/5),interval:pick(10,30)};
 });
}
