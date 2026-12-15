"use client";
import {stampText,memberStampText,type MirrorNotice} from './lib/mirror-notice';

/**
 * The line that says the club is looking at the backup copy, and how old it is.
 *
 * It reads as a sentence, not a badge: the fact first, then the real age the server measured.
 * It sits directly under the header, in the same place a banner would, and it is a `status`
 * region so a screen reader announces it once when it appears rather than on every render.
 * Staff wording states the age; the member wording is shorter and says the information may be
 * a little old, without the words backup or copy.
 */
export default function MirrorStamp({notice,ar,member=false}:{notice:MirrorNotice;ar:boolean;member?:boolean}){
  const text=member?memberStampText(notice,ar):stampText(notice,ar);
  return <p className="mirror-stamp" dir={ar?'rtl':'ltr'} role="status">{text}</p>;
}
