export type Order={id:string;tenant_id:string;club_name?:string;mode:string;status:string;expected_minor:string|null;paid_minor:string|null;currency:string;transfer_ref:string|null;transfer_day:string|null;review_note:string};
export type Plan={id:string;name:string;currency:string;monthly_minor:string|null;annual_minor:string|null;perpetual_minor:string|null;maintenance_minor:string|null;features?:Record<string,boolean>|null;limits:{branches:number;members:number;staff:number};published:boolean;revision:number};
export type CommercialClub={members?:{user_id:string;name:string;role:string}[];id:string;name:string;role?:string;license?:{plan_id?:string;mode:string;status:string;ends_at:string|null;maintenance_until:string|null;revision?:number;limits?:{branches:number;members:number;staff:number}};requests?:Order[];mode?:string;status?:string;revision?:number;limits?:{branches:number;members:number;staff:number}};
export type CommercialDirectory={account?:{name:string;email:string;avatarUrl?:string|null;uploadedAvatar?:boolean};trialUsed?:boolean;ownerComplimentary?:boolean;platform:boolean;clubs:CommercialClub[];plans:Plan[];settings?:{payload?:Record<string,string>;revision:number};orders:Order[];events:{id:string;action:string;at:string;actor:string}[];stats?:PlatformStats;
 // The cursor for the next page of each platform list, and whether there is one. The lists
 // stop at 500 clubs / 200 requests / 100 audit rows per page instead of at a hard cap.
 clubsMore?:boolean;clubsNext?:string|null;ordersMore?:boolean;ordersNext?:string|null;eventsMore?:boolean;eventsNext?:string|null};

export type PlatformStats={dbBytes:number;dbLimitBytes:number;clubs:number;owners:number;trials:number;trialsTotal:number;paid:number;openOrders:number;newClubs7d:number};
