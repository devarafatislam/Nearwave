import { Module } from '@nestjs/common';
import { MessagingController } from './messaging.controller.js';
import { ConversationsService } from './conversations.service.js';

@Module({
  controllers: [MessagingController],
  providers: [ConversationsService],
  exports: [ConversationsService],
})
export class MessagingModule {}
