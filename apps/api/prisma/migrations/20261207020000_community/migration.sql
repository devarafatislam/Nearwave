-- CreateEnum
CREATE TYPE "GenderIdentity" AS ENUM ('MAN', 'WOMAN', 'TRANS_MAN', 'TRANS_WOMAN', 'NON_BINARY', 'GENDERQUEER', 'GENDERFLUID', 'AGENDER', 'OTHER');

-- CreateEnum
CREATE TYPE "Orientation" AS ENUM ('GAY', 'LESBIAN', 'BISEXUAL', 'PANSEXUAL', 'QUEER', 'ASEXUAL', 'QUESTIONING', 'OTHER');

-- CreateEnum
CREATE TYPE "Position" AS ENUM ('TOP', 'VERS_TOP', 'VERSATILE', 'VERS_BOTTOM', 'BOTTOM', 'SIDE');

-- CreateEnum
CREATE TYPE "BodyType" AS ENUM ('SLIM', 'AVERAGE', 'ATHLETIC', 'MUSCULAR', 'STOCKY', 'LARGE');

-- CreateEnum
CREATE TYPE "RelationshipStatus" AS ENUM ('SINGLE', 'DATING', 'PARTNERED', 'MARRIED', 'OPEN', 'COMPLICATED');

-- CreateEnum
CREATE TYPE "LookingFor" AS ENUM ('CHAT', 'FRIENDS', 'DATES', 'RELATIONSHIP', 'NETWORKING', 'MEET_NOW');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'NEW_FOLLOWER';
ALTER TYPE "NotificationType" ADD VALUE 'MOMENT_LIKE';
ALTER TYPE "NotificationType" ADD VALUE 'MOMENT_COMMENT';

-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "opened_at" TIMESTAMPTZ(3),
ADD COLUMN     "view_once" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "user_profiles" ADD COLUMN     "body_type" "BodyType",
ADD COLUMN     "gender_identity" "GenderIdentity",
ADD COLUMN     "height_cm" SMALLINT,
ADD COLUMN     "looking_for" "LookingFor"[] DEFAULT ARRAY[]::"LookingFor"[],
ADD COLUMN     "orientation" "Orientation",
ADD COLUMN     "position" "Position",
ADD COLUMN     "relationship_status" "RelationshipStatus",
ADD COLUMN     "weight_kg" SMALLINT;

-- AlterTable
ALTER TABLE "user_reports" ADD COLUMN     "moment_id" UUID;

-- CreateTable
CREATE TABLE "user_photos" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "storage_key" TEXT NOT NULL,
    "tint" VARCHAR(9),
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "position" SMALLINT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "follows" (
    "follower_id" UUID NOT NULL,
    "followee_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "follows_pkey" PRIMARY KEY ("follower_id","followee_id")
);

-- CreateTable
CREATE TABLE "moments" (
    "id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "body" VARCHAR(1000) NOT NULL DEFAULT '',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "moments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "moment_photos" (
    "id" UUID NOT NULL,
    "moment_id" UUID NOT NULL,
    "storage_key" TEXT NOT NULL,
    "tint" VARCHAR(9),
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "position" SMALLINT NOT NULL,

    CONSTRAINT "moment_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "moment_likes" (
    "moment_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "moment_likes_pkey" PRIMARY KEY ("moment_id","user_id")
);

-- CreateTable
CREATE TABLE "moment_comments" (
    "id" UUID NOT NULL,
    "moment_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "body" VARCHAR(500) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "moment_comments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "user_photos_user_id_position_idx" ON "user_photos"("user_id", "position");

-- CreateIndex
CREATE INDEX "follows_followee_id_created_at_idx" ON "follows"("followee_id", "created_at");

-- CreateIndex
CREATE INDEX "moments_author_id_id_idx" ON "moments"("author_id", "id" DESC);

-- CreateIndex
CREATE INDEX "moment_photos_moment_id_position_idx" ON "moment_photos"("moment_id", "position");

-- CreateIndex
CREATE INDEX "moment_likes_user_id_idx" ON "moment_likes"("user_id");

-- CreateIndex
CREATE INDEX "moment_comments_moment_id_id_idx" ON "moment_comments"("moment_id", "id");

-- CreateIndex
CREATE INDEX "moment_comments_author_id_idx" ON "moment_comments"("author_id");

-- AddForeignKey
ALTER TABLE "user_photos" ADD CONSTRAINT "user_photos_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follows" ADD CONSTRAINT "follows_follower_id_fkey" FOREIGN KEY ("follower_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follows" ADD CONSTRAINT "follows_followee_id_fkey" FOREIGN KEY ("followee_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_reports" ADD CONSTRAINT "user_reports_moment_id_fkey" FOREIGN KEY ("moment_id") REFERENCES "moments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moments" ADD CONSTRAINT "moments_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moment_photos" ADD CONSTRAINT "moment_photos_moment_id_fkey" FOREIGN KEY ("moment_id") REFERENCES "moments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moment_likes" ADD CONSTRAINT "moment_likes_moment_id_fkey" FOREIGN KEY ("moment_id") REFERENCES "moments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moment_likes" ADD CONSTRAINT "moment_likes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moment_comments" ADD CONSTRAINT "moment_comments_moment_id_fkey" FOREIGN KEY ("moment_id") REFERENCES "moments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moment_comments" ADD CONSTRAINT "moment_comments_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ─── Hand-written constraints (not expressible in the Prisma schema) ─────────

-- You can't follow yourself.
ALTER TABLE "follows" ADD CONSTRAINT "follows_not_self" CHECK ("follower_id" <> "followee_id");

-- Plausible body measurements only.
ALTER TABLE "user_profiles" ADD CONSTRAINT "user_profiles_height_range" CHECK ("height_cm" IS NULL OR "height_cm" BETWEEN 120 AND 230);
ALTER TABLE "user_profiles" ADD CONSTRAINT "user_profiles_weight_range" CHECK ("weight_kg" IS NULL OR "weight_kg" BETWEEN 35 AND 250);

-- Extra profile photos fill slots 1-5 (slot 0 is the main photo on user_profiles).
ALTER TABLE "user_photos" ADD CONSTRAINT "user_photos_position_range" CHECK ("position" BETWEEN 1 AND 5);

-- A moment carries at most four photos.
ALTER TABLE "moment_photos" ADD CONSTRAINT "moment_photos_position_range" CHECK ("position" BETWEEN 0 AND 3);

-- Only photos can be view-once.
ALTER TABLE "messages" ADD CONSTRAINT "messages_view_once_image" CHECK (NOT "view_once" OR "kind" = 'IMAGE');
