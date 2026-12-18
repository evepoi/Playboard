import { story } from './story.js'
export const saveKey = 'playboard.demo.1'
export function loadGame() {
  const state = { page: 'home', name: '', save: null, persist: true }
  try {
    const value = JSON.parse(localStorage.getItem(saveKey))
    if (
      value &&
      typeof value.name === 'string' &&
      Number.isInteger(value.step) &&
      story[value.step]
    )
      state.save = value
  } catch {
    state.persist = false
  }
  return state
}
export function advance(state, step) {
  if (!state.save || !Number.isInteger(step) || !story[step]) return
  state.save.step = step
  try {
    localStorage.setItem(saveKey, JSON.stringify(state.save))
    state.persist = true
  } catch {
    state.persist = false
  }
}
export function start(state) {
  const name = state.name.trim()
  if (!name) return
  state.save = { name, step: 0 }
  state.page = 'story'
  advance(state, 0)
}
