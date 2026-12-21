// GitHub Pages needs a 404.html fallback for SPA deep links and .nojekyll so
// files/folders starting with an underscore are served as-is.
import { copyFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const dist = resolve('dist');
copyFileSync(resolve(dist, 'index.html'), resolve(dist, '404.html'));
writeFileSync(resolve(dist, '.nojekyll'), '');
console.log('GitHub Pages: wrote dist/404.html and dist/.nojekyll');
