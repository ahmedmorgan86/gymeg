// One CSV cell rule for every export in the app: a number goes out bare (so a spreadsheet can add it),
// text that could be read as a formula is prefixed with an apostrophe, and quotes are doubled.
// It lives here rather than in the reports screen because the activity export needs the same rule, and
// two copies of a security guard is how one of them ends up weaker.
export function csvCell(value:unknown){
  // A number cannot carry a formula, so an amount goes out bare. The apostrophe guard is for text:
  // prefixing it to a negative amount turned every refund into a string, and a SUM in Excel or
  // Sheets skips a string silently, so the exported total was higher than reality by the refunds.
  const numeric=typeof value==='number'?Number.isFinite(value):typeof value==='string'&&/^-?\d+(\.\d+)?$/.test(value.trim());
  if(numeric)return String(value).trim();
  let text=String(value??'');if(/^[=+@\-\s]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';
}
