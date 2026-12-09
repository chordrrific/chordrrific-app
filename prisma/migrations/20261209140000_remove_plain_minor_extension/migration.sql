UPDATE "User"
SET "minorChordExtensions" = (
  SELECT json_group_array(value)
  FROM (
    SELECT value
    FROM json_each("User"."minorChordExtensions")
    WHERE value <> 'm'
    ORDER BY CAST(key AS INTEGER)
  )
)
WHERE "minorChordExtensions" IS NOT NULL;
