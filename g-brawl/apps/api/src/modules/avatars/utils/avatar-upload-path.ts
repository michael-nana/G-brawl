import { resolve } from 'node:path';

export function avatarUploadsDirectory(): string {
  return resolve(process.env.UPLOADS_DIR ?? resolve(process.cwd(), 'uploads'), 'avatars');
}
