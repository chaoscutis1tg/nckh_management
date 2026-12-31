import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: __dirname,
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'react-router-dom',
      '@tanstack/react-query',
      'lucide-react',
      'recharts',
      'react-hook-form',
      '@hookform/resolvers/zod',
      'zod',
      'zustand',
      'axios',
      'clsx',
      'tailwind-merge',
    ],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'data-form-vendor': [
            '@tanstack/react-query',
            'react-hook-form',
            '@hookform/resolvers',
            'zod',
            'zustand',
            'axios',
          ],
          'charts-vendor': ['recharts'],
        },
      },
    },
  },
  server: {
    port: 3005,
    host: true,
    allowedHosts: true,
    warmup: {
      clientFiles: [
        './src/main.jsx',
        './src/layouts/MainLayout.jsx',
        './src/features/dashboard/pages/DashboardPage.jsx',
        './src/features/projects/pages/ProjectsPage.jsx',
        './src/features/student-projects/pages/StudentProjectsPage.jsx',
        './src/features/people/pages/PeoplePage.jsx',
        './src/features/conversions/pages/ConversionsPage.jsx',
        './src/features/system/pages/SystemPage.jsx',
      ],
    },
    proxy: {
      '/api': {
        target: 'http://localhost:3005',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://localhost:3005',
        changeOrigin: true,
      },
    },
  },
});
