// Vite's deployed HTML identifies the content-hashed entry script and styles.
export function versionAssets(html,base){
 const origin=new URL(base).origin,urls=new Set();
 for(const match of html.matchAll(/<(script|link)\b[^>]*>/gi)){
  const attr={};for(const a of match[0].matchAll(/([\w-]+)\s*=\s*["']([^"']*)["']/g))attr[a[1].toLowerCase()]=a[2];
  const src=match[1].toLowerCase()==='script'&&attr.type==='module'?attr.src:match[1].toLowerCase()==='link'&&['stylesheet','modulepreload'].includes(attr.rel)?attr.href:null;
  if(!src)continue;
  try{const url=new URL(src,base);if(url.origin===origin)urls.add(url.href)}catch{}
 }
 return [...urls];
}
