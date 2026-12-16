import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Su GitHub Pages l'app sta in /scaffale-campioni/: il percorso arriva dalla pubblicazione (BASE_PATH)
  base: process.env.BASE_PATH ?? '/',
  plugins: [react()],
  server: { port: 5173, strictPort: true },
});
