DELETE FROM "Tag"
WHERE NOT EXISTS (
  SELECT 1 FROM "SongTag" WHERE "SongTag"."tagId" = "Tag"."id"
);

DELETE FROM "Collection"
WHERE NOT EXISTS (
  SELECT 1 FROM "CollectionSong" WHERE "CollectionSong"."collectionId" = "Collection"."id"
);
