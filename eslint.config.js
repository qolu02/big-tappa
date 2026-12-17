// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'android/*', 'ios/*'],
  },
  {
    rules: {
      // These three are written for React's compiler, which this app does not use. They object to
      // ordinary React Native habits the app leans on: an Animated.Value or a PanResponder kept in a
      // ref, a form resetting itself when what it shows changes, the time read while drawing.
      // Shown as warnings so they stay visible without failing the check.
      'react-hooks/refs': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/purity': 'warn',
      // expo-notifications re-exports its enums in a way this rule cannot follow; TypeScript checks them.
      'import/namespace': 'off',
    },
  },
]);
