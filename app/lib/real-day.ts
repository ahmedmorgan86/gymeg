// One way to check a calendar day, used everywhere a day arrives from a form, an API body or an
// import. A regex alone is not enough: '2026-02-31' matches it, Date.parse accepts it and rolls it
// to 3 March, so a parse check is not enough either. The round trip is the test - Date has to give
// the same day back. Five validators were missing this and accepted dates that do not exist.
export function isRealDay(value:unknown):value is string{
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const at=new Date(value+'T12:00:00Z');
  return Number.isFinite(at.getTime())&&at.toISOString().slice(0,10)===value;
}
