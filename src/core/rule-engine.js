// PLAYBOARD 2.0: shared eligibility rule. No engine-specific logic or storage writes.
// Modules own their own data and provide conditions; this core only evaluates them.
export const RULE_VERSION = 1
const OPS = new Set(['eq','ne','gt','gte','lt','lte','in','contains'])
const get = (state,path) => path.split('.').reduce((v,k) => v != null && Object.prototype.hasOwnProperty.call(Object(v),k) ? v[k] : undefined,state)
export function evaluateCondition(condition,state) {
  if (!condition || typeof condition !== 'object' || Array.isArray(condition)) return false
  if (Array.isArray(condition.all)) return condition.all.every(c=>evaluateCondition(c,state))
  if (Array.isArray(condition.any)) return condition.any.some(c=>evaluateCondition(c,state))
  if (condition.not) return !evaluateCondition(condition.not,state)
  const {path,op='eq',value}=condition
  if (typeof path!=='string' || !/^[a-zA-Z_][\w]*(\.[a-zA-Z_][\w]*)*$/.test(path) || !OPS.has(op)) return false
  const actual=get(state,path)
  if (actual===undefined) return false
  switch(op) {
    case 'eq': return actual===value
    case 'ne': return actual!==value
    case 'gt': return typeof actual==='number' && typeof value==='number' && actual>value
    case 'gte': return typeof actual==='number' && typeof value==='number' && actual>=value
    case 'lt': return typeof actual==='number' && typeof value==='number' && actual<value
    case 'lte': return typeof actual==='number' && typeof value==='number' && actual<=value
    case 'in': return Array.isArray(value) && value.includes(actual)
    case 'contains': return Array.isArray(actual) && actual.includes(value)
  }
  return false
}
export function eligibleRules(rules,state) {
  return rules.filter(rule=>rule && typeof rule.id==='string' && evaluateCondition(rule.when,state))
}
