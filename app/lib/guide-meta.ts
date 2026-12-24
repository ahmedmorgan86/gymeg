// Each public guide is its own page for a different reader: the club manager, the member,
// the employee at reception, and the person installing the Windows build. One shared title
// and one shared description told a search engine that all four are the same page, so each
// one now carries its own pair in its own language. The wording stays factual and comes from
// the guide's own contents.
import { windowsInstallerName } from './windows-release';
import { appVersions } from './app-versions';

export type GuideMeta = {ar: {title: string; description: string}; en: {title: string; description: string}};

/** The installer the Windows guide talks about, named from the same constant the download and the
 *  update manifest use, so a version bump cannot leave the guide naming an older file. */
const windowsInstaller = windowsInstallerName(appVersions.windows);

export const guideMeta: Record<string, GuideMeta> = {
  windows: {
    ar: {title: 'دليل تطبيق Windows | تثبيت GymEG على الكمبيوتر', description: `خطوات تشغيل ${windowsInstaller}، تسجيل الدخول، واسم النافذة وحالة التوقيع.`},
    en: {title: 'Windows desktop guide | Installing GymEG on your PC', description: `Running ${windowsInstaller}, signing in, the window name and the signature state.`},
  },
  manager: {
    ar: {title: 'دليل مدير النادي | الإعداد والباقات والحضور', description: 'دليل التشغيل والإعداد والباقات والحضور ومدة البقاء والإشعارات والنسخ الاحتياطي.'},
    en: {title: 'Club manager guide | Setup, plans and attendance', description: 'Setup, plans, attendance, stay time, notifications and backups, in one guide.'},
  },
  members: {
    ar: {title: 'دليل تطبيق الأعضاء | الدخول والكارت والحضور', description: 'تسجيل الدخول، كارت الحضور، مدة البقاء، البرامج، والتنبيهات.'},
    en: {title: 'Members app guide | Sign-in, card and attendance', description: 'Sign-in, the attendance card, stay time, programmes and alerts.'},
  },
  employees: {
    ar: {title: 'دليل الموظفين | مهام الاستقبال اليومية', description: 'دليل فريق العمل: الفرق بين الاستقبال والأدمن المخول، والمهام اليومية.'},
    en: {title: 'Employee guide | Daily reception tasks', description: 'The difference between reception and an authorised admin, and the daily tasks.'},
  },
};
