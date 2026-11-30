-- Genel galeri havuzu: etkinliğe bağlı olmayan medya satırlarına izin verir.
ALTER TABLE "event_media" ALTER COLUMN "event_id" DROP NOT NULL;
--> statement-breakpoint
-- Görsel stüdyosuna sanatçı alanı türü eklendi.
ALTER TABLE "visual_designs" DROP CONSTRAINT "visual_designs_kind_valid";
--> statement-breakpoint
ALTER TABLE "visual_designs" ADD CONSTRAINT "visual_designs_kind_valid" CHECK ("visual_designs"."kind" IN ('hero','cover','poster','social','artist'));
