<script setup>
import { reactive } from 'vue'
import HomeScreen from './components/HomeScreen.vue'
import NameForm from './components/NameForm.vue'
import StoryPanel from './components/StoryPanel.vue'
import { loadGame, start, advance } from './game.js'
import { watchUpdates } from './updates.js'

const game = reactive(loadGame())
watchUpdates(game)
function newGame() {
  game.name = ''
  game.page = 'new'
}
</script>
<template>
  <HomeScreen
    v-if="game.page === 'home'"
    :saved="!!game.save"
    @start="newGame"
    @resume="game.page = 'story'"
  />
  <template v-else>
    <header>
      <button @click="game.page = 'home'" aria-label="홈으로">
        <svg viewBox="0 0 24 24"><path d="M5 5l14 14M5 19L19 5" /></svg>
      </button>
    </header>
    <section class="panel" :key="game.page">
      <NameForm
        v-if="game.page === 'new'"
        v-model="game.name"
        :saved="!!game.save"
        @start="start(game)"
      />
      <StoryPanel
        v-else
        :save="game.save"
        :persist="game.persist"
        @advance="advance(game, $event)"
      />
    </section>
  </template>
</template>
