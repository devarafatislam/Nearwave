import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { RelationsService } from '../privacy/relations.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { PresenceService } from '../realtime/presence.service.js';
import { StorageService } from '../uploads/storage.service.js';
import { ImageProcessor } from '../uploads/image-processor.service.js';
import { UserPresenter, presentableUserSelect, toPresentable } from '../privacy/user-presenter.service.js';
import { ApiError } from '../common/errors.js';
import { isUniqueViolation } from '../prisma/prisma.module.js';
import { EntitlementsService } from '../entitlements/entitlements.service.js';
import type { MessageKind } from '../generated/prisma/enums.js';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { pairKey } from '../common/pair-key.js';
import { policyAllowsNewChat } from './message-policy.js';

const DAY_MS = 24 * 3600 * 1000;

interface MessageRow {
  id: string;
  conversationId: string;
  senderId: string;
  kind: MessageKind;
  body: string | null;
  clientId: string | null;
  viewOnce: boolean;
  openedAt: Date | null;
  createdAt: Date;
  attachments: { storageKey: string; width: number; height: number; mimeType: string }[];
}

export interface MessageDto {
  id: string;
  conversationId: string;
  senderId: string;
  kind: MessageKind;
  body: string | null;
  clientId: string | null;
  createdAt: string;
  /** Null for flash photos: their file is never given out as a URL (see `openFlash`). */
  image: { url: string; width: number; height: number } | null;
  /** A view-once "flash" photo. */
  viewOnce: boolean;
  /** Flash photos only: the recipient has opened it (shown to the sender only with mutual read receipts). */
  opened: boolean;
}

interface PresentOptions {
  viewerId: string;
  /** Both members share read receipts, so the sender may see that a flash photo was opened. */
  receiptsShared?: boolean;
}

export interface FlashPhoto {
  mimeType: string;
  width: number;
  height: number;
  /** Base64 image bytes. This is the only time they are ever sent; the file is deleted right after. */
  data: string;
}

const messageInclude = { attachments: { select: { storageKey: true, width: true, height: true, mimeType: true } } } as const;

@Injectable()
export class ConversationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly relations: RelationsService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
    private readonly presence: PresenceService,
    private readonly storage: StorageService,
    private readonly images: ImageProcessor,
    private readonly presenter: UserPresenter,
    private readonly entitlements: EntitlementsService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /**
   * Opens the conversation with someone, creating it when there is none: there are no message
   * requests, a first message goes straight to them. The server still decides who may start one:
   * never across a block or towards a hidden profile, only if the other person's "who can message
   * me" setting allows it, and within a daily limit of new conversations. A conversation stays out
   * of both lists until its first message.
   */
  async open(userId: string, targetId: string): Promise<{ conversationId: string }> {
    if (userId === targetId) throw ApiError.badRequest('cannot_message_self', 'You cannot message yourself');
    const key = pairKey(userId, targetId);
    const existing = await this.prisma.conversation.findUnique({ where: { pairKey: key }, select: { id: true } });
    if (existing) {
      await this.assertAccess(userId, existing.id);
      return { conversationId: existing.id };
    }
    if (!(await this.relations.canView(userId, targetId))) throw ApiError.notFound('user_not_found', 'User not found');

    const [target, me] = await Promise.all([
      this.prisma.userPrivacySettings.findUnique({ where: { userId: targetId }, select: { whoCanMessage: true } }),
      this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { verifiedAt: true } }),
    ]);
    const policy = target?.whoCanMessage ?? 'EVERYONE';
    if (!policyAllowsNewChat(policy, me.verifiedAt !== null)) {
      throw policy === 'NOBODY'
        ? ApiError.forbidden('messages_closed', 'This person isn’t accepting new messages')
        : ApiError.forbidden('verified_only', 'This person only accepts messages from verified members');
    }
    const startedToday = await this.prisma.conversation.count({
      where: { startedById: userId, createdAt: { gt: new Date(Date.now() - DAY_MS) } },
    });
    if (startedToday >= this.env.NEW_CHATS_PER_DAY) {
      throw ApiError.tooMany('chat_limit', 'You’ve reached today’s limit for new conversations');
    }

    try {
      const created = await this.prisma.conversation.create({
        data: { pairKey: key, startedById: userId, members: { create: [{ userId }, { userId: targetId }] } },
        select: { id: true },
      });
      return { conversationId: created.id };
    } catch (error) {
      // Both opened it at the same moment: everyone uses the one that was saved first.
      if (!isUniqueViolation(error)) throw error;
      const row = await this.prisma.conversation.findUniqueOrThrow({ where: { pairKey: key }, select: { id: true } });
      return { conversationId: row.id };
    }
  }

  async list(userId: string, limit = 50, before?: Date) {
    const rows = await this.prisma.conversationMember.findMany({
      where: {
        userId,
        conversation: {
          ...(before ? { lastMessageAt: { lt: before } } : {}),
          // Opened but nothing sent yet: not a conversation for either side.
          messages: { some: {} },
          // Hidden while either side blocks the other.
          members: {
            none: {
              userId: { not: userId },
              user: { OR: [{ blocking: { some: { blockedId: userId } } }, { blockedBy: { some: { blockerId: userId } } }] },
            },
          },
        },
      },
      orderBy: { conversation: { lastMessageAt: 'desc' } },
      take: limit + 1,
      select: {
        lastReadAt: true,
        conversation: {
          select: {
            id: true,
            lastMessageAt: true,
            members: { where: { userId: { not: userId } }, select: { user: { select: presentableUserSelect } } },
            messages: { orderBy: { id: 'desc' }, take: 1, include: messageInclude },
          },
        },
      },
    });
    const page = rows.slice(0, limit);
    const partnerIds = page.map((row) => row.conversation.members[0]?.user.id).filter((id): id is string => Boolean(id));
    const online = await this.presence.onlineAmong(partnerIds);
    const unread = await this.unreadCounts(userId, page.map((row) => row.conversation.id));

    const items = await Promise.all(
      page.map(async (row) => {
        const partner = row.conversation.members[0]?.user;
        const last = row.conversation.messages[0];
        return {
          id: row.conversation.id,
          lastMessageAt: row.conversation.lastMessageAt.toISOString(),
          unreadCount: unread.get(row.conversation.id) ?? 0,
          lastMessage: last ? await this.presentMessage(last, { viewerId: userId }) : null,
          user: partner ? await this.presenter.card(toPresentable(partner), online.has(partner.id)) : null,
        };
      }),
    );
    return {
      items,
      nextCursor: rows.length > limit ? page[page.length - 1]!.conversation.lastMessageAt.toISOString() : null,
    };
  }

  async get(userId: string, conversationId: string) {
    const { partnerId } = await this.assertAccess(userId, conversationId);
    const [partner, members, receiptsVisible] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: partnerId }, select: { ...presentableUserSelect, status: true } }),
      this.prisma.conversationMember.findMany({ where: { conversationId }, select: { userId: true, lastReadAt: true } }),
      this.receiptsShared(userId, partnerId),
    ]);
    const partnerMember = members.find((m) => m.userId === partnerId);
    return {
      id: conversationId,
      user: await this.presenter.card(toPresentable(partner), await this.presence.isOnline(partnerId)),
      // Read receipts are reciprocal: you only see theirs while you share yours.
      partnerLastReadAt: receiptsVisible ? (partnerMember?.lastReadAt?.toISOString() ?? null) : null,
      canSend: partner.status === 'ACTIVE',
    };
  }

  async messages(userId: string, conversationId: string, before?: string, limit = 40) {
    const { partnerId } = await this.assertAccess(userId, conversationId);
    const receiptsShared = await this.receiptsShared(userId, partnerId);
    const rows = await this.prisma.message.findMany({
      where: { conversationId, ...(before ? { id: { lt: before } } : {}) },
      orderBy: { id: 'desc' },
      take: limit + 1,
      include: messageInclude,
    });
    const page = rows.slice(0, limit);
    return {
      items: await Promise.all(page.map((row) => this.presentMessage(row, { viewerId: userId, receiptsShared }))),
      nextCursor: rows.length > limit ? page[page.length - 1]!.id : null,
    };
  }

  async sendText(userId: string, conversationId: string, body: string, clientId: string) {
    const { partnerId } = await this.assertCanWrite(userId, conversationId);
    return this.deliver(userId, partnerId, conversationId, clientId, async (tx) =>
      tx.message.create({ data: { conversationId, senderId: userId, kind: 'TEXT', body, clientId }, include: messageInclude }),
    );
  }

  async sendImage(userId: string, conversationId: string, file: Buffer | undefined, clientId: string, viewOnce = false) {
    if (!file) throw ApiError.badRequest('image_missing', 'Attach an image in the "file" field');
    const { partnerId } = await this.assertCanWrite(userId, conversationId);
    if (viewOnce) await this.entitlements.require(userId, 'flash_photos');
    const duplicate = await this.findByClientId(userId, clientId);
    if (duplicate) return duplicate;

    const image = await this.images.process(file, 'chat');
    const key = `chat/${conversationId}/${randomUUID()}.webp`;
    await this.storage.put(key, image.data, image.mimeType);
    try {
      return await this.deliver(userId, partnerId, conversationId, clientId, async (tx) =>
        tx.message.create({
          data: {
            conversationId,
            senderId: userId,
            kind: 'IMAGE',
            clientId,
            viewOnce,
            attachments: {
              create: { storageKey: key, mimeType: image.mimeType, width: image.width, height: image.height, sizeBytes: image.data.length },
            },
          },
          include: messageInclude,
        }),
      );
    } catch (error) {
      await this.storage.delete(key);
      throw error;
    }
  }

  async markRead(userId: string, conversationId: string) {
    const { partnerId } = await this.assertAccess(userId, conversationId);
    const readAt = new Date();
    await this.prisma.conversationMember.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: { lastReadAt: readAt },
    });
    if (await this.receiptsShared(userId, partnerId)) {
      this.realtime.toUser(partnerId, 'conversation:read', { conversationId, userId, readAt: readAt.toISOString() });
    }
    return { readAt: readAt.toISOString() };
  }

  /**
   * Opens a flash photo: only its recipient, only once. The single view is claimed with a conditional
   * update, so two devices opening at the same moment can't both get it, and the file is deleted
   * right after. The bytes travel in this one response and are never reachable through a URL.
   */
  async openFlash(userId: string, conversationId: string, messageId: string): Promise<FlashPhoto> {
    const { partnerId } = await this.assertAccess(userId, conversationId);
    const message = await this.prisma.message.findFirst({
      where: { id: messageId, conversationId, viewOnce: true },
      include: messageInclude,
    });
    if (!message) throw ApiError.notFound('message_not_found', 'Message not found');
    if (message.senderId === userId) {
      throw ApiError.forbidden('flash_own', 'Only the person you sent it to can open a flash photo');
    }
    if (message.openedAt) throw flashGone();

    const attachment = message.attachments[0];
    // Read before claiming: a storage hiccup must not use up the only view.
    const data = attachment ? await this.storage.read(attachment.storageKey) : null;
    const openedAt = new Date();
    const claimed = await this.prisma.message.updateMany({ where: { id: messageId, openedAt: null }, data: { openedAt } });
    if (claimed.count === 0) throw flashGone();
    if (attachment) await this.storage.delete(attachment.storageKey);

    const event = { conversationId, messageId, openedAt: openedAt.toISOString() };
    this.realtime.toUser(userId, 'message:opened', event);
    if (await this.receiptsShared(userId, partnerId)) this.realtime.toUser(partnerId, 'message:opened', event);

    if (!attachment || !data) throw flashGone();
    return { mimeType: attachment.mimeType, width: attachment.width, height: attachment.height, data: data.toString('base64') };
  }

  // ─── Authorization ──────────────────────────────────────────────────────────

  /** Member of the conversation and not blocked. Anything else is a 404: no existence leak. */
  async assertAccess(userId: string, conversationId: string): Promise<{ partnerId: string }> {
    const members = await this.prisma.conversationMember.findMany({ where: { conversationId }, select: { userId: true } });
    const partnerId = members.find((m) => m.userId !== userId)?.userId;
    if (!members.some((m) => m.userId === userId) || !partnerId) {
      throw ApiError.notFound('conversation_not_found', 'Conversation not found');
    }
    if (await this.relations.isBlockedEitherWay(userId, partnerId)) {
      throw ApiError.notFound('conversation_not_found', 'Conversation not found');
    }
    return { partnerId };
  }

  private async assertCanWrite(userId: string, conversationId: string) {
    const access = await this.assertAccess(userId, conversationId);
    const partner = await this.prisma.user.findUnique({ where: { id: access.partnerId }, select: { status: true } });
    if (partner?.status !== 'ACTIVE') {
      throw ApiError.forbidden('recipient_unavailable', 'This person can no longer receive messages');
    }
    return access;
  }

  // ─── Delivery ───────────────────────────────────────────────────────────────

  private async deliver(
    userId: string,
    partnerId: string,
    conversationId: string,
    clientId: string,
    create: (tx: Parameters<Parameters<PrismaService['$transaction']>[0]>[0]) => Promise<MessageRow>,
  ): Promise<MessageDto> {
    let row: MessageRow;
    try {
      row = await this.prisma.$transaction(async (tx) => {
        const created = await create(tx);
        await tx.conversation.update({ where: { id: conversationId }, data: { lastMessageAt: created.createdAt } });
        await tx.conversationMember.update({
          where: { conversationId_userId: { conversationId, userId } },
          data: { lastReadAt: created.createdAt },
        });
        return created;
      });
    } catch (error) {
      // Same clientId again: the client retried a send that already went through.
      if (isUniqueViolation(error)) {
        const existing = await this.findByClientId(userId, clientId);
        if (existing) return existing;
      }
      throw error;
    }

    // Same payload for both members: a new message has no opened state or viewer-specific fields yet.
    const message = await this.presentMessage(row, { viewerId: userId });
    this.realtime.toUsers([userId, partnerId], 'message:new', { conversationId, message });

    const sender = await this.prisma.userProfile.findUnique({ where: { userId }, select: { displayName: true } });
    // Lock-screen privacy: the push never contains the message itself.
    await this.notifications.pushIfOffline(partnerId, {
      title: sender?.displayName ?? 'Nearwave',
      body: row.viewOnce ? 'Sent you a flash photo' : row.kind === 'IMAGE' ? 'Sent you a photo' : 'Sent you a message',
      data: { type: 'NEW_MESSAGE', conversationId },
    });
    return message;
  }

  private async findByClientId(userId: string, clientId: string): Promise<MessageDto | null> {
    const row = await this.prisma.message.findUnique({
      where: { senderId_clientId: { senderId: userId, clientId } },
      include: messageInclude,
    });
    return row ? this.presentMessage(row, { viewerId: userId }) : null;
  }

  /** Read receipts are reciprocal: both members must have them switched on. */
  private async receiptsShared(userId: string, partnerId: string): Promise<boolean> {
    const settings = await this.prisma.userPrivacySettings.findMany({
      where: { userId: { in: [userId, partnerId] } },
      select: { showReadReceipts: true },
    });
    return settings.length === 2 && settings.every((s) => s.showReadReceipts);
  }

  private async unreadCounts(userId: string, conversationIds: string[]): Promise<Map<string, number>> {
    if (conversationIds.length === 0) return new Map();
    const rows = await this.prisma.$queryRaw<{ conversation_id: string; n: bigint }[]>`
      SELECT m.conversation_id, count(*)::bigint AS n
      FROM messages m
      JOIN conversation_members me ON me.conversation_id = m.conversation_id AND me.user_id = ${userId}::uuid
      WHERE m.conversation_id = ANY(${conversationIds}::uuid[])
        AND m.sender_id <> ${userId}::uuid
        AND m.created_at > COALESCE(me.last_read_at, '-infinity'::timestamptz)
      GROUP BY m.conversation_id`;
    return new Map(rows.map((row) => [row.conversation_id, Number(row.n)]));
  }

  async presentMessage(row: MessageRow, { viewerId, receiptsShared = false }: PresentOptions): Promise<MessageDto> {
    const attachment = row.viewOnce ? undefined : row.attachments[0];
    const opened = row.openedAt !== null && (row.senderId !== viewerId || receiptsShared);
    return {
      id: row.id,
      conversationId: row.conversationId,
      senderId: row.senderId,
      kind: row.kind,
      body: row.body,
      clientId: row.clientId,
      createdAt: row.createdAt.toISOString(),
      image: attachment
        ? { url: (await this.storage.url(attachment.storageKey)) ?? '', width: attachment.width, height: attachment.height }
        : null,
      viewOnce: row.viewOnce,
      opened: row.viewOnce && opened,
    };
  }
}

function flashGone() {
  return new ApiError(HttpStatus.GONE, 'flash_opened', 'This flash photo has already been opened');
}
