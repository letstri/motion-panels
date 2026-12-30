import { readFile, writeFile } from 'node:fs/promises'

import type { UserConfig } from 'tsdown'
import { defineConfig } from 'tsdown'
import Solid from 'unplugin-solid/rolldown'

const shared = {
  platform: 'browser',
  // Leave the guard for the consumer's bundler: `platform: 'browser'` would
  // otherwise fold NODE_ENV to 'development' and ship the dev warnings.
  define: { 'process.env.NODE_ENV': 'process.env.NODE_ENV' },
  target: 'es2022',
} satisfies UserConfig

/**
 * The Solid adapter reaches the engine through the published core, so its
 * grips, carries and drag veil share one registry with anything imported from
 * `motion-panels` beside it.
 */
const coreAsPackage = {
  name: 'motion-panels:core-as-package',
  resolveId: (source: string, importer?: string) =>
    source === '../core' && importer?.includes('/src/solid/')
      ? { external: true, id: 'motion-panels' }
      : null,
}

const solid = (
  outExtension: string,
  options: { clean?: boolean; dts?: boolean; ssr?: boolean; preserve?: boolean }
): UserConfig => ({
  ...shared,
  name: 'motion-panels/solid',
  clean: options.clean ?? false,
  entry: { index: './src/solid/index.ts' },
  outDir: './dist/solid',
  outExtensions: () => ({ js: outExtension }),
  dts: options.dts
    ? { tsc: { build: true }, tsconfig: './tsconfig.solid.json' }
    : false,
  deps: { neverBundle: ['motion-panels'] },
  plugins: [
    coreAsPackage,
    // dev: false — unplugin-solid 3.0.0 asks @solidjs/compiler 2.0.5 for component names in dev, an option it does not know yet.
    ...(options.preserve
      ? []
      : [Solid({ dev: false, ssr: options.ssr ?? false })]),
  ],
  inputOptions: options.preserve ? { transform: { jsx: 'preserve' } } : {},
})

export default defineConfig([
  {
    ...shared,
    name: 'motion-panels',
    entry: [
      './src/core/index.ts',
      './src/react/index.ts',
      './src/vue/index.ts',
    ],
    dts: { tsc: { build: true } },
    hooks: {
      'build:done': async () => {
        const file = await readFile('./dist/react/index.js', 'utf-8')
        await writeFile('./dist/react/index.js', `'use client';\n\n${file}`)
      },
    },
  },
  // Compiled for the browser, and for a server render.
  solid('.js', { dts: true }),
  solid('.server.js', { ssr: true }),
  // JSX kept for the app's own Solid compiler, which the "solid" condition hands it to.
  solid('.jsx', { preserve: true }),
])
