let pendingRequests=0,pendingSave=false;
export function beginProtectedRequest(){
 pendingRequests++;let finished=false;
 return ()=>{if(!finished){finished=true;pendingRequests=Math.max(0,pendingRequests-1)}};
}
export function setPendingSave(value){pendingSave=Boolean(value)}
export function canApplyUpdate(){return pendingRequests===0&&!pendingSave}
