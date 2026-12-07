import { Global, Module } from '@nestjs/common';
import { PrivacyController } from './privacy.controller.js';
import { PrivacyService } from './privacy.service.js';
import { RelationsService } from './relations.service.js';
import { UserPresenter } from './user-presenter.service.js';

@Global()
@Module({
  controllers: [PrivacyController],
  providers: [PrivacyService, RelationsService, UserPresenter],
  exports: [PrivacyService, RelationsService, UserPresenter],
})
export class PrivacyModule {}
