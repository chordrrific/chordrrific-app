CREATE TABLE "PresentationSession" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "ownerId" TEXT NOT NULL,
  "songId" TEXT,
  "view" JSONB NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "appliedRevision" INTEGER NOT NULL DEFAULT 0,
  "displayTabId" TEXT,
  "displayLeaseUntil" DATETIME,
  "controllerTabId" TEXT,
  "controlEpoch" INTEGER NOT NULL DEFAULT 0,
  "expiresAt" DATETIME NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PresentationSession_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PresentationSession_ownerId_key" ON "PresentationSession"("ownerId");
CREATE INDEX "PresentationSession_expiresAt_idx" ON "PresentationSession"("expiresAt");
