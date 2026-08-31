module.exports = {
  clearMocks: true,
  moduleNameMapper: {
    '^posthog-react-native$': '<rootDir>/test/mocks/posthog-react-native.js',
    '^react-native-config$': '<rootDir>/test/mocks/react-native-config.js',
  },
  preset: '@react-native/jest-preset',
  restoreMocks: true,
  setupFilesAfterEnv: ['<rootDir>/test/setup.js'],
  // Whichever suite Jest picks to run first (no timing data yet, e.g. right
  // after --clearCache or on a first CI checkout) pays a one-time cold
  // Babel/transform cost for react-test-renderer and friends -- observed
  // flaking a first test past the 5s default with no code-level slowness
  // involved. Real per-test work here is low-single-digit-ms; this only
  // absorbs that one-time cost instead of masking anything with retries.
  testTimeout: 15000,
};
