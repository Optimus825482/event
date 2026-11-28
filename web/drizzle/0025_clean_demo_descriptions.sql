-- Etkinlik açıklamalarındaki "temsili demo etkinliği" ibaresini canlı konser metnine günceller.
UPDATE "events"
SET "description" = 'Merit Royal Diamond · canlı konser'
WHERE "description" = 'Merit Royal Diamond · temsili demo etkinliği';
