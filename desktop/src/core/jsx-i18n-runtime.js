import { Fragment, jsx as rawJsx, jsxs as rawJsxs } from "react/jsx-runtime";
import { translateJsxProps } from "./i18n.js";

export { Fragment };

export function jsx(type, props, key) {
  return rawJsx(type, translateJsxProps(type, props), key);
}

export function jsxs(type, props, key) {
  return rawJsxs(type, translateJsxProps(type, props), key);
}

export function jsxDEV(type, props, key) {
  return rawJsx(type, translateJsxProps(type, props), key);
}
