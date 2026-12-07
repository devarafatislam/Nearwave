import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';
import { AdminAuditService } from './admin-audit.service.js';
import { AccountActionsService } from './account-actions.service.js';

@Module({
  controllers: [AdminController],
  providers: [AdminService, AdminAuditService, AccountActionsService],
  exports: [AdminAuditService, AccountActionsService],
})
export class AdminModule {}
