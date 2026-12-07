import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, UploadedFile, UseInterceptors } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { z } from 'zod';
import { ProfilesService } from './profiles.service.js';
import { AllowIncomplete } from '../auth/access.decorators.js';
import { MAX_UPLOAD_BYTES } from '../uploads/image-processor.service.js';
import type { AuthUser } from '../auth/auth-user.js';
import { profileDetailsShape } from '../common/profile-details.js';

/** Letters (any script), marks, numbers, spaces and a little punctuation; no URLs or handles. */
const displayName = z
  .string()
  .trim()
  .min(2, 'Use at least 2 characters')
  .max(40)
  .regex(/^[\p{L}\p{M}\p{N} .'’-]+$/u, 'Use letters, numbers and spaces only');

const profileSchema = z.strictObject({
  displayName,
  bio: z.string().trim().max(300).default(''),
  pronouns: z.string().trim().max(24).nullable().optional(),
  interestIds: z.array(z.number().int().positive()).max(10, 'Pick up to 10 interests').default([]),
  ...profileDetailsShape,
});

export const uploadInterceptor = FileInterceptor('file', {
  storage: memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 5 },
});

@ApiTags('profiles')
@Controller()
export class ProfilesController {
  constructor(private readonly profiles: ProfilesService) {}

  @AllowIncomplete()
  @Get('interests')
  interests() {
    return this.profiles.listInterests();
  }

  @AllowIncomplete()
  @Put('me/profile')
  @HttpCode(204)
  async upsertProfile(@CurrentUser() user: AuthUser, @Body({ schema: profileSchema }) body: z.infer<typeof profileSchema>) {
    await this.profiles.upsertProfile(user.id, body);
  }

  @AllowIncomplete()
  @Throttle({ default: { limit: 10, ttl: 60 * 60_000 } })
  @Post('me/photo')
  @HttpCode(200)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(uploadInterceptor)
  setPhoto(@CurrentUser() user: AuthUser, @UploadedFile() file?: Express.Multer.File) {
    return this.profiles.setPhoto(user.id, file?.buffer);
  }

  @Get('me/photos')
  album(@CurrentUser() user: AuthUser) {
    return this.profiles.album(user.id);
  }

  @Throttle({ default: { limit: 20, ttl: 60 * 60_000 } })
  @Post('me/photos')
  @HttpCode(201)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(uploadInterceptor)
  addPhoto(@CurrentUser() user: AuthUser, @UploadedFile() file?: Express.Multer.File) {
    return this.profiles.addPhoto(user.id, file?.buffer);
  }

  @Delete('me/photos/:photoId')
  deletePhoto(@CurrentUser() user: AuthUser, @Param('photoId', { schema: z.uuid() }) photoId: string) {
    return this.profiles.deletePhoto(user.id, photoId);
  }

  @Post('me/photos/:photoId/main')
  @HttpCode(200)
  makeMain(@CurrentUser() user: AuthUser, @Param('photoId', { schema: z.uuid() }) photoId: string) {
    return this.profiles.makeMain(user.id, photoId);
  }

  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @Get('users/:id')
  view(@CurrentUser() user: AuthUser, @Param('id', { schema: z.uuid() }) id: string) {
    return this.profiles.view(user.id, id);
  }
}
