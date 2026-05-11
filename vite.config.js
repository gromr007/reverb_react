import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig( ({ mode }) => {
	  
  // Загружаем переменные из .env файлов
  const env = loadEnv(mode, process.cwd(), '');

  return {
    base: '/chat1/',
    cacheDir: 'node_modules/.vite_react',
    plugins: [react()],
    server: {
      host: '0.0.0.0',
      port: 5181,
      strictPort: true,
      cors: true,
      hmr: {
        host: env.VITE_WS_HOST,
        protocol: env.VITE_WSS_PROTOCOL,
        clientPort: env.VITE_WSS_PORT,
      }
    }
  }
})
