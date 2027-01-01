import {readFile,writeFile} from 'node:fs/promises'
const REPO='DTS-NewGRF/DTS_World',PATH='src/data/dts-graphics.json'
const vehiclePath=/^src\/(locomotive|metro|wagon)\//
export function buildDtsCatalog(previous,revision,tree,templateSource){
 if(!/^[a-f0-9]{40}$/.test(revision)||tree.truncated||!Array.isArray(tree.tree)||!templateSource.includes('template DTS_temp('))throw Error('Invalid DTS source snapshot')
 const entries=tree.tree.filter(x=>x.type==='blob'&&vehiclePath.test(x.path)&&/\.png$/i.test(x.path)).map(x=>({path:x.path,bytes:x.size})).sort((a,b)=>a.path.localeCompare(b.path))
 const graphicScripts=tree.tree.filter(x=>x.type==='blob'&&vehiclePath.test(x.path)&&/_graphic\.pnml$/i.test(x.path)).map(x=>x.path).sort((a,b)=>a.localeCompare(b))
 if(!entries.length||!graphicScripts.length)throw Error('DTS graphic catalog is empty')
 return {...previous,revision,entries,graphicScripts,templateSource}
}
async function api(path){
 const r=await fetch('https://api.github.com/repos/'+REPO+path,{headers:{Accept:'application/vnd.github+json',...(process.env.GH_TOKEN?{Authorization:'Bearer '+process.env.GH_TOKEN}:{})}})
 if(!r.ok)throw Error('DTS GitHub API '+r.status)
 return r.json()
}
async function run(){
 const previous=JSON.parse(await readFile(PATH,'utf8')),head=await api('/commits/main')
 let changed=false
 if(head.sha!==previous.revision){
  const tree=await api('/git/trees/'+head.sha+'?recursive=1')
  const response=await fetch('https://raw.githubusercontent.com/'+REPO+'/'+head.sha+'/src/template/trains.pnml')
  if(!response.ok)throw Error('DTS template unavailable')
  const next=buildDtsCatalog(previous,head.sha,tree,await response.text())
  await writeFile(PATH,JSON.stringify(next,null,2)+'\n');changed=true
 }
 if(process.env.GITHUB_OUTPUT)await writeFile(process.env.GITHUB_OUTPUT,'changed='+changed+'\n',{flag:'a'})
 console.log('DTS source '+head.sha+'; catalog changed: '+changed)
}
if(process.argv[1]?.endsWith('refresh-dts-catalog.mjs'))await run()
