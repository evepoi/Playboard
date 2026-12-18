<script setup>
let seed = 312
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const stars = Array.from({ length: 115 }, () => [
  random() * 400,
  random() * 340,
  random() * 0.95 + 0.28,
  random() * 0.6 + 0.28,
])
const ripples = Array.from({ length: 180 }, () => {
  const y = random() ** 2 * 171,
    x = 224 + (random() - 0.5) * (58 + y * 1.2)
  return [
    x,
    490 + y,
    random() * (14 + y * 0.13),
    random() * 0.7 * (1 - y / 190),
  ]
})
function ridge(points, noise) {
  const list = []
  for (let i = 1; i < points.length; i++) {
    const [a, b] = points[i - 1],
      [x, y] = points[i]
    for (let n = a; n < x; n += 2)
      list.push([n, b + ((y - b) * (n - a)) / (x - a) + random() * noise])
  }
  return 'M' + list.join(' L') + ' L402 493 H-2Z'
}
const mountains = [
  [
    '#b7719f',
    ridge(
      [
        [-2, 403],
        [26, 392],
        [50, 409],
        [83, 420],
        [117, 405],
        [131, 411],
        [147, 404],
        [193, 438],
        [231, 451],
        [277, 439],
        [318, 408],
        [327, 413],
        [378, 388],
        [402, 398],
      ],
      3,
    ),
  ],
  [
    '#805593',
    ridge(
      [
        [-2, 384],
        [29, 398],
        [52, 396],
        [101, 432],
        [132, 442],
        [155, 435],
        [211, 459],
        [233, 465],
        [270, 453],
        [294, 445],
        [345, 412],
        [360, 418],
        [402, 401],
      ],
      2.7,
    ),
  ],
  [
    '#544384',
    ridge(
      [
        [-2, 407],
        [37, 427],
        [70, 425],
        [117, 455],
        [155, 460],
        [203, 477],
        [248, 472],
        [302, 450],
        [334, 452],
        [402, 416],
      ],
      3,
    ),
  ],
]
const pines = Array.from({ length: 105 }, () => {
  let x = random() * 400
  let edge = Math.abs(210 - x) / 200
  return [x, 490 - 37 * edge ** 4, edge ** 3 * (15 + random() * 43)]
})
</script>
<template>
  <svg
    class="wall"
    viewBox="0 0 400 840"
    preserveAspectRatio="none"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="sky" x2="0" y2="1">
        <stop stop-color="#101431" />
        <stop offset=".34" stop-color="#393974" />
        <stop offset=".60" stop-color="#9264af" />
        <stop offset=".82" stop-color="#f4979f" />
        <stop offset="1" stop-color="#ffcb8d" />
      </linearGradient>
      <linearGradient id="water" x2=".05" y2="1">
        <stop stop-color="#ffac99" />
        <stop offset=".13" stop-color="#b071a2" />
        <stop offset=".35" stop-color="#56468e" />
        <stop offset=".7" stop-color="#1b2252" />
        <stop offset="1" stop-color="#10132c" />
      </linearGradient>
      <radialGradient id="halo">
        <stop stop-color="#fff3bb" stop-opacity=".8" />
        <stop offset="1" stop-color="#ffaf8c" stop-opacity="0" />
      </radialGradient>
      <linearGradient id="mist">
        <stop stop-color="#ffc1c6" stop-opacity="0" />
        <stop offset=".55" stop-color="#ffe0be" />
        <stop offset="1" stop-color="#ffceb0" stop-opacity="0" />
      </linearGradient>
      <path
        id="fir"
        d="M0 0L-3 10L-1 9L-5 16L-2 15L-7 23L-3 22L-9 31L-4 30L-11 39L-1 37V43H1V37L11 39L4 30L9 31L3 22L7 23L2 15L5 16L1 9L3 10Z"
      />
    </defs>
    <path fill="url(#sky)" d="M0 0H400V500H0Z" />
    <circle
      v-for="([x, y, r, o], i) in stars"
      :key="i"
      :cx="x"
      :cy="y"
      :r="r"
      :opacity="o"
      fill="#fff8f4"
    />
    <g fill="#ffede5">
      <path
        v-for="[x, y] in [
          [51, 118],
          [329, 250],
          [81, 294],
          [275, 69],
          [377, 167],
        ]"
        :transform="'translate(' + x + ' ' + y + ')'"
        d="M0-4L.8-.8L4 0L.8.8L0 4L-.8.8L-4 0L-.8-.8Z"
      />
    </g>
    <path d="M264 312L363 252L265 314Z" fill="url(#mist)" opacity=".82" />
    <circle cx="227" cy="403" r="144" fill="url(#halo)" />
    <circle cx="227" cy="403" r="34" fill="#fff1c7" />
    <g fill="url(#mist)" opacity=".68">
      <path d="M-50 352Q25 345 53 340T150 339L75 346L99 346L-36 365Z" />
      <path d="M110 384L230 374L160 382L212 382L90 388Z" />
      <path d="M247 368Q338 359 375 344L480 335L358 359L408 357L307 368Z" />
      <path d="M178 413L320 402L276 409L337 408L172 416Z" />
    </g>
    <path v-for="[fill, d] in mountains" :key="fill" :d="d" :fill="fill" />
    <path fill="#37336a" d="M0 447L117 476L194 485L282 480L400 447V491H0Z" />
    <g fill="#343064">
      <use
        v-for="([x, y, h], i) in pines"
        :key="i"
        href="#fir"
        :transform="
          'translate(' + x + ' ' + (y - h) + ') scale(' + h / 41 + ')'
        "
      />
    </g>
    <path fill="url(#water)" d="M0 489H400V840H0Z" />
    <path
      v-for="([x, y, w, o], i) in ripples"
      :key="i"
      :d="'M' + x + ' ' + y + 'h' + w"
      :opacity="o"
      stroke="#ffe7b3"
      stroke-linecap="round"
      stroke-width="1.5"
    />
    <path
      d="M0 460Q55 489 133 500L174 508H0ZM400 450L352 480L294 494H400Z"
      fill="#242254"
    />
    <g fill="#22204e">
      <path
        d="M103 499L108 441H117L124 501Z M104 440L113 430L122 440ZM103 450H122V453H103Z"
      />
      <path d="M107 440H119V450H107Z" fill="#ffdc90" />
      <path
        d="M107 440V450M113 440V450M119 440V450M113 430V426"
        stroke="#302659"
        stroke-width="1.7"
      />
      <path d="M74 500V483L88 471L102 483V500Z" />
      <path fill="#ffcc82" d="M83 485H86V491H83ZM91 485H94V491H91Z" />
      <circle cx="113" cy="445" r="21" fill="url(#halo)" />
    </g>
    <g fill="#141637">
      <path d="M0 536L44 562L64 592L149 629L300 634L400 516V840H0Z" />
      <use
        v-for="(x, i) in [
          -8, 13, 33, 54, 69, 80, 93, 108, 282, 295, 309, 325, 339, 359, 377,
          396, 410,
        ]"
        :key="x"
        href="#fir"
        :transform="
          'translate(' +
          x +
          ' ' +
          (641 - Math.abs(195 - x) * 0.28) +
          ') scale(' +
          (1 + (Math.abs(x - 196) - 70) * 0.016 + Math.sin(i * 5) * 0.55) +
          ') translate(0 -37)'
        "
      />
    </g>
    <path d="M0 620Q70 593 207 649Q315 606 400 599V840H0Z" fill="#10132d" />
  </svg>
</template>
