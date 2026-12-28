import {TIME_MODEL,CUTOVER,normalizeSave} from './time-model.mjs';
import {randomOfferTons,MAX_LOAD_TONS,randomNpcSchedule} from './transport-quantity.mjs';
const catalog=[
 ['농업','농산물',120,480,60000],['축산','사료',120,480,65000],['수산','냉동수산물',120,600,90000],['식품','식자재',30,180,50000],['유통','생활용품',60,300,50000],['택배','소화물',60,360,50000],['건설','철근',120,480,80000],['제조','산업 원자재',180,720,80000],['자동차','완성차',240,720,90000],['전자','전자부품',60,480,75000],['에너지','연료',180,720,100000],['의료','의약품',60,360,90000],['환경','재활용품',60,480,60000],['중공업','산업기계',360,1440,100000],['중공업','대형 중장비',720,2880,150000],['이사','가구',120,480,70000],['식품','냉동식품',120,600,90000]]

function missionBatch(){
 const randomMinutes=(min,max)=>min+Math.floor(Math.random()*(max-min+1));
 return Array.from({length:256},()=>{
 const [field,name,min,max,rate]=catalog[Math.floor(Math.random()*catalog.length)];
 const rarity=Math.random();
 const minutes=rarity<0.001?randomMinutes(31*144,90*144)*10:rarity<0.02?randomMinutes(8*144,30*144)*10:rarity<0.10?randomMinutes(3*144,7*144)*10:min+Math.floor(Math.random()*((max-min)/10+1))*10;
 const total=Math.round(minutes*rate/60/100)*100;
 return {field,name,minutes,total,quantityTons:randomOfferTons(),...randomNpcSchedule(),profit:Math.round(total/5),lifetime:randomMinutes(60,360),interval:randomMinutes(10,30)};
 });
}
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
  return {id:p.sub,name:typeof p.name==="string"?p.name.slice(0,200):"Player"};
}
export default {
 async fetch(request,env){
  const path=new URL(request.url).pathname, method=request.method;
  const headers={"Cache-Control":"no-store","Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Headers":"Content-Type, Authorization, X-Playboard-Device","Access-Control-Allow-Methods":"GET, POST, PUT, OPTIONS","Vary":"Origin"};
  const json=(body,status=200)=>Response.json(body,{status,headers});
  if(method==="OPTIONS") return new Response(null,{status:204,headers});
  if(method==="GET" && path==="/api/missions") return json({missions:missionBatch(),maxLoadTons:MAX_LOAD_TONS,serverTime:Date.now()});
  if(method==="GET" && path==="/api/time") return json({serverTime:Date.now()});
  if(method==="GET" && (path==="/" || path==="/api/health")){
    try{
      await env.DB.prepare("SELECT 1 AS ok").first();
      await env.DB.prepare("SELECT id FROM playboard_users LIMIT 1").first();
      await env.DB.prepare("SELECT token_hash FROM playboard_sessions LIMIT 1").first();
      await env.DB.prepare("SELECT user_id FROM playboard_saves LIMIT 1").first();
      return json({service:"playboard-api",saveVersion:1,version:"0.1.0",authVersion:1,timeModel:TIME_MODEL,database:"ok",serverTime:Date.now()});
    }catch{return json({service:"playboard-api",database:"unavailable"},503);}
  }
  try{
    if(path==="/api/control" && method==="POST"){
      const token=request.headers.get("Authorization")?.match(/^Bearer ([a-f0-9-]{72})$/)?.[1];
      const device=request.headers.get("X-Playboard-Device");
      if(!token||!device||!/^[a-f0-9-]{36}$/.test(device))return json({error:"unauthorized"},401);
      const digest=await hash(token),holder=await hash(digest+device),now=Date.now();
      const takeover=new URL(request.url).searchParams.get("takeover")==="1";
      const session=await env.DB.prepare("SELECT user_id FROM playboard_sessions WHERE token_hash=? AND expires_at>?").bind(digest,now).first();
      if(!session)return json({error:"unauthorized"},401);
      await env.DB.prepare("INSERT INTO playboard_control(user_id,holder,expires_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET holder=excluded.holder,expires_at=excluded.expires_at WHERE playboard_control.expires_at<=? OR playboard_control.holder=excluded.holder OR ?=1").bind(session.user_id,holder,now+45000,now,takeover?1:0).run();
      const row=await env.DB.prepare("SELECT holder,expires_at FROM playboard_control WHERE user_id=?").bind(session.user_id).first();
      return json({writable:row.holder===holder,expiresAt:row.expires_at});
    }
    if(path==="/api/save" && (method==="GET" || method==="PUT")){
      const token=request.headers.get("Authorization")?.match(/^Bearer ([a-f0-9-]{72})$/)?.[1];
      if(!token) return json({error:"unauthorized"},401);
      const session=await env.DB.prepare("SELECT user_id FROM playboard_sessions WHERE token_hash=? AND expires_at>?").bind(await hash(token),Date.now()).first();
      if(!session) return json({error:"unauthorized"},401);
      const id=session.user_id;
      if(method==="GET"){
        const row=await env.DB.prepare("SELECT payload,revision,updated_at FROM playboard_saves WHERE user_id=?").bind(id).first();
        return json(row?{save:normalizeSave(JSON.parse(row.payload),Math.max(CUTOVER,row.updated_at)),revision:row.revision,updatedAt:row.updated_at}:{save:null,revision:0});
      }
      const device=request.headers.get("X-Playboard-Device");
      if(!device||!/^[a-f0-9-]{36}$/.test(device))return json({error:"read_only"},423);
      const holder=await hash(await hash(token)+device);
      if(Number(request.headers.get("Content-Length"))>262144) return json({error:"too_large"},413);
      const raw=await request.text();
      if(new TextEncoder().encode(raw).length>262144) return json({error:"too_large"},413);
      let body;try{body=JSON.parse(raw)}catch{return json({error:"invalid_json"},400)}
      if(!body || !Number.isSafeInteger(body.revision) || body.revision<0 || !body.save || typeof body.save!=="object" || Array.isArray(body.save)) return json({error:"invalid_save"},400);
      if(body.save.timeModel!==TIME_MODEL)return json({error:'time_model_upgrade_required'},409);
      const now=Date.now(), payload=JSON.stringify(normalizeSave(body.save,now));
      const result=body.revision===0
        ?await env.DB.prepare("INSERT INTO playboard_saves(user_id,payload,revision,updated_at) SELECT ?,?,1,? WHERE EXISTS(SELECT 1 FROM playboard_control WHERE user_id=? AND holder=? AND expires_at>?) ON CONFLICT(user_id) DO NOTHING").bind(id,payload,now,id,holder,now).run()
        :await env.DB.prepare("UPDATE playboard_saves SET payload=?,revision=revision+1,updated_at=? WHERE user_id=? AND revision=? AND EXISTS(SELECT 1 FROM playboard_control WHERE user_id=? AND holder=? AND expires_at>?)").bind(payload,now,id,body.revision,id,holder,now).run();
      if(result.meta.changes!==1){const lease=await env.DB.prepare("SELECT holder FROM playboard_control WHERE user_id=? AND expires_at>?").bind(id,Date.now()).first();return lease?.holder===holder?json({error:"save_conflict"},409):json({error:"read_only"},423);}
      return json({revision:body.revision+1,updatedAt:now});
    }
    if(method==="POST" && path==="/api/auth/google"){
      let user;
      try{user=await verify((await request.json()).credential);}catch{return json({error:"invalid_google_credential"},401);}
      const now=Date.now(), expiresAt=now+86400000;
      const token=crypto.randomUUID()+crypto.randomUUID();
      await env.DB.batch([
        env.DB.prepare("INSERT INTO playboard_users(id,name,created_at) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name").bind(user.id,user.name,now),
        env.DB.prepare("DELETE FROM playboard_sessions WHERE expires_at<=?").bind(now),
        env.DB.prepare("INSERT INTO playboard_sessions(token_hash,user_id,expires_at) VALUES(?,?,?)").bind(await hash(token),user.id,expiresAt)
      ]);
      return json({user,token,expiresAt});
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
