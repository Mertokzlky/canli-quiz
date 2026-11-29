import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';

/**
 * Paylaşım kartındaki görsel adresi tam adres olmalı. Adres VITE_SITE_URL'den, o yoksa Vercel'in
 * derleme sırasında verdiği üretim alan adından alınır; ikisi de yoksa göreli adres kalır.
 */
function siteUrlPlugin(siteUrl: string): Plugin {
  return {
    name: 'canli-quiz-site-url',
    transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', siteUrl),
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), '');
  const siteUrl = (
    env.VITE_SITE_URL ||
    (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : '')
  ).replace(/\/+$/, '');

  // Vercel'de sunucu adresi unutulursa site sessizce localhost'a bağlanmaya çalışır; derleme
  // baştan dursun.
  if (env.VERCEL && !env.VITE_SERVER_URL) {
    throw new Error(
      "VITE_SERVER_URL ayarlanmamış: Vercel'de ortam değişkeni olarak sunucunun adresini yazın.",
    );
  }

  return {
    plugins: [react(), tailwindcss(), siteUrlPlugin(siteUrl)],
    server: { port: 5173 },
  };
});
