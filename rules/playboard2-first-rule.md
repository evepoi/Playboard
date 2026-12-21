# PLAYBOARD 2.0 — 첫 공통 규칙 (실험 브랜치)

기존 일정 화면과 IndexedDB 구조는 변경하지 않는다. 엔진별 규칙은 각 엔진이 소유하고, 공통 코어는 현재 상태에 대해 조건 충족 여부만 판정한다.

예시:
```js
import {eligibleRules} from '../src/core/rule-engine.js'
const rules = [
 {id:'local-trade',when:{all:[
  {path:'player.region',op:'eq',value:'chicago'},
  {path:'player.cash',op:'gte',value:300000000},
  {path:'company.level',op:'gte',value:2}
 ]}}
]
eligibleRules(rules,{player:{region:'chicago',cash:500000000},company:{level:2}})
// => local-trade 규칙이 선택됨
```

조건은 `all`, `any`, `not`과 비교 연산 `eq/ne/gt/gte/lt/lte/in/contains`를 지원한다. 경로가 없거나 조건이 유효하지 않으면 발동하지 않는다. 이 모듈은 NPC 생성, 임무 생성, 저장, 시간 진행을 하지 않는다. 다음 단계에서 각 엔진의 규칙과 연결하고 테스트한다.

주의: 현재는 별도 개발 브랜치의 최소 구현이며, 메인 화면에 표시되지 않는다. 기존 데이터 자동 초기화나 마이그레이션은 수행하지 않는다.
