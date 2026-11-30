ALTER TABLE "User" ADD COLUMN "defaultNotation" TEXT NOT NULL DEFAULT 'solfege';
ALTER TABLE "User" ADD COLUMN "accidentalMode" TEXT NOT NULL DEFAULT 'sharp';
ALTER TABLE "User" ADD COLUMN "defaultInstrument" TEXT NOT NULL DEFAULT 'guitar';
ALTER TABLE "User" ADD COLUMN "defaultChorusMode" TEXT NOT NULL DEFAULT 'label';
ALTER TABLE "User" ADD COLUMN "bisMarkerTemplate" TEXT NOT NULL DEFAULT '%{chordrrific.bis.repeat|(x%{})|(bis)}';
