ALTER TABLE "User" ADD COLUMN "preserveCreationDate" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "User" ADD COLUMN "preserveModificationDate" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "User" ADD COLUMN "preserveImportationDate" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "User" ADD COLUMN "timeZone" TEXT NOT NULL DEFAULT 'local';
ALTER TABLE "Song" ADD COLUMN "importedAt" DATETIME;

-- SongTag already contains the tags of existing songs. Remove transfer-only
-- directives from stored ChordPro without changing song modification dates.
WITH RECURSIVE lines(songId, rest, line, lineNumber) AS (
  SELECT id, replace(content, char(13) || char(10), char(10)) || char(10), '', 0 FROM "Song"
  UNION ALL
  SELECT songId,
    substr(rest, instr(rest, char(10)) + 1),
    substr(rest, 1, instr(rest, char(10)) - 1),
    lineNumber + 1
  FROM lines WHERE rest != ''
), kept AS (
  SELECT songId, line, lineNumber FROM lines
  WHERE lineNumber > 0 AND NOT (
    lower(trim(line, ' ' || char(9) || char(13))) LIKE '{tag:%}' OR
    lower(trim(line, ' ' || char(9) || char(13))) LIKE '{tag %}' OR
    lower(trim(line, ' ' || char(9) || char(13))) LIKE '{meta creation_date %}' OR
    lower(trim(line, ' ' || char(9) || char(13))) LIKE '{meta: creation_date %}' OR
    lower(trim(line, ' ' || char(9) || char(13))) LIKE '{meta:creation_date %}' OR
    lower(trim(line, ' ' || char(9) || char(13))) LIKE '{meta modification_date %}' OR
    lower(trim(line, ' ' || char(9) || char(13))) LIKE '{meta: modification_date %}' OR
    lower(trim(line, ' ' || char(9) || char(13))) LIKE '{meta:modification_date %}' OR
    lower(trim(line, ' ' || char(9) || char(13))) LIKE '{meta importation_date %}' OR
    lower(trim(line, ' ' || char(9) || char(13))) LIKE '{meta: importation_date %}' OR
    lower(trim(line, ' ' || char(9) || char(13))) LIKE '{meta:importation_date %}'
  )
)
UPDATE "Song" SET content = (
  SELECT group_concat(line, char(10)) FROM (
    SELECT line FROM kept WHERE songId = "Song".id ORDER BY lineNumber
  )
);
