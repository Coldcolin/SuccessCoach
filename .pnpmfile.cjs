function readPackage(pkg) {
  if (pkg.name === 'react-native-worklets') {
    pkg.dependencies = {
      ...pkg.dependencies,
      '@babel/generator': pkg.dependencies?.['@babel/generator'] ?? '^7.25.0',
      '@babel/traverse': pkg.dependencies?.['@babel/traverse'] ?? '^7.25.0',
      '@babel/types': pkg.dependencies?.['@babel/types'] ?? '^7.25.0',
    };
  }
  return pkg;
}

module.exports = {
  hooks: {
    readPackage,
  },
};
