-- Clean DB before deploy (removes only conversion history; schemas stay)
-- Run: psql json_converter -f server/database/clean_db.sql

TRUNCATE conversions;
