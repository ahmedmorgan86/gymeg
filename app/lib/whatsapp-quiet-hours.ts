import { CLUB_TIMEZONE } from './club-day.ts';

export const AUTOMATED_WHATSAPP_WINDOW = { start: 9, end: 21 } as const;

export function automatedWhatsAppAllowed(at: Date | number | string = Date.now(), timezone = CLUB_TIMEZONE) {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', hourCycle: 'h23' }).format(new Date(at)));
  return hour >= AUTOMATED_WHATSAPP_WINDOW.start && hour < AUTOMATED_WHATSAPP_WINDOW.end;
}

// WPP's legacy automated jobs share message_type='rule' with direct sends.
// The rule/pulse/kind payload fields distinguish the old automated jobs; an
// explicit source on new rows makes the boundary independent of the template.
export const AUTOMATED_WPP_ROW = `(o.message_type = 'rule' AND (
  o.payload->>'source' = 'automation' OR o.payload ? 'rule' OR o.payload ? 'pulse'
  OR (o.payload ? 'kind' AND o.payload->>'kind' <> 'invoice')
)) IS TRUE`;
