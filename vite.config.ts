import fs from 'node:fs';
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

function serveBuildKitPlugin(): Plugin {
  const middleware = (
    req: { url?: string; method?: string },
    res: {
      statusCode: number;
      setHeader: (k: string, v: string | number) => void;
      end: (chunk?: Buffer | string) => void;
    },
    next: () => void
  ) => {
    const rawUrl = (req.url ?? '').split('?')[0];
    if (!rawUrl.includes('/downloads/') || !rawUrl.endsWith('.zip')) {
      next();
      return;
    }

    const fileName = path.basename(decodeURIComponent(rawUrl));
    const candidates = [
      path.join(process.cwd(), 'public', 'downloads', fileName),
      path.join(process.cwd(), 'dist', 'downloads', fileName),
    ];
    const match = candidates.find((p) => fs.existsSync(p));
    if (!match) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: `Archive not found: ${fileName}` }));
      return;
    }

    const stat = fs.statSync(match);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Content-Length', stat.size);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    res.end(fs.readFileSync(match));
  };

  return {
    name: 'serve-build-kit-zip',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), serveBuildKitPlugin()],
  server: {
    port: 3000,
    host: '0.0.0.0',
    allowedHosts: true,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 600,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react-vendor',
              test: /node_modules[\\/](react|react-dom|scheduler)/,
              priority: 20,
            },
            {
              name: 'lucide-icons',
              test: /node_modules[\\/]lucide-react/,
              priority: 15,
            },
          ],
        },
      },
    },
  },
});
