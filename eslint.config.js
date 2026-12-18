'use strict';

module.exports = [{
  files: ['src/**/*.js', 'test/**/*.js'],
  languageOptions: {
    ecmaVersion: 'latest',
    sourceType: 'commonjs',
    globals: {
      clearInterval: 'readonly',
      process: 'readonly',
      setInterval: 'readonly'
    }
  },
  rules: {
    'no-undef': 'error',
    'no-unused-vars': 'error'
  }
}];
