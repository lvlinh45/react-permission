import { defineConfig } from 'tsup';

export default defineConfig([
  // 1. Pure TypeScript core engine (zero React imports — safe for RSC, Node.js, Edge Middleware)
  {
    entry: { core: 'src/core/index.ts' },
    format: ['esm', 'cjs'],
    dts: true,
    clean: true,
    sourcemap: true,
    minify: true,
    splitting: false,
  },
  // 2. React client library (includes "use client" directive for Next.js App Router)
  {
    entry: { index: 'src/index.ts' },
    format: ['esm', 'cjs'],
    dts: true,
    clean: false,
    sourcemap: true,
    minify: true,
    splitting: false,
    external: ['react', 'react-dom'],
    banner: {
      js: '"use client";',
    },
  },
  // 3. Optional DevTools overlay (zero impact on production bundle unless imported)
  {
    entry: { devtools: 'src/devtools/index.ts' },
    format: ['esm', 'cjs'],
    dts: true,
    clean: false,
    sourcemap: true,
    minify: true,
    splitting: false,
    external: ['react', 'react-dom'],
    banner: {
      js: '"use client";',
    },
  },
]);
