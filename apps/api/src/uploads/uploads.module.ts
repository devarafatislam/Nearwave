import { Global, Module } from '@nestjs/common';
import { StorageService } from './storage.service.js';
import { ImageProcessor } from './image-processor.service.js';
import { MediaController } from './media.controller.js';

@Global()
@Module({
  controllers: [MediaController],
  providers: [StorageService, ImageProcessor],
  exports: [StorageService, ImageProcessor],
})
export class UploadsModule {}
