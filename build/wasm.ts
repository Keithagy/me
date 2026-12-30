// Small numerical loops compiled at build time. Their bytes travel inside the
// same classic script as the rest of the scene, including in a portable build.
import { readFile } from 'node:fs/promises';

// The compiler's own declarations include AssemblyScript globals such as
// i32 and an alternative console. Keep that environment outside the Node build.
interface Compiler {
  compileString(
    source: string,
    options: {
      runtime: string;
      optimizeLevel: number;
      noAssert: boolean;
      enable: string[];
    },
  ): Promise<{ binary?: Uint8Array; error?: Error; stderr: { toString(): string } }>;
}

export async function compile(file: string) {
  const compiler = (await import(import.meta.resolve('assemblyscript/asc'))) as Compiler;
  const { binary, error, stderr } = await compiler.compileString(await readFile(file, 'utf8'), {
    runtime: 'stub',
    optimizeLevel: 3,
    noAssert: true,
    enable: ['simd'],
  });
  if (error || !binary) throw Error(file + '\n' + stderr.toString());
  return new Uint8Array(binary);
}
