ALTER TABLE "User" ADD COLUMN "useTrash" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "User" ADD COLUMN "trashRetentionDays" INTEGER NOT NULL DEFAULT 30;
CREATE TABLE "TrashItem" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "ownerId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "snapshot" JSONB NOT NULL,
  "deletedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TrashItem_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "TrashItem_ownerId_deletedAt_idx" ON "TrashItem"("ownerId", "deletedAt");
