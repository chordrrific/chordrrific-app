ALTER TABLE "User" ADD COLUMN "showTranspose" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "User" ADD COLUMN "showInitialTranspose" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "showTransposeArrow" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "User" ADD COLUMN "transposeTextTemplate" TEXT NOT NULL DEFAULT '%{transpose}';
