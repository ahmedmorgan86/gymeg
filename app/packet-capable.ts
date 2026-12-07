import {LAZY_STRICT} from './use-attendance';
/** Every reader that replaces a packet-visits consumer must be ON in the same build. Literal env reads (the bundler inlines only these). */
export const OMIT_READER_FLAGS={
  attendance:process.env.NEXT_PUBLIC_GYMOS_ATTENDANCE!=='0',
  todayVisits:process.env.NEXT_PUBLIC_GYMOS_TODAY_VISITS!=='0',
  lastVisits:process.env.NEXT_PUBLIC_GYMOS_LAST_VISITS!=='0',
  openVisits:process.env.NEXT_PUBLIC_GYMOS_OPEN_VISITS!=='0',
  visitTrend:process.env.NEXT_PUBLIC_GYMOS_VISIT_TREND!=='0',
  memberSummaries:process.env.NEXT_PUBLIC_GYMOS_MEMBER_SUMMARIES!=='0',
  memberHistory:process.env.NEXT_PUBLIC_GYMOS_MEMBER_HISTORY!=='0',
};
/**
 * Every visits consumer is covered by a reader listed in OMIT_READER_FLAGS or runs server-side on full state (docs/PACKET_OMIT_AUDIT_2026-11-30.md).
 * The capability still needs NEXT_PUBLIC_GYMOS_PACKET_OMIT=1, strict lazy mode and every reader flag on in the same build; with none of those set nothing changes.
 */
export const OMIT_READERS_COMPLETE=true as boolean;
export const omitCapable=(flags:Record<string,boolean>,strict:boolean,optIn:boolean,readersComplete:boolean)=>strict&&optIn&&readersComplete&&Object.values(flags).every(Boolean);
/** Default OFF: needs NEXT_PUBLIC_GYMOS_PACKET_OMIT=1 plus every reader flag. Every packet fetch/POST of a capable build sends the header, so one session never mixes variants by accident. */
export const OMIT_CAPABLE=omitCapable(OMIT_READER_FLAGS,LAZY_STRICT,process.env.NEXT_PUBLIC_GYMOS_PACKET_OMIT!=='0',OMIT_READERS_COMPLETE);
