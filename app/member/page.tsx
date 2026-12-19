import MemberApp from './member-app';
export const metadata={title:'GymEG - تطبيق الأعضاء',manifest:'/member.webmanifest',appleWebApp:{capable:true,title:'GymEG Members',statusBarStyle:'default'},icons:{icon:'/icons/members-192.png?v=20261030-role-icons',apple:'/icons/members-180.png?v=20261030-role-icons'}};
export const viewport={themeColor:'#7C3AED',viewportFit:'cover'};
/**
 * The member app, and the club's own window into it.
 *
 * The member dialog's «معاينة تطبيق العضو» links here with the member and the club. The component
 * already knows how to show that view read-only — it asks the portal API with the member and club
 * and gets a staffPreview answer — but nothing ever passed the pair in, so the link landed on the
 * member sign-in screen and an owner who pressed it hit a wall. The API is the gate: it accepts the
 * pair only from an owner or manager of that club, so a stranger who types the query gets a refusal
 * and the sign-in screen, never someone else's data.
 */
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const query=await searchParams;
  const member=typeof query.member==='string'?query.member:'';
  const club=typeof query.club==='string'?query.club:'';
  return <MemberApp staffRequest={member&&club?{member,club}:undefined}/>;
}
