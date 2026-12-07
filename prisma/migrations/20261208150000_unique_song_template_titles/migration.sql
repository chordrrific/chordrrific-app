BEGIN TRANSACTION;
CREATE UNIQUE INDEX "SongTemplate_ownerId_title_key" ON "SongTemplate"("ownerId", "title");
CREATE UNIQUE INDEX "SongTemplate_global_title_key" ON "SongTemplate"("title") WHERE "ownerId" IS NULL;
DROP INDEX "SongTemplate_ownerId_title_idx";
COMMIT;
