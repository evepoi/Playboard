const MIN=60000, HOUR=60*MIN, DAY=24*HOUR, KST=9*HOUR, ROTATION=2*HOUR
// [id, field, title, people, duration range in minutes, daily working hours (KST)]
const DEFINITIONS=[
 ['delivery','물류','상점 세 곳에 주문 상자 배송',1,40,60,7,19],
 ['traffic','교통','임시 정류장 두 곳에 안내판 설치',2,60,90,6,19],
 ['stalls','건설','조립식 시장 가판대 4동 설치',4,180,240,6,18],
 ['shop','상업','개장 전 좌판 6곳에 재고 진열',3,60,90,5,10],
 ['parts','생산','작업대에서 주문 부품 20개 가공·검수',2,120,180,8,18],
 ['door','시설','공용 출입문 1곳 수리',2,60,90,8,18],
 ['clean','환경','시장 골목 청소·폐기물 집하',3,60,90,6,20],
 ['clinic','보건·돌봄','검진실 2곳 준비·접수대 설치',2,45,60,7,12],
 ['safety','안전','행사장 출입구와 대피 통로 점검',2,45,60,7,21],
 ['forms','행정','장터 신청서 20건 확인·자리 배정',1,60,90,9,18],
 ['show','문화·행사','주민 공연장 의자 80석과 접수대 설치',4,90,120,8,19],
 ['electric','전력','상가 한 구역 정전 점검·복구',2,90,180,7,21],
 ['drain','수자원','시장 배수구 3곳 준설',3,120,180,7,17],
 ['phone','통신','상점 한 곳 전화선 고장 점검·복구',2,60,120,8,18],
 ['notice','정보','게시판 5곳 운행 공지 교체',1,40,60,6,20],
 ['house','주거','빈집 한 채 청소·입주 상태 점검',2,120,180,8,18],
 ['meal','식량','공동급식 40인분 준비·배식',3,180,240,7,13],
 ['class','교육','주민 대상 기초 문해 수업 준비·진행',2,90,120,9,20],
 ['tour','관광','방문객 15명 구시가지 안내',1,90,120,9,18],
 ['timber','자원','재사용할 철거 목재 선별·집하',3,120,180,8,17],
]
export const missions=DEFINITIONS.map(([id,field,title,people,min,max,open,close])=>Object.freeze({
 id,field,title,people,min,max,open,close,interval:1,xp:people*5,
}))
const byId=new Map(missions.map(m=>[m.id,m]))
export const templateFor=id=>byId.get(id)
export function offersAt(epoch,now){
 const cycle=Math.floor(Math.max(0,now-epoch)/ROTATION)
 const offset=(cycle*4)%missions.length
 return missions.slice(offset,offset+4).map(template=>({template,id:cycle+':'+template.id}))
}
function numberBetween(low,high,roll){
 return low+Math.min(high-low,Math.floor((high-low+1)*roll))
}
function fitStart(ready,duration,open,close,rng){
 const day=Math.floor((ready+KST)/DAY)*DAY-KST
 for(const today of [day,day+DAY]){
  const earliest=Math.ceil(Math.max(ready,today+open*HOUR)/MIN)*MIN
  const latest=today+close*HOUR-duration
  if(earliest<=latest)return earliest+numberBetween(0,Math.min(20,Math.floor((latest-earliest)/MIN)),rng())*MIN
 }
 throw new Error('No feasible mission window')
}
export function assign(offer,now,rng=Math.random){
 const t=offer.template, minutes=numberBetween(t.min,t.max,rng()), interval=t.interval*MIN
 const readyAt=now+t.people*interval
 const beginsAt=fitStart(readyAt,minutes*MIN,t.open,t.close,rng)
 return {id:offer.id,templateId:t.id,acceptedAt:now,interval,people:t.people,readyAt,beginsAt,endsAt:beginsAt+minutes*MIN,xp:t.xp}
}
export function statusAt(run,now){
 const filled=Math.max(0,Math.min(run.people,Math.floor((now-run.acceptedAt)/run.interval)))
 const label=now>=run.endsAt?'완료':now>=run.beginsAt?'진행 중':now>=run.readyAt?'시작 예정':'모집 중'
 return {filled,label}
}
export function advance(board,now){
 const done=board.active.filter(run=>run.endsAt<=now)
 if(!done.length)return board
 const xp={...board.xp}
 for(const run of done){
  const field=templateFor(run.templateId)?.field
  if(field)xp[field]=(xp[field]||0)+run.xp
 }
 const latest=[...board.recent,...done].sort((a,b)=>b.endsAt-a.endsAt).slice(0,6)
 return {active:board.active.filter(run=>run.endsAt>now),recent:latest,xp,accepted:board.accepted}
}
export function acceptOffer(board,offer,now,rng=Math.random){
 if(board.accepted.includes(offer.id)||board.active.some(run=>run.templateId===offer.template.id))return board
 const minCycle=Number(offer.id.split(':')[0])-5
 return {...board,active:[...board.active,assign(offer,now,rng)],accepted:[...board.accepted.filter(id=>Number(id.split(':')[0])>=minCycle),offer.id]}
}
export const blankBoard=()=>({active:[],recent:[],xp:{},accepted:[]})
