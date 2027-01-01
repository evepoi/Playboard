// A fixed formation belongs to its primary original image, not the currently
// selected sprite or a similarly named train. Preserve independent drafts.
export function formationFile(record){
 const formation=record?.formation??record
 return formation?.formations?.forward?.vehicles?.[0]?.sourcePath??formation?.formations?.reverse?.vehicles?.[0]?.sourcePath??null
}
export function formationsForFile(records,path){
 if(!path)return []
 return records.filter(record=>formationFile(record)===path).sort((a,b)=>Number(b.savedAt||0)-Number(a.savedAt||0))
}
