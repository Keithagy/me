import { readFile } from 'node:fs/promises';
import { message } from './model.ts';

// The landing page also runs directly from disk. All imports, including shaders,
// have to fit into one classic script.
export async function bundle(input: string) {
  const { rolldown } = await import('rolldown');
  try {
    const build = await rolldown({
      input,
      platform: 'browser',
      transform: { target: 'es2023' },
      plugins: [
        {
          name: 'shaders',
          async load(file) {
            if (!file.endsWith('.glsl')) return;
            const code = (await readFile(file, 'utf8'))
              .replace(/\/\/.*/g, '')
              .replace(/^\s+|[ \t]+$/gm, '');
            return { code, moduleType: 'text' };
          },
        },
      ],
    });
    try {
      const { output } = await build.generate({ format: 'iife', minify: true });
      if (output.length !== 1) throw Error('Expected a single browser script.');
      return output[0].code;
    } finally {
      await build.close();
    }
  } catch (error) {
    throw Object.assign(Error(message(error)), { expected: true });
  }
}
