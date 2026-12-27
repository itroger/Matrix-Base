ALTER TABLE "data_revisions" DROP CONSTRAINT "data_revisions_field_mutable";--> statement-breakpoint
ALTER TABLE "data_revisions" ADD CONSTRAINT "data_revisions_field_mutable" CHECK (length(btrim("data_revisions"."field")) > 0
        AND "data_revisions"."field" <> 'id'
        AND NOT (
          "data_revisions"."entity" IN ('gpuSpecs', 'cpuSpecs', 'motherboardSpecs')
          AND "data_revisions"."field" = 'hardwareId'
        ));