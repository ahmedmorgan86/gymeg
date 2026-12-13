// Stands in for the real PIN form in the keyboard test: the dialog's focus behaviour does not
// depend on the form's own logic, and the real form talks to the network.
export default function MemberPinForm({ar}:{ar:boolean}){
 return <form>
  <label>{ar?'الرقم السري الحالي':'Current PIN'}<input name="current" type="password" /></label>
  <label>{ar?'الرقم السري الجديد':'New PIN'}<input name="next" type="password" /></label>
  <button type="submit">{ar?'حفظ':'Save'}</button>
 </form>;
}
