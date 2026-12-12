CREATE TABLE "room_key_envelopes" (
	"room_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"key_version" integer NOT NULL,
	"encrypted_room_key" text NOT NULL,
	CONSTRAINT "room_key_envelopes_room_id_user_id_key_version_pk" PRIMARY KEY("room_id","user_id","key_version")
);
--> statement-breakpoint
DROP INDEX "messages_room_created_idx";--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "key_version" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "room_members" ADD COLUMN "last_read_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "rooms" ADD COLUMN "key_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "rooms" ADD COLUMN "dm_pair_key" text;--> statement-breakpoint
ALTER TABLE "room_key_envelopes" ADD CONSTRAINT "room_key_envelopes_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_key_envelopes" ADD CONSTRAINT "room_key_envelopes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "room_key_envelopes_user_idx" ON "room_key_envelopes" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "messages_room_created_idx" ON "messages" USING btree ("room_id","created_at","id");--> statement-breakpoint
ALTER TABLE "room_members" DROP COLUMN "encrypted_room_key";--> statement-breakpoint
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_dmPairKey_unique" UNIQUE("dm_pair_key");