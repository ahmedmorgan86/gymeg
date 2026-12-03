export type StaffScope={user:string;role:string;branches:string[]};

// A manager is a full administrator only while their scope covers every branch.
// When the club adds a branch, those managers keep that status by receiving it,
// so they are never demoted by an unrelated action. A manager the owner already
// restricted to some branches is left exactly as the owner set it.
export function managersCoveringAll(staff:StaffScope[],previousBranchIds:string[]):StaffScope[]{
 if(!previousBranchIds.length)return [];
 return staff.filter(member=>member.role==='manager'&&previousBranchIds.every(id=>member.branches.includes(id)));
}

export function grantedBranchList(branches:string[],newBranchId:string):string[]{
 return branches.includes(newBranchId)?branches:[...branches,newBranchId];
}
