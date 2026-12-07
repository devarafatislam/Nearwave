import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { SkipThrottle } from '@nestjs/throttler';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Response } from 'express';
import { StorageService } from './storage.service.js';

/** Serves locally stored media behind expiring HMAC signatures (STORAGE_DRIVER=local only). */
@ApiExcludeController()
@Public()
@SkipThrottle()
@Controller('media')
export class MediaController {
  constructor(private readonly storage: StorageService) {}

  @Get(':bucket/:owner/:file')
  async serve(
    @Param('bucket') bucket: string,
    @Param('owner') owner: string,
    @Param('file') file: string,
    @Query('e') expires: string,
    @Query('s') signature: string,
    @Res() res: Response,
  ) {
    const data = await this.storage.readSigned(`${bucket}/${owner}/${file}`, Number(expires), String(signature ?? ''));
    if (!data) {
      res.status(404).json({ statusCode: 404, errorCode: 'not_found', message: 'Not found' });
      return;
    }
    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('Cache-Control', 'private, max-age=86400, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(data);
  }
}
