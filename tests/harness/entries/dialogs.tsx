// Test-only entry: the two dialogs the accessibility slice covers, mounted from the real
// components so a browser test can drive them without a session or a database.
//   - the member PIN dialog the member app opens
//   - the console dialog shell, plus the Radix alert dialog the archive action uses
import {createRoot} from 'react-dom/client';
import React, {useState} from 'react';
import MemberPinDialog from '../../../app/member/member-pin-dialog';
import {ConsoleDialog} from '../../../app/member-console';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../../../components/ui/alert-dialog';

const params = new URLSearchParams(location.search);
const lang = params.get('lang') === 'en' ? 'en' : 'ar';
const ar = lang === 'ar';
localStorage.setItem('gymos.language', lang);

const t = (a: string, e: string) => (ar ? a : e);

function Harness() {
  const [pin, setPin] = useState(false);
  const [console_, setConsole] = useState(false);
  const [archive, setArchive] = useState(false);
  return (
    <div style={{padding: 24}}>
      <button id="open-pin" onClick={() => setPin(true)}>{t('فتح نافذة الرقم السري', 'Open the PIN dialog')}</button>
      <button id="open-console" onClick={() => setConsole(true)}>{t('فتح نافذة الكونسول', 'Open the console dialog')}</button>
      <button id="open-archive" onClick={() => setArchive(true)}>{t('فتح نافذة الأرشيف', 'Open the archive dialog')}</button>

      {pin && <MemberPinDialog ar={ar} close={() => setPin(false)} onChanged={() => {}} />}

      {console_ && (
        <ConsoleDialog ar={ar} title={t('تعديل بيانات العضو', 'Edit member details')} close={() => setConsole(false)}>
          <label>{t('الاسم', 'Name')}<input name="name" /></label>
          <button type="button" onClick={() => setConsole(false)}>{t('حفظ', 'Save')}</button>
        </ConsoleDialog>
      )}

      {archive && (
        <AlertDialog open onOpenChange={(open) => { if (!open) setArchive(false); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t('أرشفة العضو؟', 'Archive this member?')}</AlertDialogTitle>
              <AlertDialogDescription>{t('سيختفي من القوائم النشطة.', 'They leave the active lists.')}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t('إلغاء', 'Cancel')}</AlertDialogCancel>
              <AlertDialogAction>{t('أرشفة', 'Archive')}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}

createRoot(document.getElementById('r')!).render(<Harness />);
