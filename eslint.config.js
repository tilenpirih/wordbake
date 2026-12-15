import antfu from '@antfu/eslint-config'

// As in Kova and TIM.
export default antfu(
  {
    vue: true,
    typescript: true,
    ignores: ['dist', 'bench/.work', '**/generated/**'],
  },
  {
    files: ['**/*.vue'],
    rules: {
      'vue/component-name-in-template-casing': ['error', 'kebab-case', { registeredComponentsOnly: false, ignores: [] }],
    },
  },
  {
    files: ['video/**'], // standalone node scripts: top-level await is how they run
    rules: { 'antfu/no-top-level-await': 'off' },
  },
  {
    rules: {
      'style/semi': ['error', 'never'],
      'no-console': 'off',
      'node/prefer-global/process': 'off',
      'test/no-import-node-test': 'off',
      'antfu/reasonable-newline': 'off',
      'ts/no-explicit-any': 'off',
    },
  },
)
