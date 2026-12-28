import {freshEstate,propertyMarket,buyProperty,renovate,upgradeProperty,gradeFor,toggleRent,listProperty,cancelSale,settleEstate,purchasePlayerListing} from './property-market.mjs';
import {learnSkill,skillRank} from './property-skills.mjs';
import {acceptJob} from './property-jobs.mjs';
const encode=JSON.stringify;
const decode=JSON.parse;
const statement=(db,sql,args=[])=>args.length?db.prepare(sql).bind(...args):db.prepare(sql);
const first=(db,sql,args=[])=>statement(db,sql,args).first();
const rows=async(db,sql,args=[])=>(await statement(db,sql,args).all()).results;
const accountGuard=(id,revision)=>({sql:'EXISTS (SELECT 1 FROM property_accounts WHERE user_id=? AND revision=?)',args:[id,revision]});
const listingGuard=(id,status)=>({sql:'EXISTS (SELECT 1 FROM property_listings WHERE id=? AND status=?)',args:[id,status]});
const openGuard=(id,at)=>({sql:"EXISTS (SELECT 1 FROM property_listings WHERE id=? AND status='open' AND close_at>?)",args:[id,at]});
async function atomic(db,guards,updates){
 // A CHECK violation aborts the entire D1 batch; no partial debit, ownership or listing change.
 const gate=statement(db,'INSERT INTO property_transaction_guard(ok) VALUES (CASE WHEN '+guards.map(g=>'('+g.sql+')').join(' AND ')+' THEN 1 ELSE 0 END)',guards.flatMap(g=>g.args));
 try{await db.batch([gate,...updates,statement(db,'DELETE FROM property_transaction_guard WHERE ok=1')]);return true}
 catch(e){if(String(e?.message??e).includes('CHECK constraint failed'))return false;throw e}
}
function updateState(db,id,revision,state){
 return statement(db,'UPDATE property_accounts SET state=?, revision=revision+1 WHERE user_id=? AND revision=?',[encode(state),id,revision]);
}
async function readAccount(db,id){
 let row=await first(db,'SELECT state,revision FROM property_accounts WHERE user_id=?',[id]);
 if(!row){
  const old=await first(db,'SELECT payload FROM playboard_saves WHERE user_id=?',[id]);
  let state=freshEstate();
  if(old){try{const candidate=decode(old.payload).propertyGame;if(candidate&&Array.isArray(candidate.owned)&&Number.isFinite(candidate.cash))state=candidate}catch{}}
  await statement(db,'INSERT OR IGNORE INTO property_accounts(user_id,state,revision) VALUES(?,?,0)',[id,encode(state)]).run();
  row=await first(db,'SELECT state,revision FROM property_accounts WHERE user_id=?',[id]);
 }
 return {state:decode(row.state),revision:row.revision};
}
function listingData(row){
 return {...decode(row.property),id:row.id,asking:row.asking,npcAt:row.close_at,listedAt:row.listed_at,source:'player'};
}
export async function sharedMarket(db,at){
 const market=propertyMarket(at);
 const playerRows=await rows(db,"SELECT id,property,asking,close_at,listed_at FROM property_listings WHERE status='open' AND close_at>? ORDER BY listed_at DESC,id LIMIT 100",[at]);
 const taken=new Set((await rows(db,"SELECT id FROM property_listings WHERE seller='npc' AND status='sold' AND close_at>?",[at])).map(x=>x.id));
 return {...market,listings:[...market.listings.filter(p=>!taken.has(p.id)),...playerRows.map(listingData)]};
}
export async function accountState(db,id,at){
 for(let i=0;i<4;i++){
  const {state,revision}=await readAccount(db,id);
  const sales=state.owned.filter(p=>p.sale?.id);
  const guards=[accountGuard(id,revision)],updates=[];let repaired=false;
  for(const p of sales){
   const row=await first(db,'SELECT status,closed_at,close_at FROM property_listings WHERE id=? AND seller=?',[p.sale.id,id]);
   if(!row){p.sale=null;repaired=true;continue}
   guards.push(listingGuard(p.sale.id,row.status));
   if(row.status==='sold'||row.status==='npc')p.sale.closeAt=row.closed_at??row.close_at;
   else if(row.status==='open'&&row.close_at<=at){
    p.sale.closeAt=row.close_at;
    updates.push(statement(db,"UPDATE property_listings SET status='npc',closed_at=close_at WHERE id=?",[p.sale.id]));
   }else if(row.status==='cancelled'){p.sale=null;repaired=true}
  }
  const changed=settleEstate(state,at);
  if(!changed&&!repaired&&!updates.length)return {state,revision};
  if(await atomic(db,guards,[...updates,updateState(db,id,revision,state)]))return {state,revision:revision+1};
 }
 throw Error('property_busy');
}
export async function propertyAction(db,id,unusedDevice,action,assetId,price,at,options={}){
 for(let i=0;i<4;i++){
  const {state,revision}=await accountState(db,id,at);
  const guards=[accountGuard(id,revision)],updates=[];
  let ok=false;
  if(action==='buy'){
   if(typeof assetId==='string'&&assetId.startsWith('sale-')){
    const row=await first(db,"SELECT id,seller,property,asking,close_at,listed_at FROM property_listings WHERE id=? AND status='open' AND close_at>?",[assetId,at]);
    if(row&&row.seller!==id&&purchasePlayerListing(state,listingData(row),at)){
     guards.push(openGuard(row.id,at));
     updates.push(statement(db,"UPDATE property_listings SET status='sold',closed_at=?,buyer=? WHERE id=?",[at,id,row.id]));ok=true;
    }
   }else{
    const p=propertyMarket(at).listings.find(x=>x.id===assetId);
    if(p&&!await first(db,'SELECT id FROM property_listings WHERE id=?',[assetId])&&buyProperty(state,assetId,at)){
     guards.push({sql:'NOT EXISTS (SELECT 1 FROM property_listings WHERE id=?)',args:[assetId]});
     updates.push(statement(db,"INSERT INTO property_listings(id,seller,property,asking,listed_at,close_at,status,closed_at,buyer) VALUES(?,'npc',?,?,?,?,'sold',?,?)",[assetId,encode(p),p.asking,p.listedAt,p.npcAt,at,id]));ok=true;
    }
   }
  }else if(action==='learn')ok=(options.expectedRank===undefined||options.expectedRank===skillRank(state,assetId))&&learnSkill(state,assetId);
  else if(action==='job')ok=acceptJob(state,assetId,at);
  else if(action==='list'){
   const p=state.owned.find(x=>x.id===assetId),saleId='sale-'+crypto.randomUUID();
   if(p&&listProperty(state,assetId,price,at,saleId)){
    const {region,type,area,condition,appraisal,renovationCost,improvedValue,renovationMinutes}=p;
    updates.push(statement(db,"INSERT INTO property_listings(id,seller,property,asking,listed_at,close_at,status) VALUES(?,?,?,?,?,?,'open')",[saleId,id,encode({region,type,area,condition,grade:gradeFor(p),location:p.location??3,demand:p.demand??3,appraisal,renovationCost,improvedValue,renovationMinutes}),price,at,p.sale.closeAt]));ok=true;
   }
  }else if(action==='cancel'){
   const p=state.owned.find(x=>x.id===assetId),saleId=p?.sale?.id;
   if(saleId&&cancelSale(state,assetId,at)){
    guards.push(openGuard(saleId,at));updates.push(statement(db,"UPDATE property_listings SET status='cancelled',closed_at=? WHERE id=?",[at,saleId]));ok=true;
   }
  }else if(action==='renovate'||action==='repair')ok=renovate(state,assetId,at);
  else if(action==='upgrade')ok=upgradeProperty(state,assetId,at);
  else if(action==='rentStart'||action==='rentStop'){
   const p=state.owned.find(x=>x.id===assetId);
   if(p&&!p.sale&&((action==='rentStart')===(p.rentSince===null)))ok=toggleRent(state,assetId,at);
  }else if(action==='reset'&&!state.owned.some(p=>p.sale)&&(options.expectedRevision===undefined||options.expectedRevision===revision)){
   Object.assign(state,freshEstate(),{lastSale:null});ok=true;
  }
  if(!ok)return {ok:false,state,revision};
  // A pending listing may be bought on another device while this action runs.
  for(const p of state.owned)if(p.sale&&!(action==='list'&&p.id===assetId))guards.push(openGuard(p.sale.id,at));
  if(await atomic(db,guards,[...updates,updateState(db,id,revision,state)]))return {ok:true,state,revision:revision+1};
 }
 return {ok:false,...await accountState(db,id,at)};
}
