const React = require('react');
module.exports = function Link(props) {
  const {href, children, ...rest} = props;
  return React.createElement('a', {href: typeof href === 'string' ? href : '#', ...rest}, children);
};
module.exports.default = module.exports;
