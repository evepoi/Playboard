// Polls and actions may complete out of order. Unchanged data must not remount cards.
export function shouldApplyRevision(current,data){
 return !!data?.state&&Number.isSafeInteger(data.revision)&&data.revision>=0&&data.revision>current;
}
