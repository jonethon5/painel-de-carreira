import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Fixa o fuso para os testes de data serem determinísticos.
process.env.TZ = 'America/Sao_Paulo';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    restoreMocks: true,
  },
});
