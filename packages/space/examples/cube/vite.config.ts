import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Dev server for the cube example: `pnpm --filter @forehall/space example`.
export default defineConfig({
    root: import.meta.dirname,
    plugins: [react()],
});
