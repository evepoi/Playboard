// Curated contemporary Korean names; a candidate is never selected automatically.
export const SUR_NAMES=['김','이','박','최','정','강','조','윤','장','임','한','오','서','신','권','황','안','송','전','홍','고','문','양','손','배','백','허','유','남','심','노','하','곽','성','차','주','우','민','진']
export const GENDER_OPTIONS=['female','male','any']
const FEMALE=['서연','지우','하은','민서','수아','유나','지윤','서윤','수빈','유진','지민','예린','다은','채원','예원','가은','아린','소윤','나연','하린','수연','예지','유정','주희','혜진','지은','채린','윤서','은서','소연','다연','지원','하영','혜원','연우','지현','아영','서현','지수','민지','은지','유림','가영','서아','예은','하윤','소정','지아']
const MALE=['민준','서준','도윤','시우','주원','하준','지호','준우','지훈','현우','건우','현준','민재','지환','태현','성민','재현','도현','정우','수현','우진','승현','동현','준혁','태준','민혁','선우','시윤','은우','지한','윤재','태민','재민','준영','현수','주혁','성준','지성','수호','지완','유준','동욱','승우','민수','준호','현석','정민','성현']
const givenNames=gender=>gender==='female'?FEMALE:gender==='male'?MALE:[...new Set([...FEMALE,...MALE])]
export function generateNpcNames({gender='any',surname='',count=6,exclude=[]}={},random=Math.random){
 if(!GENDER_OPTIONS.includes(gender))throw new Error('invalid gender')
 if(surname&&!SUR_NAMES.includes(surname))throw new Error('invalid surname')
 if(!Number.isSafeInteger(count)||count<1||count>20)throw new Error('invalid count')
 const skip=new Set(exclude)
 const pool=(surname?[surname]:SUR_NAMES).flatMap(s=>givenNames(gender).map(n=>s+n)).filter(n=>!skip.has(n))
 // In the unlikely event all names were excluded, renew the available pool.
 if(pool.length<count)return generateNpcNames({gender,surname,count},random)
 for(let i=0;i<count;i++){
  const j=i+Math.floor(random()*(pool.length-i))
  ;[pool[i],pool[j]]=[pool[j],pool[i]]
 }
 return pool.slice(0,count)
}
