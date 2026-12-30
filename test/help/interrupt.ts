// The parent deliberately interrupts this build to test recovery.
import { build } from '../../build/site.ts';
import { cache } from '../../build/media.ts';

const [store, content, dist, portable] = process.argv.slice(2);
cache.dir = store;
console.log('go');
await build({ content, dist, portable: portable === 'true' });
