import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** 收集全部构建产物，生成带预缓存清单的 Service Worker。 */
function serviceWorker(): Plugin {
  return {
    name: 'pocketlab-sw',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const hash = createHash('sha256');
      const files = ['./'];
      for (const [name, item] of Object.entries(bundle)) {
        hash.update(name).update(item.type === 'chunk' ? item.code : item.source);
        // 现代浏览器只会请求 woff2
        if (name !== 'index.html' && !name.endsWith('.woff')) files.push(`./${name}`);
      }
      for (const name of readdirSync('public')) {
        hash.update(name).update(readFileSync(`public/${name}`));
        files.push(`./${name}`);
      }
      const source = readFileSync('scripts/sw.js', 'utf8');
      const version = hash.update(source).digest('hex').slice(0, 12);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: source.replace('__VERSION__', version).replace('__FILES__', JSON.stringify(files)),
      });
    },
  };
}

export default defineConfig({
  // 相对路径在 https://<user>.github.io/<repo>/ 和任意子目录下都能加载；需要时可用环境变量覆盖
  base: process.env.BASE_PATH ?? './',
  plugins: [react(), tailwindcss(), serviceWorker()],
});
