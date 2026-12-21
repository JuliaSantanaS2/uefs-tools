import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import js from '@eslint/js';
import globals from 'globals';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const featuresDir = path.join(__dirname, 'public', 'js', 'features');

const features = fs
  .readdirSync(featuresDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

const crossFeatureConfigs = features.map((feature) => {
  const otherFeatures = features.filter((name) => name !== feature);

  return {
    files: [`public/js/features/${feature}/**/*.js`],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: otherFeatures.flatMap((other) => [
            {
              group: [
                `../${other}`,
                `../${other}/*`,
                `../${other}/**`,
                `../../${other}`,
                `../../${other}/*`,
                `../../${other}/**`,
                `../../../${other}`,
                `../../../${other}/*`,
                `../../../${other}/**`,
                `**/features/${other}`,
                `**/features/${other}/*`,
                `**/features/${other}/**`,
              ],
              message:
                `Fronteira de arquitetura: a feature "${feature}" não deve importar arquivos internos da feature "${other}". ` +
                'Extraia a lógica compartilhada para public/js/shared/ ou exponha apenas a interface necessária pela camada de composição (public/js/main.js).',
            },
          ]),
        },
      ],
    },
  };
});

export default [
  {
    ignores: ['node_modules/**', 'public/data/**'],
  },

  js.configs.recommended,

  {
    files: ['public/js/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        ...globals.browser,
      },
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },

  // 1. Camada de domínio pura: sem APIs de DOM, navegador ou armazenamento.
  {
    files: ['public/js/features/*/domain/**/*.js'],
    rules: {
      'no-restricted-globals': [
        'error',
        {
          name: 'document',
          message:
            'Violação de arquitetura: arquivos em domain/ devem ser puros e não podem acessar "document". ' +
            'Mova a manipulação de DOM para a view/componente e passe apenas dados puros para o domínio.',
        },
        {
          name: 'window',
          message:
            'Violação de arquitetura: arquivos em domain/ devem ser puros e não podem acessar "window". ' +
            'Receba valores do navegador (ex.: URL, viewport, datas) como parâmetros vindos da view ou da camada de dados.',
        },
        {
          name: 'localStorage',
          message:
            'Violação de arquitetura: arquivos em domain/ devem ser puros e não podem acessar "localStorage". ' +
            'Mova a leitura e persistência para a camada data/ (ex.: storage.js) e mantenha apenas transformações puras em domain/.',
        },
      ],
    },
  },

  // 2. Shared não pode depender de nenhuma feature.
  {
    files: ['public/js/shared/**/*.js'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '**/features',
                '**/features/*',
                '**/features/**',
                '../features',
                '../features/*',
                '../features/**',
              ],
              message:
                'Violação de arquitetura: public/js/shared/ deve ser agnóstico de domínio e não pode importar arquivos de features/. ' +
                'Receba callbacks ou dados via parâmetro em vez de acoplar shared/ a uma feature.',
            },
          ],
        },
      ],
    },
  },

  // 3. Features isoladas: uma feature não pode importar arquivos internos de outra.
  ...crossFeatureConfigs,
];
