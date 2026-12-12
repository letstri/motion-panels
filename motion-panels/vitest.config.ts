import Solid from 'unplugin-solid/vite'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'dom',
          environment: 'happy-dom',
          globals: true,
          include: ['src/{core,react,vue}/**/*.test.{ts,tsx}'],
          exclude: ['**/*.ssr.test.*'],
        },
      },
      {
        // unplugin-solid 3.0.0 asks @solidjs/compiler 2.0.4 for component names in dev compiles, an option it does not know yet.
        plugins: [Solid({ dev: false })],
        resolve: { conditions: ['browser', 'development'] },
        test: {
          name: 'solid',
          environment: 'happy-dom',
          globals: true,
          include: ['src/solid/**/*.test.{ts,tsx}'],
          exclude: ['**/*.ssr.test.*'],
          server: { deps: { inline: [/solid-js/u, /@solidjs/u] } },
        },
      },
      {
        test: {
          name: 'vue-ssr',
          environment: 'node',
          include: ['src/vue/**/*.ssr.test.ts'],
        },
      },
      {
        plugins: [Solid({ dev: false, ssr: true })],
        test: {
          name: 'solid-ssr',
          environment: 'node',
          include: ['src/solid/**/*.ssr.test.{ts,tsx}'],
          server: { deps: { inline: [/solid-js/u, /@solidjs/u] } },
        },
      },
    ],
  },
})
