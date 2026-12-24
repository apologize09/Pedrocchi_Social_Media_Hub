-- Public homepage fields saved after a profile URL is read.
ALTER TABLE "creator_platform_accounts" ADD COLUMN "bio" TEXT;
ALTER TABLE "creator_platform_accounts" ADD COLUMN "followerCount" INTEGER;
ALTER TABLE "creator_platform_accounts" ADD COLUMN "followingCount" INTEGER;
ALTER TABLE "creator_platform_accounts" ADD COLUMN "contentCount" INTEGER;
ALTER TABLE "creator_platform_accounts" ADD COLUMN "verified" BOOLEAN;
ALTER TABLE "creator_platform_accounts" ADD COLUMN "profilePublic" BOOLEAN;
ALTER TABLE "creator_platform_accounts" ADD COLUMN "profileFetchedAt" DATETIME;
ALTER TABLE "creator_platform_accounts" ADD COLUMN "profileSource" TEXT;
ALTER TABLE "creator_platform_accounts" ADD COLUMN "profileFetchStatus" TEXT;
