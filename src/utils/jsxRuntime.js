// NativeWind puts a wrapper component around every View, Text and so on, and that wrapper works out the
// styles again each time an element is drawn. Our styles almost never change, so this skips the wrapper
// when there is no className, and reuses the finished style when the className is a fixed one.
// Anything that can change (active:, focus:, animate-, transition, …) still goes through NativeWind.
// metro.config.js points NativeWind's JSX runtime here.
import * as react from 'react/jsx-runtime';
import * as reactDev from 'react/jsx-dev-runtime';
import * as styled from 'react-native-css-interop/jsx-runtime';
import { PLACEHOLDER_SYMBOL } from 'react-native-css-interop/dist/shared';
import { flags } from 'react-native-css-interop/dist/runtime/native/globals';
import { getStyle } from 'react-native-css-interop/dist/runtime/native/styles';

// NativeWind passes the className of ImageBackground, FlatList and a few others down inside a style, as a
// marker that only its own wrapper can read.
const hasMarker = (style) =>
  Array.isArray(style)
    ? style.some(hasMarker)
    : !!style && typeof style === 'object' && PLACEHOLDER_SYMBOL in style;

const needsNativeWind = (type, props) => {
  if (type && (type.displayName || type.name) === 'SafeAreaProvider') return true;
  for (const key in props) {
    if (key.endsWith('lassName')) return true;
    if (key.endsWith('tyle') && hasMarker(props[key])) return true;
  }
  return false;
};

let plainTypes;
const isPlainType = (type) => {
  if (!plainTypes) {
    const { Image, Pressable, Text, TouchableOpacity, View } = require('react-native');
    plainTypes = new Set([Image, Pressable, Text, TouchableOpacity, View]);
  }
  return plainTypes.has(type);
};

// Same order as NativeWind: more specific first by class count, then by position in the style sheet.
const byStrength = (a, b) => (a.s[1] || 0) - (b.s[1] || 0) || (a.s[0] || 0) - (b.s[0] || 0);

const SHADOW_COLOR = '--tw-shadow-color';
const isShadowColor = (value) =>
  Array.isArray(value) && value[1] === 'var' && value[2][0] === SHADOW_COLOR;

// The finished style of a className, or null when NativeWind has to handle it.
const findFixedStyle = (className) => {
  const rules = [];
  for (const name of className.split(/\s+/)) {
    if (!name) continue;
    const rule = getStyle(name);
    if (!rule) {
      // Unknown name: ignored, as in NativeWind. While developing it may still arrive.
      if (__DEV__) return null;
      continue;
    }
    if (rule.i || rule.animation || rule.container) return null;
    for (const part of rule.n || []) {
      for (const key in part) if (key !== 's' && key !== 'd' && key !== 'variables') return null;
      rules.push(part);
    }
  }
  rules.sort(byStrength);

  const style = {};
  let shadowColor;
  let usesShadowColor = false;
  for (const { d, variables } of rules) {
    for (const [name, value] of variables || []) if (name === SHADOW_COLOR) shadowColor = value;
    for (const item of d || []) {
      const [value, path] = Array.isArray(item) ? item : [item];
      if (path === undefined && value && typeof value === 'object' && !Array.isArray(value)) {
        if ('transform' in value) return null;
        Object.assign(style, value);
      } else if (path === 'shadowColor' && isShadowColor(value)) {
        usesShadowColor = true;
      } else if (Array.isArray(path) && path[1] === 'shadowOffset' && typeof value === 'number') {
        style.shadowOffset = { ...style.shadowOffset, [path[2]]: value };
      } else return null;
    }
  }
  if (usesShadowColor) {
    if (typeof shadowColor !== 'string') return null;
    style.shadowColor = shadowColor;
  }
  return style;
};

const fixedStyles = new Map();
const fixedStyle = (className) => {
  if (!flags.has('enabled')) return null; // global.css is not loaded yet
  let style = fixedStyles.get(className);
  if (style === undefined) {
    style = findFixedStyle(className);
    fixedStyles.set(className, style);
  }
  return style;
};

// The same props with `style` in place of `className`, or null when NativeWind has to handle them.
const withFixedStyle = (type, props) => {
  if (!props || !('className' in props) || !isPlainType(type)) return null;
  if (props.cssInterop === false || typeof props.style === 'function') return null;
  if (hasMarker(props.style)) return null;
  const { className, ...rest } = props;
  if (className != null && typeof className !== 'string') return null;
  const style = fixedStyle(className || '');
  if (!style) return null;
  rest.style = rest.style ? [style, rest.style] : style;
  return rest;
};

const draw =
  (name, plain) =>
  (type, props, key, ...rest) => {
    const fixed = withFixedStyle(type, props);
    if (fixed) return plain[name](type, fixed, key, ...rest);
    return (needsNativeWind(type, props) ? styled : plain)[name](type, props, key, ...rest);
  };

export const Fragment = react.Fragment;
export const jsx = draw('jsx', react);
export const jsxs = draw('jsxs', react);
export const jsxDEV = draw('jsxDEV', reactDev);
