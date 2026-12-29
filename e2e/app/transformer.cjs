// Adds the marks to the app's own files, then lets the normal transformer do its work.
const path = require('path');
const root = path.resolve(__dirname, '../..');
const src = path.join(root, 'src') + path.sep;
const normal = require(process.env.E2E_TRANSFORMER);
const hits = require('./hits.babel.cjs');

module.exports.transform = (args) => {
  const file = path.resolve(root, args.filename);
  if (!file.startsWith(src)) return normal.transform(args);
  return normal.transform({ ...args, plugins: [[hits, { root }], ...(args.plugins || [])] });
};
module.exports.getCacheKey = (...a) => `${normal.getCacheKey?.(...a) || ''}e2e-hits-1`;
