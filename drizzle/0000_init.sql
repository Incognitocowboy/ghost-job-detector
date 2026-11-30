CREATE TABLE "postings" (
	"id" serial PRIMARY KEY NOT NULL,
	"simhash" bigint NOT NULL,
	"company_key" text DEFAULT '' NOT NULL,
	"company" text,
	"title" text,
	"source" text DEFAULT 'paste' NOT NULL,
	"source_url" text,
	"first_seen" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen" timestamp with time zone DEFAULT now() NOT NULL,
	"times_seen" integer DEFAULT 1 NOT NULL,
	"still_open" boolean,
	"last_checked_at" timestamp with time zone,
	"closed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"key" text PRIMARY KEY NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"count" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sightings" (
	"id" serial PRIMARY KEY NOT NULL,
	"posting_id" integer NOT NULL,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reported_posted_at" timestamp with time zone,
	"scam_score" integer NOT NULL,
	"ghost_score" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sightings" ADD CONSTRAINT "sightings_posting_id_postings_id_fk" FOREIGN KEY ("posting_id") REFERENCES "public"."postings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "postings_company_key_idx" ON "postings" USING btree ("company_key");--> statement-breakpoint
CREATE UNIQUE INDEX "postings_source_url_idx" ON "postings" USING btree ("source_url");--> statement-breakpoint
CREATE INDEX "sightings_posting_idx" ON "sightings" USING btree ("posting_id");