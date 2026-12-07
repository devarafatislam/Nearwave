-- Who opened a conversation (for the daily limit of new conversations).
ALTER TABLE "conversations" ADD COLUMN "started_by_id" UUID;

-- Message requests are replaced by direct messages. A request still waiting for an answer becomes
-- a conversation whose first message is the request text, at its original time. Message ids are
-- time-ordered (UUIDv7, they double as the cursor), so this one is built from that time.
INSERT INTO "conversations" ("id", "pair_key", "started_by_id", "last_message_at", "created_at")
SELECT gen_random_uuid(),
       CASE WHEN r."sender_id" < r."recipient_id" THEN r."sender_id"::text || ':' || r."recipient_id"::text
            ELSE r."recipient_id"::text || ':' || r."sender_id"::text END,
       r."sender_id", r."created_at", r."created_at"
FROM "message_requests" r
WHERE r."status" = 'PENDING'
ON CONFLICT ("pair_key") DO NOTHING;

INSERT INTO "conversation_members" ("conversation_id", "user_id", "last_read_at", "joined_at")
SELECT c."id", m."user_id", m."last_read_at", c."created_at"
FROM "message_requests" r
JOIN "conversations" c ON c."pair_key" = CASE WHEN r."sender_id" < r."recipient_id"
                                             THEN r."sender_id"::text || ':' || r."recipient_id"::text
                                             ELSE r."recipient_id"::text || ':' || r."sender_id"::text END
CROSS JOIN LATERAL (VALUES (r."sender_id", r."created_at"), (r."recipient_id", NULL::timestamptz)) AS m("user_id", "last_read_at")
WHERE r."status" = 'PENDING'
ON CONFLICT DO NOTHING;

INSERT INTO "messages" ("id", "conversation_id", "sender_id", "body", "client_id", "created_at")
SELECT encode(set_bit(set_bit(overlay(uuid_send(gen_random_uuid())
         PLACING substring(int8send(floor(extract(epoch FROM r."created_at") * 1000)::bigint) FROM 3) FROM 1 FOR 6),
         52, 1), 53, 1), 'hex')::uuid,
       c."id", r."sender_id", r."body", 'request:' || r."id"::text, r."created_at"
FROM "message_requests" r
JOIN "conversations" c ON c."pair_key" = CASE WHEN r."sender_id" < r."recipient_id"
                                             THEN r."sender_id"::text || ':' || r."recipient_id"::text
                                             ELSE r."recipient_id"::text || ':' || r."sender_id"::text END
WHERE r."status" = 'PENDING'
ON CONFLICT DO NOTHING;

-- Notifications about requests point at rows that no longer exist.
DELETE FROM "notifications" WHERE "type" IN ('MESSAGE_REQUEST', 'REQUEST_ACCEPTED');

-- CreateEnum
CREATE TYPE "AlbumAccessStatus" AS ENUM ('PENDING', 'GRANTED', 'DECLINED');

-- AlterEnum
BEGIN;
CREATE TYPE "NotificationType_new" AS ENUM ('NEW_MESSAGE', 'WAVE', 'SYSTEM', 'NEW_FOLLOWER', 'MOMENT_LIKE', 'MOMENT_COMMENT', 'ALBUM_ACCESS_REQUEST', 'ALBUM_ACCESS_GRANTED');
ALTER TABLE "notifications" ALTER COLUMN "type" TYPE "NotificationType_new" USING ("type"::text::"NotificationType_new");
ALTER TYPE "NotificationType" RENAME TO "NotificationType_old";
ALTER TYPE "NotificationType_new" RENAME TO "NotificationType";
DROP TYPE "public"."NotificationType_old";
COMMIT;

-- DropForeignKey
ALTER TABLE "message_requests" DROP CONSTRAINT "message_requests_conversation_id_fkey";

-- DropForeignKey
ALTER TABLE "message_requests" DROP CONSTRAINT "message_requests_recipient_id_fkey";

-- DropForeignKey
ALTER TABLE "message_requests" DROP CONSTRAINT "message_requests_sender_id_fkey";

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "suspended_until" TIMESTAMPTZ(3);

-- DropTable
DROP TABLE "message_requests";

-- DropEnum
DROP TYPE "MessageRequestStatus";

-- CreateTable
CREATE TABLE "private_photos" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "storage_key" TEXT NOT NULL,
    "preview" VARCHAR(2048) NOT NULL,
    "tint" VARCHAR(9),
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "position" SMALLINT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "private_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "private_album_access" (
    "owner_id" UUID NOT NULL,
    "viewer_id" UUID NOT NULL,
    "status" "AlbumAccessStatus" NOT NULL DEFAULT 'PENDING',
    "requested_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responded_at" TIMESTAMPTZ(3),

    CONSTRAINT "private_album_access_pkey" PRIMARY KEY ("owner_id","viewer_id")
);

-- CreateTable
CREATE TABLE "admin_audit_log" (
    "id" UUID NOT NULL,
    "admin_id" UUID NOT NULL,
    "action" VARCHAR(40) NOT NULL,
    "target_user_id" UUID,
    "details" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "private_photos_user_id_position_idx" ON "private_photos"("user_id", "position");

-- CreateIndex
CREATE INDEX "private_album_access_owner_id_status_requested_at_idx" ON "private_album_access"("owner_id", "status", "requested_at" DESC);

-- CreateIndex
CREATE INDEX "private_album_access_viewer_id_idx" ON "private_album_access"("viewer_id");

-- CreateIndex
CREATE INDEX "admin_audit_log_target_user_id_created_at_idx" ON "admin_audit_log"("target_user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "admin_audit_log_created_at_idx" ON "admin_audit_log"("created_at" DESC);

-- CreateIndex
CREATE INDEX "conversations_started_by_id_created_at_idx" ON "conversations"("started_by_id", "created_at");

-- AddForeignKey
ALTER TABLE "private_photos" ADD CONSTRAINT "private_photos_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "private_album_access" ADD CONSTRAINT "private_album_access_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "private_album_access" ADD CONSTRAINT "private_album_access_viewer_id_fkey" FOREIGN KEY ("viewer_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

