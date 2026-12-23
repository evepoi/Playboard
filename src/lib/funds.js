// Integer won, stored as strings to keep precision over long-running games.
export const INITIAL_CAPITAL = '300000000'
export const createFunds = (balance = INITIAL_CAPITAL) => ({balance: String(BigInt(balance)), income:'0', expense:'0'})
export const canPay = (funds, amount) => BigInt(amount) >= 0n && BigInt(funds.balance) >= BigInt(amount)
export function debit(funds, amount) {
  const n = BigInt(amount)
  if (!canPay(funds,n)) throw Error('보유 자금이 부족합니다.')
  funds.balance = String(BigInt(funds.balance)-n)
  funds.expense = String(BigInt(funds.expense)+n)
}
export function credit(funds, amount) {
  const n = BigInt(amount)
  if(n<0n) throw Error('잘못된 입금액')
  funds.balance = String(BigInt(funds.balance)+n)
  funds.income = String(BigInt(funds.income)+n)
}
export const won = amount => BigInt(amount).toLocaleString('ko-KR')+'원'
