// Hours are local to the game world (KST), and durations are game minutes.
export const projectCatalog=[
 {id:'market-open',title:'시장 개장 준비',place:'중앙시장',note:'자재를 들여오고 좌판과 조명을 준비합니다.',
  stages:[
   {field:'물류',title:'가판대 자재 운송',people:4,min:60,max:120,open:6,close:18,xp:20},
   {field:'건설',title:'가판대 12동 설치',people:6,min:180,max:240,open:7,close:18,xp:30},
   {field:'전력',title:'시장 조명과 전원 점검',people:2,min:60,max:120,open:7,close:20,xp:10},
  ]},
 {id:'road-reopen',title:'시장 앞 도로 통행 재개',place:'상가 앞 도로',note:'우회 안내 후 통행로를 정리하고 노면을 보수합니다.',visible:[6,22],
  stages:[
   {field:'교통',title:'임시 통행 안내와 우회 표지 배치',people:3,min:30,max:60,open:6,close:20,xp:15},
   {field:'환경',title:'도로 잔해 수거',people:5,min:90,max:150,open:7,close:19,xp:25},
   {field:'시설',title:'파손 구간 보수와 통행 확인',people:6,min:150,max:210,open:7,close:19,xp:30},
  ]},
 {id:'clean-market',title:'시장 골목 세 구역 정비',place:'시장 뒷골목',note:'환경 한 분야에서 청소와 집하를 순서대로 진행합니다.',
  stages:[
   {field:'환경',title:'골목 세 구역 청소',people:6,min:120,max:180,open:6,close:18,xp:30},
   {field:'환경',title:'분리한 폐기물 집하',people:4,min:60,max:90,open:6,close:20,xp:20},
  ]},
]
