ALTER TYPE "public"."domain_entity" ADD VALUE 'technology';--> statement-breakpoint
ALTER TYPE "public"."domain_entity" ADD VALUE 'article';--> statement-breakpoint
ALTER TYPE "public"."domain_entity" ADD VALUE 'marketObservation';--> statement-breakpoint
CREATE TABLE "articles" (
	"id" uuid PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"slug" text NOT NULL,
	"summary" text NOT NULL,
	"body" text NOT NULL,
	"author" text NOT NULL,
	"published_on" date NOT NULL,
	"technology_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "articles_slug_unique" UNIQUE("slug"),
	CONSTRAINT "articles_title_non_empty" CHECK (length(btrim("articles"."title")) > 0),
	CONSTRAINT "articles_slug_format" CHECK ("articles"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "articles_summary_non_empty" CHECK (length(btrim("articles"."summary")) > 0),
	CONSTRAINT "articles_body_non_empty" CHECK (length(btrim("articles"."body")) > 0),
	CONSTRAINT "articles_author_non_empty" CHECK (length(btrim("articles"."author")) > 0)
);
--> statement-breakpoint
CREATE TABLE "market_observations" (
	"id" uuid PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"slug" text NOT NULL,
	"topic" text NOT NULL,
	"summary" text NOT NULL,
	"body" text NOT NULL,
	"analyst" text NOT NULL,
	"observed_on" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "market_observations_slug_unique" UNIQUE("slug"),
	CONSTRAINT "market_observations_title_non_empty" CHECK (length(btrim("market_observations"."title")) > 0),
	CONSTRAINT "market_observations_slug_format" CHECK ("market_observations"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "market_observations_topic_non_empty" CHECK (length(btrim("market_observations"."topic")) > 0),
	CONSTRAINT "market_observations_summary_non_empty" CHECK (length(btrim("market_observations"."summary")) > 0),
	CONSTRAINT "market_observations_body_non_empty" CHECK (length(btrim("market_observations"."body")) > 0),
	CONSTRAINT "market_observations_analyst_non_empty" CHECK (length(btrim("market_observations"."analyst")) > 0)
);
--> statement-breakpoint
CREATE TABLE "technologies" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"category" text NOT NULL,
	"summary" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "technologies_slug_unique" UNIQUE("slug"),
	CONSTRAINT "technologies_name_non_empty" CHECK (length(btrim("technologies"."name")) > 0),
	CONSTRAINT "technologies_slug_format" CHECK ("technologies"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "technologies_category_non_empty" CHECK (length(btrim("technologies"."category")) > 0),
	CONSTRAINT "technologies_summary_non_empty" CHECK (length(btrim("technologies"."summary")) > 0)
);
--> statement-breakpoint
ALTER TABLE "articles" ADD CONSTRAINT "articles_technology_id_technologies_id_fk" FOREIGN KEY ("technology_id") REFERENCES "public"."technologies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "articles_technology_id_idx" ON "articles" USING btree ("technology_id");