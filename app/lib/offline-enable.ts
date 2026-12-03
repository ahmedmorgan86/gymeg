export type OfflineEnableSteps={persist:()=>Promise<void>;prepare:()=>Promise<void>;rollback:()=>Promise<void>|void};
/** Enables the offline copy only when every step succeeds: a failed packet write or shell preparation rolls the stored state back before the error reaches the caller. */
export async function enableOfflineCopy(steps:OfflineEnableSteps):Promise<void>{
 try{await steps.persist();await steps.prepare();}
 catch(error){try{await steps.rollback();}catch{}throw error;}
}
