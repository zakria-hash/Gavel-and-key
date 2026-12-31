import { Controller, Get, Param, Post, Query, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { UploadResultDto } from '@auction/contracts';
import { DomainError } from './common/errors';
import { rateLimit, requireRole, type RequestWithUser } from './common/http';

type UploadKind = 'image' | 'document';
type Extension = 'jpg' | 'png' | 'webp' | 'pdf';

interface Sniffed {
  ext: Extension;
  kind: UploadKind;
  contentType: string;
}

const SIGNATURES: Array<{ ext: Extension; kind: UploadKind; contentType: string; magic: (b: Buffer) => boolean }> = [
  { ext: 'jpg', kind: 'image', contentType: 'image/jpeg', magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  {
    ext: 'png',
    kind: 'image',
    contentType: 'image/png',
    magic: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  {
    ext: 'webp',
    kind: 'image',
    contentType: 'image/webp',
    magic: (b) => b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP',
  },
  { ext: 'pdf', kind: 'document', contentType: 'application/pdf', magic: (b) => b.subarray(0, 5).toString('ascii') === '%PDF-' },
];

/** Identify an upload by its first bytes, never by the file name. */
export function sniffUpload(buffer: Buffer): Sniffed | null {
  // Each magic check reads only its own prefix, so short files cannot match by accident.
  for (const s of SIGNATURES) {
    if (s.magic(buffer)) return { ext: s.ext, kind: s.kind, contentType: s.contentType };
  }
  return null;
}

export function uploadDir(): string {
  return process.env.UPLOAD_DIR?.trim() || path.resolve(process.cwd(), 'uploads');
}

const FILE_NAME = /^[a-f0-9]{32}\.(jpg|png|webp|pdf)$/;

@Controller()
export class UploadsController {
  /** Seller or agency uploads a photo (JPG/PNG/WebP, max 5 MB) or a PDF document (max 10 MB). */
  @Post('uploads')
  upload(@Req() req: RequestWithUser, @Query('kind') kind?: string): UploadResultDto {
    const user = requireRole(req, 'SELLER', 'AGENCY');
    rateLimit(`upload:${user.id}`, 40, 60 * 60 * 1000);
    // The raw body parser in main.ts fills req.body only for the allowed file types.
    const body: unknown = req.body;
    if (!Buffer.isBuffer(body) || body.length === 0) {
      throw new DomainError('UPLOAD_EMPTY', 400, 'Choose a file to upload (JPG, PNG, WebP or PDF).');
    }
    const info = sniffUpload(body);
    if (!info) {
      throw new DomainError('UPLOAD_TYPE', 415, 'Only JPG, PNG or WebP photos and PDF documents are allowed.');
    }
    const wanted: UploadKind = kind === 'document' ? 'document' : 'image';
    if (info.kind !== wanted) {
      throw new DomainError(
        'UPLOAD_TYPE',
        415,
        wanted === 'image' ? 'Choose a JPG, PNG or WebP photo.' : 'Choose a PDF document.',
      );
    }
    const maxBytes = info.kind === 'image' ? 5 * 1024 * 1024 : 10 * 1024 * 1024;
    if (body.length > maxBytes) {
      throw new DomainError(
        'UPLOAD_TOO_LARGE',
        413,
        `That file is too large. The limit is ${info.kind === 'image' ? '5 MB' : '10 MB'}.`,
      );
    }
    const name = randomBytes(16).toString('hex') + '.' + info.ext;
    fs.mkdirSync(uploadDir(), { recursive: true });
    fs.writeFileSync(path.join(uploadDir(), name), body);
    let original = 'file';
    try {
      original = decodeURIComponent(String(req.headers['x-file-name'] || 'file')).slice(0, 120);
    } catch {
      original = String(req.headers['x-file-name'] || 'file').slice(0, 120);
    }
    return { url: `/api/v1/files/${name}`, name: original || name, kind: info.kind, size: body.length };
  }

  /** Public read of an uploaded file. Only server-generated names are served. */
  @Get('files/:name')
  file(@Param('name') name: string, @Res() res: Response): void {
    if (!FILE_NAME.test(name)) throw new DomainError('FILE_NOT_FOUND', 404, 'File not found.');
    const file = path.join(uploadDir(), name);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
      throw new DomainError('FILE_NOT_FOUND', 404, 'File not found.');
    }
    const info = SIGNATURES.find((s) => s.ext === name.split('.').pop());
    res.setHeader('Content-Type', info?.contentType ?? 'application/octet-stream');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Content-Length', String(fs.statSync(file).size));
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    fs.createReadStream(file).pipe(res);
  }
}
