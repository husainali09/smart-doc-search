import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/upload': 'http://localhost:3000',
      '/ask': 'http://localhost:3000',
      '/models': 'http://localhost:3000',
      '/admin': 'http://localhost:3000',
    },
  },
})
