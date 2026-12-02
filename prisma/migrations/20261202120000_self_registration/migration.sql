PRAGMA foreign_keys=OFF;

CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT,
    "emailVerifiedAt" DATETIME,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "googleSubject" TEXT,
    "isAdmin" BOOLEAN NOT NULL DEFAULT false,
    "exportCollections" BOOLEAN NOT NULL DEFAULT true,
    "exportTags" BOOLEAN NOT NULL DEFAULT true,
    "defaultNotation" TEXT NOT NULL DEFAULT 'solfege',
    "accidentalMode" TEXT NOT NULL DEFAULT 'sharp',
    "defaultInstrument" TEXT NOT NULL DEFAULT 'guitar',
    "defaultChorusMode" TEXT NOT NULL DEFAULT 'label',
    "defaultChordsMode" TEXT NOT NULL DEFAULT 'hidden',
    "defaultChordsSize" INTEGER NOT NULL DEFAULT 100,
    "defaultChordsRows" INTEGER NOT NULL DEFAULT 0,
    "defaultChordsScrollGlow" BOOLEAN NOT NULL DEFAULT true,
    "bisMarkerTemplate" TEXT NOT NULL DEFAULT '%{chordrrific.bis.repeat|(x%{})|(bis)}',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_User" ("id", "email", "passwordHash", "isAdmin", "exportCollections", "exportTags", "defaultNotation", "accidentalMode", "defaultInstrument", "defaultChorusMode", "defaultChordsMode", "defaultChordsSize", "defaultChordsRows", "defaultChordsScrollGlow", "bisMarkerTemplate", "createdAt")
SELECT "id", "email", "passwordHash", "isAdmin", "exportCollections", "exportTags", "defaultNotation", "accidentalMode", "defaultInstrument", "defaultChorusMode", "defaultChordsMode", "defaultChordsSize", "defaultChordsRows", "defaultChordsScrollGlow", "bisMarkerTemplate", "createdAt" FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE UNIQUE INDEX "User_googleSubject_key" ON "User"("googleSubject");

CREATE TABLE "SiteSettings" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "registrationOpen" BOOLEAN NOT NULL DEFAULT true
);
INSERT INTO "SiteSettings" ("id", "registrationOpen") VALUES (1, true);

CREATE TABLE "AuthToken" (
    "tokenHash" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "pendingPasswordHash" TEXT,
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuthToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "AuthToken_userId_kind_idx" ON "AuthToken"("userId", "kind");
CREATE INDEX "AuthToken_expiresAt_idx" ON "AuthToken"("expiresAt");

CREATE TABLE "AuthRateLimit" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "windowStart" DATETIME NOT NULL,
    "count" INTEGER NOT NULL
);

PRAGMA foreign_key_check;
PRAGMA foreign_keys=ON;
