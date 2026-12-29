const path = require('path');
const { getDefaultConfig } = require('@expo/metro-config');
const { getSentryExpoConfig } = require('@sentry/react-native/metro');
const { withNativeWind } = require('nativewind/metro');

const defaultConfig = getDefaultConfig(__dirname);
const sentryConfig = getSentryExpoConfig(__dirname, defaultConfig);

const jsxRuntime = path.resolve(__dirname, 'src/utils/jsxRuntime.js');
const { resolveRequest } = sentryConfig.resolver;
sentryConfig.resolver.resolveRequest = (context, moduleName, platform) =>
  /^react-native-css-interop\/jsx-(dev-)?runtime$/.test(moduleName) &&
  context.originModulePath !== jsxRuntime
    ? { type: 'sourceFile', filePath: jsxRuntime }
    : (resolveRequest ?? context.resolveRequest)(context, moduleName, platform);

module.exports = withNativeWind(sentryConfig, { input: './global.css' });
