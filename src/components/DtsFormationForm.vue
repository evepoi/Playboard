<script setup>
import {computed,ref,watch} from 'vue'
import DtsSprite from './DtsSprite.vue'
import {validSpriteCrop,formationExport} from '../lib/dts-formation.mjs'
const props=defineProps({sourcePath:String,sourceUrl:String,width:Number,height:Number,crop:{type:Object,required:true},repository:String,revision:String,direction:Number,spriteSet:String,directions:Object,chromaKey:{type:Boolean,default:true}})

const name=ref(''),vehicleName=ref(''),role=ref('lead'),count=ref(1),vehicles=ref([]),notice=ref('')
const roles=[{id:'lead',label:'선두차'},{id:'middle',label:'중간차'},{id:'tail',label:'후미차'},{id:'engine',label:'기관차'},{id:'wagon',label:'객차·화차'}]
const roleLabel=id=>roles.find(r=>r.id===id)?.label||id
let uid=0
watch(()=>[props.sourcePath,props.spriteSet],([path,set])=>{vehicleName.value=set||path?.split('/').at(-1)?.replace(/\.png$/i,'')||''},{immediate:true})
const valid=computed(()=>!!props.sourcePath&&validSpriteCrop(props.crop,props.width,props.height)&&Number.isInteger(count.value)&&count.value>0&&count.value<=100&&vehicleName.value.trim().length>0)
const total=computed(()=>vehicles.value.reduce((sum,row)=>sum+row.count,0))
const json=computed(()=>JSON.stringify(formationExport(name.value,props.repository,props.revision,vehicles.value),null,2))
const cropPreview=computed(()=>validSpriteCrop(props.crop,props.width,props.height))

function addVehicle(){
 if(!valid.value)return
 vehicles.value.push({id:++uid,name:vehicleName.value.trim(),role:role.value,count:count.value,sourcePath:props.sourcePath,crop:{...props.crop},chromaKey:props.chromaKey,direction:props.direction,spriteSet:props.spriteSet,directions:Object.fromEntries(Object.entries(props.directions||{}).map(([n,frame])=>[n,{...frame}]))})
 notice.value='편성에 차량을 추가했습니다.'
}
function move(index,direction){const target=index+direction;if(target<0||target>=vehicles.value.length)return;const rows=vehicles.value;[rows[index],rows[target]]=[rows[target],rows[index]]}
function remove(index){vehicles.value.splice(index,1)}
async function copyJson(){try{await navigator.clipboard.writeText(json.value);notice.value='편성 JSON을 복사했습니다.'}catch{notice.value='아래 JSON을 직접 선택해서 복사해 주세요.'}}
function downloadJson(){const blob=new Blob([json.value+'\n'],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=(name.value.trim()||'formation').replace(/[^\p{L}\p{N}_-]+/gu,'-')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
</script>
<template>
 <section class="formation-form" aria-label="편성 세팅">
  <div class="form-heading"><h2>편성 세팅</h2><span>{{total}}량</span></div>
  <label class="form-name">편성명<input v-model="name" placeholder="예: KTX-이음 6량" /></label>
  <div class="vehicle-form">
   <p class="selection-note">위의 7번(← 진행 방향)에서 원하는 차량을 선택하세요. 원본 좌표가 자동 입력됩니다.</p>
   <div class="vehicle-fields">
    <label>차량명<input v-model="vehicleName" placeholder="차량명" /></label>
    <label>차량 구분<select v-model="role"><option v-for="r in roles" :key="r.id" :value="r.id">{{r.label}}</option></select></label>
    <label>수량<input v-model.number="count" type="number" min="1" max="100" /></label>
   </div>
   <div class="coord-fields">
    <label v-for="field in [{id:'x',label:'X'},{id:'y',label:'Y'},{id:'w',label:'폭'},{id:'h',label:'높이'}]" :key="field.id">{{field.label}}<input type="number" :value="crop[field.id]" readonly /></label>
   </div>
   <div class="vehicle-add">
    <div class="sprite-preview" aria-label="선택 그래픽 미리보기"><DtsSprite v-if="cropPreview" :source-url="sourceUrl" :crop="crop" :source-width="width" :source-height="height" :zoom="2" :chroma-key="chromaKey" /><span v-else>차량 영역 미선택</span></div>
    <button type="button" :disabled="!valid" @click="addVehicle">차량 추가</button>
   </div>
  </div>
  <div class="formation-list" aria-label="편성 순서">
   <p v-if="!vehicles.length" class="selection-note">편성에 추가한 차량이 없습니다.</p>
   <div v-for="(row,index) in vehicles" :key="row.id" class="formation-row">
    <strong>{{index+1}}. {{row.name}}</strong><span>{{roleLabel(row.role)}} × {{row.count}}량</span>
    <div><button type="button" :disabled="index===0" aria-label="위로 이동" @click="move(index,-1)">↑</button><button type="button" :disabled="index===vehicles.length-1" aria-label="아래로 이동" @click="move(index,1)">↓</button><button type="button" @click="remove(index)">삭제</button></div>
   </div>
  </div>
  <div class="export-buttons"><button type="button" :disabled="!name.trim()||!vehicles.length" @click="copyJson">JSON 복사</button><button type="button" :disabled="!name.trim()||!vehicles.length" @click="downloadJson">JSON 저장</button></div>
  <details v-if="vehicles.length"><summary>편성 데이터 보기</summary><textarea readonly :value="json" aria-label="편성 JSON"></textarea></details>
  <p v-if="notice" role="status" class="selection-note">{{notice}}</p>
  <p class="selection-note">편성 데이터는 원본 경로·스프라이트 세트·7번 좌표를 기록합니다. 저장소 자동 수정은 하지 않습니다.</p>
 </section>
</template>
<style scoped>
.formation-form{display:grid;gap:12px;min-width:0;padding-top:16px;border-top:1px solid #344154}
.form-heading,.vehicle-add,.export-buttons{display:flex;justify-content:space-between;align-items:center;gap:10px}
.form-heading h2{margin:0;font-size:17px;color:#e8edf5}.form-heading span{font-size:13px;color:#d8b97e}
.formation-form label{display:grid;gap:5px;min-width:0;color:#b9c7d8;font-size:12px}
.formation-form :is(input,select,button,textarea){font:inherit;color:#e8edf5;background:#202c3d;border:1px solid #39485c;border-radius:6px;padding:8px;min-width:0;box-sizing:border-box}
.formation-form input,.formation-form select{width:100%}
.formation-form button{cursor:pointer;white-space:nowrap}.formation-form button:disabled{opacity:.45;cursor:default}
.vehicle-form{display:grid;gap:10px;padding:12px;border:1px solid #344154;border-radius:8px;background:#101722}
.vehicle-fields{display:grid;gap:8px;grid-template-columns:minmax(0,2fr) minmax(0,1fr) minmax(0,.7fr)}
.coord-fields{display:grid;gap:8px;grid-template-columns:repeat(4,minmax(0,1fr))}
.selection-note{margin:0;color:#aab8ca;font-size:12px;line-height:1.5}
.sprite-preview{display:flex;align-items:center;justify-content:center;min-height:42px;min-width:96px;max-width:100%;overflow:auto;background:#b4b4b4;color:#263444;padding:5px;border-radius:5px;scrollbar-width:none}
.sprite-cell{flex:none;background-repeat:no-repeat;image-rendering:pixelated}
.sprite-preview span{font-size:11px}.sprite-preview::-webkit-scrollbar{display:none}
.formation-list{display:grid;gap:6px}.formation-row{display:flex;align-items:center;gap:10px;padding:8px;border:1px solid #344154;border-radius:6px}
.formation-row strong{font-size:13px;overflow-wrap:anywhere}.formation-row span{color:#b9c7d8;font-size:12px}.formation-row>div{display:flex;gap:4px;margin-left:auto}.formation-row button{font-size:11px;padding:5px}
.export-buttons{justify-content:flex-end}.formation-form summary{cursor:pointer;color:#d8b97e;font-size:12px}
.formation-form textarea{display:block;width:100%;min-height:150px;margin-top:6px;resize:vertical;scrollbar-width:none;white-space:pre}
@media(max-width:1000px){.vehicle-fields{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.vehicle-fields label:first-child{grid-column:1/-1}.formation-row{flex-wrap:wrap}}
</style>
