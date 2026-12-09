-- Migrate old accounts to the unified score. Previously the leaderboard showed
-- lifetimePoints while the wallet showed balance, so keep the higher value as
-- the initial score before removing the duplicate counter.
UPDATE "User"
SET "balance" = GREATEST("balance", "lifetimePoints");

DROP INDEX IF EXISTS "User_lifetimePoints_idx";
CREATE INDEX "User_balance_idx" ON "User"("balance");
ALTER TABLE "User" DROP COLUMN "lifetimePoints";
