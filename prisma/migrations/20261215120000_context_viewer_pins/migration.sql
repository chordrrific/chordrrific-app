ALTER TABLE "CollectionSong" ADD COLUMN "pinnedTone" INTEGER;
ALTER TABLE "CollectionSong" ADD COLUMN "pinnedNotation" TEXT;
ALTER TABLE "CollectionSong" ADD COLUMN "pinnedInstrument" TEXT;
ALTER TABLE "CollectionSong" ADD COLUMN "pinnedChorusMode" TEXT;
ALTER TABLE "CollectionSong" ADD COLUMN "pinnedChordsMode" TEXT;
ALTER TABLE "CollectionSong" ADD COLUMN "pinnedChordsSize" INTEGER;
ALTER TABLE "CollectionSong" ADD COLUMN "pinnedChordsRows" INTEGER;
ALTER TABLE "CollectionSong" ADD COLUMN "pinnedChordsScrollGlow" BOOLEAN;

ALTER TABLE "SongTag" ADD COLUMN "pinnedTone" INTEGER;
ALTER TABLE "SongTag" ADD COLUMN "pinnedNotation" TEXT;
ALTER TABLE "SongTag" ADD COLUMN "pinnedInstrument" TEXT;
ALTER TABLE "SongTag" ADD COLUMN "pinnedChorusMode" TEXT;
ALTER TABLE "SongTag" ADD COLUMN "pinnedChordsMode" TEXT;
ALTER TABLE "SongTag" ADD COLUMN "pinnedChordsSize" INTEGER;
ALTER TABLE "SongTag" ADD COLUMN "pinnedChordsRows" INTEGER;
ALTER TABLE "SongTag" ADD COLUMN "pinnedChordsScrollGlow" BOOLEAN;
