// Règles d'Expo (TypeScript, React, hooks) au format « flat config », comme les fronts web.
const { defineConfig } = require('eslint/config')
const expoConfig = require('eslint-config-expo/flat')

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['.expo/*', 'android/*', 'ios/*', 'coverage/*'],
  },
])
