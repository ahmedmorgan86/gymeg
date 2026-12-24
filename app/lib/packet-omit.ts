/**
 * A collection the packet left out is unknown, never empty.
 *
 * The lazy packet (`X-GymOS-Lazy: 1`) omits an allowlisted collection: `OMITTABLE` in
 * workspace-packet. The omission travels as `packet.omitted`, and a surface that reads the
 * collection directly then sees `[]` - which renders as a confident zero. Absence is not zero,
 * and the rule is about the field list, not about `visits` by name: every field added to
 * OMITTABLE gets the same treatment through these helpers, and the inventory test fails until
 * each reader of that field handles the omission.
 */
export const omittedField=(omitted:readonly string[]|null|undefined,field:string):boolean=>Boolean(omitted?.includes(field));

/** The count a surface may show, or null when the packet did not carry the rows. */
export const countOrUnknown=(omitted:readonly string[]|null|undefined,field:string,rows:readonly unknown[]|null|undefined):number|null=>
  omittedField(omitted,field)?null:(rows?.length??0);

/** What a surface shows in place of a number it does not have. */
export const UNKNOWN_COUNT='—';
