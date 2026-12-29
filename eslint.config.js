// ตรวจจุดที่มักเป็นบั๊ก (npm run lint) ไม่บังคับรูปแบบการเขียน · ชนิดข้อมูลตรวจด้วย npm run check และ npm run check:scenes
import js from '@eslint/js';
import astro from 'eslint-plugin-astro';
import globals from 'globals';
import ts from 'typescript-eslint';

export default ts.config(
  { ignores: ['dist/', '.astro/', '.claude/', '.vercel/', 'design/', 'design-reference/', 'previews/', 'public/', 'supabase/functions/', 'src/scenes/opening/studio-source.js', 'scripts/journey/source-v65.js'] },
  js.configs.recommended,
  ts.configs.recommended,
  astro.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none', ignoreRestSiblings: true }],
      // โค้ดชุดนี้เขียนสั้นแบบ a ? b() : c() และ a && b() ทั้งเว็บ
      '@typescript-eslint/no-unused-expressions': ['error', { allowShortCircuit: true, allowTernary: true, allowTaggedTemplates: true }],
    },
  },
  { files: ['**/*.cjs'], rules: { '@typescript-eslint/no-require-imports': 'off' } },
  // ตัวแปรที่ไม่มีอยู่จริง: TypeScript ตรวจให้แล้วในไฟล์เหล่านี้
  { files: ['**/*.ts', '**/*.astro', '**/*.astro/*.ts', 'src/scenes/**/*.js'], rules: { 'no-undef': 'off' } },
);
