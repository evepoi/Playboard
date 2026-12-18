<script setup>
defineProps({ kind: String })
</script>
<template>
  <svg class="app-icon" :class="kind" viewBox="0 0 64 64" aria-hidden="true">
    <g v-if="kind === 'store'">
      <path d="M23 25v-5a9 9 0 0 1 18 0v5" stroke="white" stroke-width="3.6" />
      <path
        d="M14 26q0-5 5-5h26q5 0 5 5l2 19q.4 7-7 7H19q-7 0-7-7Z"
        fill="white"
      />
      <path d="M28 29q-2-1-2 2v12q0 3 3 1l11-6q2-1 0-3Z" fill="#5265f8" />
    </g>
    <g v-else-if="kind === 'road'">
      <path d="M14 21L26 16L38 21L51 16V45L38 51L26 46L13 51Z" fill="#fff" />
      <path d="M26 16L38 21V51L26 46Z" fill="#ffdfae" />
      <path
        d="M18 42Q20 31 29 36Q35 39 40 30"
        stroke="#f68534"
        stroke-dasharray="2 4"
        stroke-width="2.6"
      />
      <path
        d="M40 33S30 24 30 18a10 10 0 1 1 20 0Q50 24 40 33"
        fill="#f05446"
        stroke="#fff"
        stroke-width="2"
      />
      <circle cx="40" cy="18" r="3.6" fill="white" />
    </g>
    <g v-else-if="kind === 'settings'" stroke="white" stroke-width="6">
      <circle cx="32" cy="32" r="15" />
      <path
        v-for="n in 8"
        :key="n"
        :transform="'rotate(' + n * 45 + ' 32 32)'"
        d="M32 12V16"
        stroke-width="8"
      />
      <circle cx="32" cy="32" r="6" fill="#eeeefe" stroke="none" />
    </g>
    <g v-else>
      <path
        d="M12 21Q12 13 21 13H43Q52 13 52 22V37Q52 45 43 45H30L19 53L20 45Q12 44 12 36Z"
        fill="white"
      />
      <circle
        v-for="n in 3"
        :key="n"
        :cx="14 + 9 * n"
        cy="29"
        r="2.6"
        fill="#8257db"
      />
    </g>
  </svg>
</template>
<style>
.app-icon {
  display: block;
  width: var(--icon);
  height: var(--icon);
  border-radius: 25%;
  box-shadow:
    inset 0 2px 2px #fff6,
    inset 0 -3px 5px #18143525,
    0 5px 13px #0f0b352e;
}
.store {
  background: linear-gradient(145deg, #65dffa, #4c78ff 55%, #5847e6);
}
.road {
  background: linear-gradient(145deg, #ffda73, #ff9546 66%, #fb6741);
}
.settings {
  background: linear-gradient(145deg, #c1c9df, #7586a8 55%, #545e84);
}
.engine {
  background: linear-gradient(145deg, #c69aff, #7945e7);
}
</style>
