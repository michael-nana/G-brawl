ALTER TYPE "PointReason" ADD VALUE IF NOT EXISTS 'AVATAR_PURCHASE';

ALTER TABLE "Avatar" ADD COLUMN "price" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "AvatarOwnership" (
  "userId" TEXT NOT NULL,
  "avatarId" TEXT NOT NULL,
  "purchasedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AvatarOwnership_pkey" PRIMARY KEY ("userId", "avatarId"),
  CONSTRAINT "AvatarOwnership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AvatarOwnership_avatarId_fkey" FOREIGN KEY ("avatarId") REFERENCES "Avatar"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "AvatarOwnership_avatarId_idx" ON "AvatarOwnership"("avatarId");

-- Preserve avatars already equipped when the ownership system is introduced.
INSERT INTO "AvatarOwnership" ("userId", "avatarId")
SELECT "id", "avatarId" FROM "User" WHERE "avatarId" IS NOT NULL
ON CONFLICT DO NOTHING;
