import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

const appRoot = import.meta.dirname;

export default {
  root: appRoot,
  server: { host: '0.0.0.0', port: Number(process.env.BACKOFFICE_PORT ?? 4173) },
  preview: { host: '0.0.0.0', port: Number(process.env.BACKOFFICE_PORT ?? 4173) },
  plugins: [react()],
};
