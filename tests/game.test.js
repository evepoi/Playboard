import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { story } from '../src/story.js'
import { loadGame, start, advance } from '../src/game.js'
afterEach(() => Reflect.deleteProperty(globalThis, 'localStorage'))
function storage(raw) {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => (key === 'playboard.demo.1' ? raw : null),
      setItem: (key, value) => {
        assert.equal(key, 'playboard.demo.1')
        raw = value
      },
    },
  })
}
test('existing saves survive migration and choices persist', () => {
  storage('{"name":"리온","step":1}')
  const game = loadGame()
  assert.deepEqual(game.save, { name: '리온', step: 1 })
  advance(game, 3)
  assert.equal(loadGame().save.step, 3)
  game.name = '  '
  start(game)
  assert.equal(loadGame().save.step, 3)
  game.name = ' 수아 '
  start(game)
  assert.deepEqual(loadGame().save, { name: '수아', step: 0 })
})
test('invalid saves do not crash the home screen', () => {
  for (const raw of ['{', '{"name":"A","step":900}']) {
    storage(raw)
    assert.equal(loadGame().save, null)
  }
})
test('all choices lead to existing scenes', () => {
  for (const [, ...choices] of story)
    for (const [, next] of choices) assert.ok(story[next])
})
test('storage unavailable still allows play', () => {
  const game = loadGame()
  game.name = '리온'
  start(game)
  advance(game, 2)
  assert.equal(game.save.step, 2)
  assert.equal(game.persist, false)
})
