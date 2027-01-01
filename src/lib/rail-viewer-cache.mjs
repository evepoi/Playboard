// Tab-memory only. Keep the stage across a hot application replacement, not
// across accounts or browsers. No simulation data is written to the Worker.
const key='__playboardRailViewerCache'
function entries(){return window[key]??=(new Map())}
function entry(owner){if(!owner)return null;const all=entries();if(!all.has(owner))all.set(owner,{});return all.get(owner)}
export function cachedViewerFleet(owner){return entry(owner)?.fleet??[]}
export function rememberViewerFleet(owner,fleet){const state=entry(owner);if(state)state.fleet=fleet}
export function cachedViewerRecords(owner){return entry(owner)?.records??null}
export function rememberViewerRecords(owner,records){const state=entry(owner);if(state)state.records=records}
export function clearViewerCache(owner){if(owner)entries().delete(owner)}
export function readTrafficSnapshot(owner){const state=entry(owner);return state?.capture?.()??state?.snapshot??null}
export function registerTrafficSnapshot(owner,capture){
 const state=entry(owner)
 if(!state)return ()=>{}
 state.capture=capture
 return ()=>{if(state.capture===capture){state.snapshot=capture();delete state.capture}}
}
