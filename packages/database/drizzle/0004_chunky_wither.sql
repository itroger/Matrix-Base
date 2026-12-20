CREATE TABLE "audit_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"actor_id" uuid NOT NULL,
	"actor_role" text NOT NULL,
	"action" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text NOT NULL,
	"summary" text NOT NULL,
	"details" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "audit_events_actor_role_valid" CHECK ("audit_events"."actor_role" IN ('submitter', 'reviewer', 'admin')),
	CONSTRAINT "audit_events_action_non_empty" CHECK (length(btrim("audit_events"."action")) > 0),
	CONSTRAINT "audit_events_target_type_non_empty" CHECK (length(btrim("audit_events"."target_type")) > 0),
	CONSTRAINT "audit_events_target_id_non_empty" CHECK (length(btrim("audit_events"."target_id")) > 0),
	CONSTRAINT "audit_events_summary_non_empty" CHECK (length(btrim("audit_events"."summary")) > 0)
);
--> statement-breakpoint
CREATE TABLE "revision_comments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"revision_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"author_role" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "revision_comments_author_role_valid" CHECK ("revision_comments"."author_role" IN ('submitter', 'reviewer', 'admin')),
	CONSTRAINT "revision_comments_body_non_empty" CHECK (length(btrim("revision_comments"."body")) > 0 AND char_length("revision_comments"."body") <= 4000)
);
--> statement-breakpoint
ALTER TABLE "revision_comments" ADD CONSTRAINT "revision_comments_revision_id_data_revisions_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."data_revisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_events_created_at_idx" ON "audit_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "audit_events_action_idx" ON "audit_events" USING btree ("action");--> statement-breakpoint
CREATE INDEX "audit_events_target_id_idx" ON "audit_events" USING btree ("target_id");--> statement-breakpoint
CREATE INDEX "revision_comments_revision_id_idx" ON "revision_comments" USING btree ("revision_id");--> statement-breakpoint
CREATE INDEX "revision_comments_created_at_idx" ON "revision_comments" USING btree ("created_at");