import { Module } from '@nestjs/common';
import { ProfilesController } from './profiles.controller.js';
import { ProfilesService } from './profiles.service.js';
import { PrivateAlbumController } from './private-album.controller.js';
import { PrivateAlbumService } from './private-album.service.js';

@Module({
  controllers: [ProfilesController, PrivateAlbumController],
  providers: [ProfilesService, PrivateAlbumService],
  exports: [PrivateAlbumService],
})
export class ProfilesModule {}
