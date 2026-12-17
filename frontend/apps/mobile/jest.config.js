/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  // Le client d'API partagé est importé en TypeScript source, comme dans metro.config.js.
  moduleNameMapper: {
    '^@teamslot/shared$': '<rootDir>/../../packages/shared/src/index.ts',
    // Jest charge les modules en CommonJS : on prend la version .cjs d'openapi-fetch.
    '^openapi-fetch$': '<rootDir>/node_modules/openapi-fetch/dist/index.cjs',
  },
  // Ses dépendances (openapi-fetch) sont prises dans node_modules de l'application mobile.
  modulePaths: ['<rootDir>/node_modules'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|expo-router)',
  ],
}
