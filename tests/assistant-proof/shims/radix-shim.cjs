// Minimal stand-ins for the radix primitives the member app imports. They render their
// children and nothing else, which is enough for a layout proof.
const React = require('react');
const C = function (props) { return React.createElement('div', null, props && props.children); };
const ns = {Root: C, Trigger: C, Portal: C, Content: C, Title: C, Description: C, Action: C, Cancel: C, Close: C, Overlay: C, Item: C, Group: C, Label: C, Separator: C, Value: C};
module.exports = {AlertDialog: ns, Dialog: ns, DropdownMenu: ns, Select: ns, Tooltip: ns, Popover: ns};
