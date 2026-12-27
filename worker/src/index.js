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
  const headers={"Cache-Control":"no-store","Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Headers":"Content-Type, Authorization","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Vary":"Origin"};
  const json=(body,status=200)=>Response.json(body,{status,headers});
  if(method==="OPTIONS") return new Response(null,{status:204,headers});
  if(method==="GET" && path==="/api/time") return json({serverTime:Date.now()});
  if(method==="GET" && (path==="/" || path==="/api/health")){
    try{
      await env.DB.prepare("SELECT 1 AS ok").first();
      await env.DB.prepare("SELECT id FROM playboard_users LIMIT 1").first();
      await env.DB.prepare("SELECT token_hash FROM playboard_sessions LIMIT 1").first();
      return json({service:"playboard-api",version:"0.1.0",authVersion:1,database:"ok",serverTime:Date.now()});
    }catch{return json({service:"playboard-api",database:"unavailable"},503);}
  }
  try{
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
