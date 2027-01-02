<script setup>
defineProps({routes:{type:Array,required:true}})
</script>
<template>
 <section class="rail-board" aria-label="철도 운영판">
  <div v-if="!routes.length" class="empty">노선 에디터에서 노선을 등록하면 이곳에 표시됩니다.</div>
  <div v-else class="route-count">등록 노선 {{routes.length}}개</div>
  <article v-for="route in routes" :key="route.id" class="route-row" :aria-label="route.name">
   <div class="route-head"><strong>{{route.name}}</strong><span>{{route.stations.length}}개 역</span></div>
   <div class="route-scroll">
    <ol class="station-line" :aria-label="route.name+' 역 순서'">
     <li v-for="(station,i) in route.stations" :key="i"><span class="station-node" aria-hidden="true"></span><span class="station-name">{{station}}</span></li>
    </ol>
   </div>
  </article>
 </section>
</template>
<style scoped>
.rail-board{display:grid;gap:12px;min-width:0}.route-count,.empty{font-size:12px;color:#aab8ca}.empty{padding:14px 0}.route-row{min-width:0;border:1px solid #344154;background:#172131;border-radius:10px;padding:14px 16px}.route-head{display:flex;align-items:center;justify-content:space-between;gap:12px}.route-head strong{color:#f2e3c2;font-size:16px}.route-head span{color:#aab8ca;white-space:nowrap;font-size:12px}.route-scroll{overflow-x:auto;scrollbar-width:none;margin:8px -2px 0}.route-scroll::-webkit-scrollbar{display:none}
.station-line{display:flex;list-style:none;padding:12px 2px 4px;margin:0;min-width:max-content;position:relative;align-items:flex-start}.station-line li{position:relative;display:grid;justify-items:center;gap:7px;min-width:92px;max-width:160px;flex:none;text-align:center;isolation:isolate}.station-line li:not(:last-child)::before{content:'';position:absolute;top:7px;left:50%;width:100%;height:3px;background:#7c9db9;z-index:-1}.station-node{width:16px;height:16px;box-sizing:border-box;border:3px solid #83a6c3;background:#172131;border-radius:50%}.station-name{color:#e8edf5;font-size:12px;line-height:1.3;padding:0 6px;overflow-wrap:anywhere}.station-line li:first-child .station-node,.station-line li:last-child .station-node{border-color:#d8b97e}
@media(max-width:600px){.route-row{padding:12px}.station-line li{min-width:76px}.station-name{font-size:11px}}
</style>
