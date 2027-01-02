import {TIME_MODEL,CUTOVER} from './time-model.mjs';
import {propertyOnlySave} from './property-only-save.mjs';
import {sharedMarket,accountState,propertyAction} from './property-account.mjs';
import {starterJobs} from './property-jobs.mjs';
import {normalizeRailFormation,normalizedOwnerEmail,isVerifiedRailOwner,sameFixedFormationBase} from './rail-formation-stage.mjs';
import {normalizeRailOperations} from './rail-operations.mjs';
import {normalizeRailNetworkDraft,RAIL_NETWORK_RECORD,RAIL_NETWORK_ROW_KEY} from './rail-network-stage.mjs';
const CLIENT_ID = "180344237319-401i6hqov75l755mlf2u99bljkr276bb.apps.googleusercontent.com";
const ORIGIN = "https://evepoi.github.io";
const decode = s => Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(s.length/4)*4,"=")), c=>c.charCodeAt(0));
const parse = s => JSON.parse(new TextDecoder().decode(decode(s)));
const hash = async s => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,"0")).join("");
let keys, keysUntil=0;
async function verify(token) {
  if(typeof token!=="string" || token.length>10000) throw Error("invalid");
  const parts=token.split(".");
  if(parts.length!==3) throw Error("invalid");
  const [a,b,c]=parts, h=parse(a), p=parse(b), now=Date.now()/1000;
  if(h.alg!=="RS256" || !h.kid || p.aud!==CLIENT_ID || (p.azp && p.azp!==CLIENT_ID) || !["accounts.google.com","https://accounts.google.com"].includes(p.iss) || typeof p.exp!=="number" || p.exp<=now || typeof p.iat!=="number" || p.iat>now+60 || typeof p.sub!=="string" || !p.sub) throw Error("invalid");
  if(!keys || Date.now()>keysUntil || !keys.some(k=>k.kid===h.kid)){
    const r=await fetch("https://www.googleapis.com/oauth2/v3/certs");
    if(!r.ok) throw Error("keys");
    keys=(await r.json()).keys; keysUntil=Date.now()+300000;
  }
  const jwk=keys.find(k=>k.kid===h.kid);
  if(!jwk) throw Error("invalid");
  const key=await crypto.subtle.importKey("jwk",jwk,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
  if(!await crypto.subtle.verify("RSASSA-PKCS1-v1_5",key,decode(c),new TextEncoder().encode(a+"."+b))) throw Error("invalid");
  return {id:p.sub,name:typeof p.name==="string"?p.name.slice(0,200):"Player",email:p.email,emailVerified:p.email_verified};
}
export default {
 async fetch(request,env){
  const path=new URL(request.url).pathname, method=request.method;
  const headers={"Cache-Control":"no-store","Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Headers":"Content-Type, Authorization, X-Playboard-Device","Access-Control-Allow-Methods":"GET, POST, PUT, DELETE, OPTIONS","Vary":"Origin"};
  const json=(body,status=200)=>Response.json(body,{status,headers});
  if(method==="OPTIONS") return new Response(null,{status:204,headers});
  if(method==="GET" && path==="/api/property/jobs")return json(starterJobs(Date.now()));
  if(method==="GET" && path==="/api/properties"){try{return json(await sharedMarket(env.DB,Date.now()))}catch{return json({error:"market_unavailable"},503)}}
  if(method==="GET" && path==="/api/time") return json({serverTime:Date.now()});
  if(method==="GET" && (path==="/" || path==="/api/health")){
    try{
      await env.DB.prepare("SELECT 1 AS ok").first();
      await env.DB.prepare("SELECT id FROM playboard_users LIMIT 1").first();
      await env.DB.prepare("SELECT token_hash FROM playboard_sessions LIMIT 1").first();
      await env.DB.prepare("SELECT user_id FROM playboard_saves LIMIT 1").first();
      await env.DB.prepare("SELECT save_id FROM rail_formation_staging LIMIT 1").first();
      return json({service:"playboard-api",saveVersion:1,version:"0.1.0",authVersion:1,timeModel:TIME_MODEL,database:"ok",railStaging:1,railNetworkStaging:1,railOwnerConfigured:!!normalizedOwnerEmail(env.PLAYBOARD_OWNER_EMAIL),serverTime:Date.now()});
    }catch{return json({service:"playboard-api",database:"unavailable"},503);}
  }
  try{
    if((path==="/api/property/state"&&method==="GET")||(path==="/api/property/action"&&method==="POST")){
      const token=request.headers.get("Authorization")?.match(/^Bearer ([a-f0-9-]{72})$/)?.[1];
      if(!token)return json({error:"unauthorized"},401);
      const digest=await hash(token),now=Date.now();
      const session=await env.DB.prepare("SELECT user_id FROM playboard_sessions WHERE token_hash=? AND expires_at>?").bind(digest,now).first();
      if(!session)return json({error:"unauthorized"},401);
      if(method==="GET")return json(await accountState(env.DB,session.user_id,now));
      const body=await request.json();
      if(!body||typeof body.action!=="string"||(body.action!=="reset"&&typeof body.id!=="string"))return json({error:"invalid_action"},400);
      return json(await propertyAction(env.DB,session.user_id,null,body.action,body.id,body.price,now,{expectedRank:body.expectedRank,expectedRevision:body.expectedRevision}));
    }
    // Compatibility for cached older clients: control is no longer exclusive.
    if(path==="/api/control" && method==="POST"){
      const token=request.headers.get("Authorization")?.match(/^Bearer ([a-f0-9-]{72})$/)?.[1];
      if(!token)return json({error:"unauthorized"},401);
      const now=Date.now(),session=await env.DB.prepare("SELECT user_id FROM playboard_sessions WHERE token_hash=? AND expires_at>?").bind(await hash(token),now).first();
      if(!session)return json({error:"unauthorized"},401);
      return json({writable:true,expiresAt:now+45000,mode:"shared"});
    }
    if(path==="/api/save" && (method==="GET" || method==="PUT")){
      const token=request.headers.get("Authorization")?.match(/^Bearer ([a-f0-9-]{72})$/)?.[1];
      if(!token) return json({error:"unauthorized"},401);
      const session=await env.DB.prepare("SELECT user_id FROM playboard_sessions WHERE token_hash=? AND expires_at>?").bind(await hash(token),Date.now()).first();
      if(!session) return json({error:"unauthorized"},401);
      const id=session.user_id;
      if(method==="GET"){
        const row=await env.DB.prepare("SELECT payload,revision,updated_at FROM playboard_saves WHERE user_id=?").bind(id).first();
        return json(row?{save:propertyOnlySave(JSON.parse(row.payload),Math.max(CUTOVER,row.updated_at)),revision:row.revision,updatedAt:row.updated_at}:{save:null,revision:0});
      }
      if(Number(request.headers.get("Content-Length"))>262144) return json({error:"too_large"},413);
      const raw=await request.text();
      if(new TextEncoder().encode(raw).length>262144) return json({error:"too_large"},413);
      let body;try{body=JSON.parse(raw)}catch{return json({error:"invalid_json"},400)}
      if(!body || !Number.isSafeInteger(body.revision) || body.revision<0 || !body.save || typeof body.save!=="object" || Array.isArray(body.save)) return json({error:"invalid_save"},400);
      if(body.save.timeModel!==TIME_MODEL)return json({error:'time_model_upgrade_required'},409);
      const now=Date.now(), payload=JSON.stringify(propertyOnlySave(body.save,now));
      const result=body.revision===0
        ?await env.DB.prepare("INSERT INTO playboard_saves(user_id,payload,revision,updated_at) VALUES(?,?,1,?) ON CONFLICT(user_id) DO NOTHING").bind(id,payload,now).run()
        :await env.DB.prepare("UPDATE playboard_saves SET payload=?,revision=revision+1,updated_at=? WHERE user_id=? AND revision=?").bind(payload,now,id,body.revision).run();
      if(result.meta.changes!==1)return json({error:"save_conflict"},409);
      return json({revision:body.revision+1,updatedAt:now});
    }

    if(path==="/api/rail/network"&&(method==="GET"||method==="PUT")){
      const token=request.headers.get("Authorization")?.match(/^Bearer ([a-f0-9-]{72})$/)?.[1];
      if(!token)return json({error:"unauthorized"},401);
      const session=await env.DB.prepare("SELECT user_id,rail_owner_hash FROM playboard_sessions WHERE token_hash=? AND expires_at>?").bind(await hash(token),Date.now()).first();
      if(!session)return json({error:"unauthorized"},401);
      const owner=normalizedOwnerEmail(env.PLAYBOARD_OWNER_EMAIL);
      if(!owner)return json({error:"publisher_not_configured"},503);
      if(session.rail_owner_hash!==await hash("rail-owner:"+owner))return json({error:"publish_owner_required"},403);
      const id=await hash(RAIL_NETWORK_ROW_KEY);
      const last=await env.DB.prepare("SELECT save_id,payload,saved_at,published_at FROM rail_formation_staging WHERE formation_id=? ORDER BY saved_at DESC,save_id DESC LIMIT 1").bind(id).first();
      const response=row=>row?{...JSON.parse(row.payload),savedAt:row.saved_at,publishedAt:row.published_at}:null;
      if(method==="GET")return json({network:response(last)});
      if(Number(request.headers.get("Content-Length"))>1048576)return json({error:"too_large"},413);
      const raw=await request.text();if(new TextEncoder().encode(raw).length>1048576)return json({error:"too_large"},413);
      let input;try{input=JSON.parse(raw)}catch{return json({error:"invalid_json"},400)}
      const network=normalizeRailNetworkDraft(input?.network),expected=input?.expectedSavedAt;
      if(!network||!Number.isSafeInteger(expected)||expected<0)return json({error:"invalid_network"},400);
      const payload=JSON.stringify(network);
      if(last?.payload===payload)return json({network:response(last)});
      if((last?.saved_at??0)!==expected)return json({error:"network_conflict"},409);
      const saveId=crypto.randomUUID(),now=Math.max(Date.now(),(last?.saved_at??0)+1);
      const result=await env.DB.prepare("INSERT INTO rail_formation_staging(save_id,formation_id,user_id,payload,saved_at) SELECT ?,?,?,?,? WHERE COALESCE((SELECT save_id FROM rail_formation_staging WHERE formation_id=? ORDER BY saved_at DESC,save_id DESC LIMIT 1),'')=?").bind(saveId,id,session.user_id,payload,now,id,last?.save_id??'').run();
      if(result.meta.changes!==1)return json({error:"network_conflict"},409);
      return json({network:{...network,savedAt:now,publishedAt:null}},201);
    }
    if(path==="/api/rail/formations"&&(method==="GET"||method==="POST"||method==="DELETE")){
      const token=request.headers.get("Authorization")?.match(/^Bearer ([a-f0-9-]{72})$/)?.[1];
      if(!token)return json({error:"unauthorized"},401);
      const session=await env.DB.prepare("SELECT user_id,rail_owner_hash FROM playboard_sessions WHERE token_hash=? AND expires_at>?").bind(await hash(token),Date.now()).first();
      if(!session)return json({error:"unauthorized"},401);
      const owner=normalizedOwnerEmail(env.PLAYBOARD_OWNER_EMAIL);
      if(!owner)return json({error:"publisher_not_configured"},503);
      if(session.rail_owner_hash!==await hash("rail-owner:"+owner))return json({error:"publish_owner_required"},403);
      if(method==="GET"){
        const result=await env.DB.prepare("SELECT save_id,formation_id,payload,saved_at,published_at FROM (SELECT *,ROW_NUMBER() OVER(PARTITION BY formation_id ORDER BY saved_at DESC,save_id DESC) AS ordering FROM rail_formation_staging WHERE user_id=?) WHERE ordering=1 ORDER BY saved_at DESC").bind(session.user_id).all();
        const rows=result.results.map(row=>({...row,data:JSON.parse(row.payload)})),config=rows.find(row=>row.data.recordType==='rail-operations');
        return json({operations:config?{...config.data,savedAt:config.saved_at,publishedAt:config.published_at}:null,formations:rows.filter(row=>row.data.recordType!=='rail-operations'&&row.data.recordType!==RAIL_NETWORK_RECORD).map(row=>({saveId:row.save_id,formationId:row.formation_id,formation:row.data.deleted===true?null:row.data,deleted:row.data.deleted===true,savedAt:row.saved_at,publishedAt:row.published_at}))});
      }
      if(Number(request.headers.get("Content-Length"))>262144)return json({error:"too_large"},413);
      const raw=await request.text();if(new TextEncoder().encode(raw).length>262144)return json({error:"too_large"},413);
      let input;try{input=JSON.parse(raw)}catch{return json({error:"invalid_json"},400)}
      if(method==="DELETE"){
        const id=input?.formationId,expected=input?.savedAt;
        if(typeof id!=="string"||!/^[a-f0-9]{64}$/.test(id)||!Number.isSafeInteger(expected)||expected<=0)return json({error:"invalid_formation"},400);
        const last=await env.DB.prepare("SELECT save_id,payload,saved_at,published_at FROM rail_formation_staging WHERE formation_id=? AND user_id=? ORDER BY saved_at DESC,save_id DESC LIMIT 1").bind(id,session.user_id).first();
        if(!last||['rail-operations',RAIL_NETWORK_RECORD].includes(JSON.parse(last.payload).recordType))return json({error:"formation_not_found"},404);
        if(JSON.parse(last.payload).deleted===true)return json({formationId:id,deleted:true,savedAt:last.saved_at});
        if(last.saved_at!==expected)return json({error:"formation_conflict"},409);
        const saveId=crypto.randomUUID(),now=Math.max(Date.now(),last.saved_at+1);
        const result=await env.DB.prepare("INSERT INTO rail_formation_staging(save_id,formation_id,user_id,payload,saved_at) SELECT ?,?,?,?,? WHERE (SELECT save_id FROM rail_formation_staging WHERE formation_id=? AND user_id=? ORDER BY saved_at DESC,save_id DESC LIMIT 1)=?").bind(saveId,id,session.user_id,JSON.stringify({deleted:true}),now,id,session.user_id,last.save_id).run();
        if(result.meta.changes!==1)return json({error:"formation_conflict"},409);
        return json({formationId:id,deleted:true,savedAt:now},201);
      }
      if(input?.recordType==='rail-operations'){
        const config=normalizeRailOperations(input),expected=input.expectedSavedAt;
        if(!config||!Number.isSafeInteger(expected)||expected<0)return json({error:'invalid_operations'},400);
        const id=await hash('rail-operations:'+session.user_id),payload=JSON.stringify(config);
        const last=await env.DB.prepare("SELECT save_id,payload,saved_at,published_at FROM rail_formation_staging WHERE formation_id=? AND user_id=? ORDER BY saved_at DESC,save_id DESC LIMIT 1").bind(id,session.user_id).first();
        if(last?.payload===payload)return json({operations:{...config,savedAt:last.saved_at,publishedAt:last.published_at}});
        if((last?.saved_at??0)!==expected)return json({error:'formation_conflict'},409);
        const saveId=crypto.randomUUID(),now=Math.max(Date.now(),(last?.saved_at??0)+1);
        const result=await env.DB.prepare("INSERT INTO rail_formation_staging(save_id,formation_id,user_id,payload,saved_at) SELECT ?,?,?,?,? WHERE COALESCE((SELECT save_id FROM rail_formation_staging WHERE formation_id=? AND user_id=? ORDER BY saved_at DESC,save_id DESC LIMIT 1),'')=?").bind(saveId,id,session.user_id,payload,now,id,session.user_id,last?.save_id??'').run();
        if(result.meta.changes!==1)return json({error:'formation_conflict'},409);
        return json({operations:{...config,savedAt:now,publishedAt:null}},201);
      }
      const formation=normalizeRailFormation(input);if(!formation)return json({error:"invalid_formation"},400);
      const formationId=await hash((formation.formationMode==="free"?"rail-free-formation:":"rail-formation:")+session.user_id+":"+formation.name.normalize("NFKC").toLowerCase()),payload=JSON.stringify(formation);
      const last=await env.DB.prepare("SELECT save_id,payload,saved_at,published_at FROM rail_formation_staging WHERE formation_id=? AND user_id=? ORDER BY saved_at DESC,save_id DESC LIMIT 1").bind(formationId,session.user_id).first();
      if(last&&!sameFixedFormationBase(JSON.parse(last.payload),formation))return json({error:'formation_parent_exists'},409);
      if(last?.payload===payload)return json({formationId,saveId:last.save_id,savedAt:last.saved_at,publishedAt:last.published_at,unchanged:true});
      const saveId=crypto.randomUUID(),now=Math.max(Date.now(),(last?.saved_at??0)+1);
      await env.DB.prepare("INSERT INTO rail_formation_staging(save_id,formation_id,user_id,payload,saved_at) VALUES(?,?,?,?,?)").bind(saveId,formationId,session.user_id,payload,now).run();
      return json({formationId,saveId,savedAt:now,publishedAt:null},201);
    }
    if(method==="POST" && path==="/api/auth/google"){
      let user;
      try{user=await verify((await request.json()).credential);}catch{return json({error:"invalid_google_credential"},401);}
      const now=Date.now(), expiresAt=now+86400000;
      const token=crypto.randomUUID()+crypto.randomUUID();
      const railOwnerHash=isVerifiedRailOwner(user.email,user.emailVerified,env.PLAYBOARD_OWNER_EMAIL)?await hash("rail-owner:"+normalizedOwnerEmail(env.PLAYBOARD_OWNER_EMAIL)):null;
      await env.DB.batch([
        env.DB.prepare("INSERT INTO playboard_users(id,name,created_at) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name").bind(user.id,user.name,now),
        env.DB.prepare("DELETE FROM playboard_sessions WHERE expires_at<=?").bind(now),
        env.DB.prepare("INSERT INTO playboard_sessions(token_hash,user_id,expires_at,rail_owner_hash) VALUES(?,?,?,?)").bind(await hash(token),user.id,expiresAt,railOwnerHash)
      ]);
      return json({user:{id:user.id,name:user.name},token,expiresAt});
    }
    if((method==="GET" && path==="/api/auth/me") || (method==="POST" && path==="/api/auth/logout")){
      const token=request.headers.get("Authorization")?.match(/^Bearer ([a-f0-9-]{72})$/)?.[1];
      if(!token) return json({error:"unauthorized"},401);
      const digest=await hash(token);
      if(method==="POST"){await env.DB.prepare("DELETE FROM playboard_sessions WHERE token_hash=?").bind(digest).run();return json({ok:true});}
      const user=await env.DB.prepare("SELECT u.id,u.name FROM playboard_sessions s JOIN playboard_users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?").bind(digest,Date.now()).first();
      return user?json({user}):json({error:"unauthorized"},401);
    }
    return json({error:"not_found"},404);
  }catch{return json({error:"server_error"},500);}
 }
};
