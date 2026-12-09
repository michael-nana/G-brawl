import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import {
  BadRequestException,
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  Post,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../common/guards/roles.guard.js';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';
import { AuditService } from '../../audit/services/audit.service.js';
import { avatarUploadsDirectory } from '../utils/avatar-upload-path.js';

const maxImageBytes = 5 * 1024 * 1024;
const supportedTypes = ['image/png', 'image/jpeg', 'image/webp'];
type UploadedImage = { buffer: Buffer; mimetype: string; size: number };

@Controller('uploads/avatars')
export class AvatarUploadsController {
  constructor(private readonly audit: AuditService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @UseInterceptors(FileInterceptor('image', {
    limits: { fileSize: maxImageBytes, files: 1 },
    fileFilter: (_request, file, callback) => callback(null, supportedTypes.includes(file.mimetype)),
  }))
  async upload(
    @UploadedFile() file: UploadedImage | undefined,
    @CurrentUser() admin: AuthenticatedUser,
  ): Promise<{ imageUrl: string }> {
    if (!file?.buffer?.length) {
      throw new BadRequestException('Choisis une image PNG, JPEG ou WebP de 5 Mo maximum.');
    }
    const extension = this.getVerifiedExtension(file);
    const filename = `${randomUUID()}${extension}`;
    const directory = avatarUploadsDirectory();
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, filename), file.buffer, { flag: 'wx' });
    const imageUrl = `/uploads/avatars/${filename}`;
    await this.audit.record({
      userId: admin.sub,
      action: 'AVATAR_IMAGE_UPLOADED',
      entity: 'AvatarImage',
      entityId: filename,
      metadata: { contentType: file.mimetype, bytes: file.size },
    });
    return { imageUrl };
  }

  @Get(':filename')
  @Header('Cache-Control', 'public, max-age=31536000, immutable')
  async getImage(@Param('filename') filename: string): Promise<StreamableFile> {
    if (!/^[0-9a-f-]{36}\.(png|jpg|webp)$/iu.test(filename)) {
      throw new NotFoundException('Avatar image not found');
    }
    let contents: Buffer;
    try {
      contents = await readFile(join(avatarUploadsDirectory(), filename));
    } catch {
      throw new NotFoundException('Avatar image not found');
    }
    const contentType = ({ '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' } as Record<string, string>)[extname(filename).toLowerCase()];
    return new StreamableFile(contents, { type: contentType, disposition: 'inline', length: contents.byteLength });
  }

  private getVerifiedExtension(file: UploadedImage): '.png' | '.jpg' | '.webp' {
    const buffer = file.buffer;
    if (file.mimetype === 'image/png' && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return '.png';
    if (file.mimetype === 'image/jpeg' && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return '.jpg';
    if (file.mimetype === 'image/webp' && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return '.webp';
    throw new BadRequestException('Le contenu du fichier ne correspond pas à une image PNG, JPEG ou WebP valide.');
  }
}
