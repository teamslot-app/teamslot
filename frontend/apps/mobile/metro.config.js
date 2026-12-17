// Metro (le « bundler » de React Native) doit voir le client d'API partagé, qui vit hors de ce dossier
// (frontend/packages/shared, importé en TypeScript source). Ses dépendances (openapi-fetch) sont prises
// dans node_modules de l'application mobile.
const path = require('path')
const { getDefaultConfig } = require('expo/metro-config')

const racineApp = __dirname
const shared = path.resolve(racineApp, '../../packages/shared')

const config = getDefaultConfig(racineApp)
config.watchFolders = [shared]
config.resolver.nodeModulesPaths = [path.resolve(racineApp, 'node_modules')]
config.resolver.extraNodeModules = { '@teamslot/shared': path.join(shared, 'src') }

module.exports = config
