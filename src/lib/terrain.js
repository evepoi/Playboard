export const TERRAIN_TYPES = ['land', 'mountain', 'water']

export function validTerrain(value) {
  return !!value && TERRAIN_TYPES.every(key => Number.isInteger(value[key]) && value[key] >= 0 && value[key] <= 100)
    && TERRAIN_TYPES.reduce((sum, key) => sum + value[key], 0) === 100
}

// Use two random cuts on a 100-point interval. Always return a different
// composition from the previous roll; no map geometry is needed.
export function randomTerrain(previous, random = Math.random) {
  const [a, b] = [Math.floor(random() * 101), Math.floor(random() * 101)].sort((x, y) => x - y)
  const result = {land: a, mountain: b - a, water: 100 - b}
  if (previous && TERRAIN_TYPES.every(key => previous[key] === result[key])) {
    const donor = TERRAIN_TYPES.find(key => result[key] > 0)
    const receiver = TERRAIN_TYPES.find(key => key !== donor)
    result[donor]--
    result[receiver]++
  }
  return result
}

// Editing one share distributes the remainder across the other two,
// retaining their relative proportions and rounding to exactly 100.
export function adjustTerrain(terrain, key, rawValue) {
  if (!validTerrain(terrain) || !TERRAIN_TYPES.includes(key) || rawValue === '' || !Number.isFinite(Number(rawValue))) return terrain
  const share = Math.max(0, Math.min(100, Math.round(Number(rawValue))))
  const [first, second] = TERRAIN_TYPES.filter(type => type !== key)
  const remaining = 100 - share
  const oldTotal = terrain[first] + terrain[second]
  const firstShare = Math.round(remaining * (oldTotal ? terrain[first] / oldTotal : 0.5))
  return {...terrain, [key]: share, [first]: firstShare, [second]: remaining - firstShare}
}
