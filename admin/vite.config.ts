import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // 加载环境变量
  const env = loadEnv(mode, process.cwd(), '');
  
  // 代理目标地址：优先使用环境变量，否则使用本地地址
  const proxyTarget = env.VITE_API_PROXY_TARGET || 'http://localhost:8000';

  return {
    plugins: [react()],
    server: {
      proxy: {
        '/api': {
          target: proxyTarget,
          changeOrigin: true,
          secure: false,
        },
        '/images/moments': {
          target: env.VITE_WEB_PROXY_TARGET || 'http://127.0.0.1:13471',
          changeOrigin: true,
          secure: false,
        },
        '/fonts': {
          target: env.VITE_WEB_PROXY_TARGET || 'http://127.0.0.1:13471',
          changeOrigin: true,
          secure: false,
        },
      },
    },
  }
})
