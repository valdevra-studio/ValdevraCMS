/**
 * Valdevra Native Framework Namespace — Unified entry point exposing all 9 native modules:
 * Runtime, DOM, Schema, Icons, Classes, Styles, Variants, Store, Motion.
 */
import * as View from './view.ts';
import * as Signals from './signals.ts';
import * as Hooks from './hooks.ts';
import * as Dom from './dom.ts';
import * as Validator from './validator.ts';
import * as Icons from './icons.ts';
import * as Classes from './classes.ts';
import * as TwStyles from './twStyles.ts';
import * as CoreStyles from './styles.ts';
import * as Variants from './variants.ts';
import * as CoreStore from './store.ts';
import * as StoreInspector from './storeInspector.ts';
import * as Motion from './motion.ts';

export const Valdevra = Object.freeze({
  Runtime: Object.freeze({
    ...View,
    ...Signals,
    ...Hooks,
  }),
  DOM: Object.freeze({
    ...Dom,
  }),
  Schema: Object.freeze({
    ...Validator,
  }),
  Icons: Object.freeze({
    ...Icons,
  }),
  Classes: Object.freeze({
    ...Classes,
  }),
  Styles: Object.freeze({
    ...CoreStyles,
    ...TwStyles,
  }),
  Variants: Object.freeze({
    ...Variants,
  }),
  Store: Object.freeze({
    ...CoreStore,
    ...StoreInspector,
  }),
  Motion: Object.freeze({
    ...Motion,
  }),
});

export type ValdevraNativeNamespace = typeof Valdevra;
