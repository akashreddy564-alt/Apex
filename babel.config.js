module.exports = function (api) {
  // Also sets up Babel's config cache (one entry per env), in place of api.cache(true).
  const isTest = api.env('test');
  return {
    // Jest mocks 'lucide-react-native' by name, so tests keep the plain import.
    plugins: isTest ? [] : [require.resolve('./scripts/babel/lucide-icons')],
    presets: [
      ['babel-preset-expo', { jsxImportSource: 'nativewind' }],
      'nativewind/babel',
    ],
  };
};
