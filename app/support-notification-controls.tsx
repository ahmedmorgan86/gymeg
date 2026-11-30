'use client';
import {useAutoPushRegistration} from './auto-push-registration';

/** Support alerts register on their own when the Support app opens. No buttons. */
export default function SupportNotificationControls({ar}:{ar:boolean}){
 void ar;
 useAutoPushRegistration(undefined,'support');
 return null;
}
