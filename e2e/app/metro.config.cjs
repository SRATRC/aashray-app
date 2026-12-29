// The app's own bundler settings plus what a test build needs. The shipped app never uses this file.
const path = require('path');
const config = require('../../metro.config.js');

const { resolveRequest } = config.resolver;
const swaps = { 'react-native-razorpay': './razorpay.tsx', './meter': process.env.E2E_BUILD === 'speed' ? './meter.tsx' : './nothing.tsx' };
config.resolver.resolveRequest = (context, name, platform) =>
  swaps[name] && (!name.startsWith('.') || path.dirname(context.originModulePath) === __dirname) ? { type: 'sourceFile', filePath: path.join(__dirname, swaps[name]) } : (resolveRequest ?? context.resolveRequest)(context, name, platform);

if (process.env.E2E_BUILD === 'flows') {
  process.env.E2E_TRANSFORMER = config.transformer.babelTransformerPath;
  config.transformer.babelTransformerPath = path.join(__dirname, 'transformer.cjs');
}
module.exports = config;
