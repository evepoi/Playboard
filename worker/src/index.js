export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    const headers = {"Cache-Control":"no-store","Access-Control-Allow-Origin":"*"};
    const json = (body,status=200) => Response.json(body,{status,headers});
    if (request.method !== "GET") return json({error:"method_not_allowed"},405);
    if (path === "/api/time") return json({serverTime:Date.now()});
    if (path === "/" || path === "/api/health") {
      try {
        await env.DB.prepare("SELECT 1 AS ok").first();
        return json({service:"playboard-api",version:"0.1.0",database:"ok",serverTime:Date.now()});
      } catch {
        return json({service:"playboard-api",database:"unavailable"},503);
      }
    }
    return json({error:"not_found"},404);
  }
};
