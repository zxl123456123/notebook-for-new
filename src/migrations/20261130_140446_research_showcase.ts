import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_research_works_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__research_works_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum_research_directions_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__research_directions_v_version_status" AS ENUM('draft', 'published');
  CREATE TABLE "research_works" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"short_title" varchar,
  	"summary" varchar,
  	"year" varchar,
  	"venue" varchar,
  	"url" varchar,
  	"source_key" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"_status" "enum_research_works_status" DEFAULT 'draft'
  );
  
  CREATE TABLE "_research_works_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_title" varchar,
  	"version_short_title" varchar,
  	"version_summary" varchar,
  	"version_year" varchar,
  	"version_venue" varchar,
  	"version_url" varchar,
  	"version_source_key" varchar,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"version__status" "enum__research_works_v_version_status" DEFAULT 'draft',
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean
  );
  
  CREATE TABLE "research_directions_entries" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"work_id" integer,
  	"summary_override" varchar
  );
  
  CREATE TABLE "research_directions" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"summary" varchar,
  	"sort_order" numeric DEFAULT 0,
  	"featured_count" numeric DEFAULT 2,
  	"source_key" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"_status" "enum_research_directions_status" DEFAULT 'draft'
  );
  
  CREATE TABLE "_research_directions_v_version_entries" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"work_id" integer,
  	"summary_override" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_research_directions_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_title" varchar,
  	"version_summary" varchar,
  	"version_sort_order" numeric DEFAULT 0,
  	"version_featured_count" numeric DEFAULT 2,
  	"version_source_key" varchar,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"version__status" "enum__research_directions_v_version_status" DEFAULT 'draft',
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "research_works_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "research_directions_id" integer;
  ALTER TABLE "_research_works_v" ADD CONSTRAINT "_research_works_v_parent_id_research_works_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."research_works"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "research_directions_entries" ADD CONSTRAINT "research_directions_entries_work_id_research_works_id_fk" FOREIGN KEY ("work_id") REFERENCES "public"."research_works"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "research_directions_entries" ADD CONSTRAINT "research_directions_entries_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."research_directions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_research_directions_v_version_entries" ADD CONSTRAINT "_research_directions_v_version_entries_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_research_directions_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_research_directions_v_version_entries" ADD CONSTRAINT "_research_directions_v_version_entries_work_id_rese_81cef676_fk" FOREIGN KEY ("work_id") REFERENCES "public"."research_works"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_research_directions_v" ADD CONSTRAINT "_research_directions_v_parent_id_research_directions_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."research_directions"("id") ON DELETE set null ON UPDATE no action;
  CREATE UNIQUE INDEX "research_works_source_key_idx" ON "research_works" USING btree ("source_key");
  CREATE INDEX "research_works_updated_at_idx" ON "research_works" USING btree ("updated_at");
  CREATE INDEX "research_works_created_at_idx" ON "research_works" USING btree ("created_at");
  CREATE INDEX "research_works__status_idx" ON "research_works" USING btree ("_status");
  CREATE INDEX "_research_works_v_parent_idx" ON "_research_works_v" USING btree ("parent_id");
  CREATE INDEX "_research_works_v_version_version_source_key_idx" ON "_research_works_v" USING btree ("version_source_key");
  CREATE INDEX "_research_works_v_version_version_updated_at_idx" ON "_research_works_v" USING btree ("version_updated_at");
  CREATE INDEX "_research_works_v_version_version_created_at_idx" ON "_research_works_v" USING btree ("version_created_at");
  CREATE INDEX "_research_works_v_version_version__status_idx" ON "_research_works_v" USING btree ("version__status");
  CREATE INDEX "_research_works_v_created_at_idx" ON "_research_works_v" USING btree ("created_at");
  CREATE INDEX "_research_works_v_updated_at_idx" ON "_research_works_v" USING btree ("updated_at");
  CREATE INDEX "_research_works_v_latest_idx" ON "_research_works_v" USING btree ("latest");
  CREATE INDEX "research_directions_entries_order_idx" ON "research_directions_entries" USING btree ("_order");
  CREATE INDEX "research_directions_entries_parent_id_idx" ON "research_directions_entries" USING btree ("_parent_id");
  CREATE INDEX "research_directions_entries_work_idx" ON "research_directions_entries" USING btree ("work_id");
  CREATE UNIQUE INDEX "research_directions_source_key_idx" ON "research_directions" USING btree ("source_key");
  CREATE INDEX "research_directions_updated_at_idx" ON "research_directions" USING btree ("updated_at");
  CREATE INDEX "research_directions_created_at_idx" ON "research_directions" USING btree ("created_at");
  CREATE INDEX "research_directions__status_idx" ON "research_directions" USING btree ("_status");
  CREATE INDEX "_research_directions_v_version_entries_order_idx" ON "_research_directions_v_version_entries" USING btree ("_order");
  CREATE INDEX "_research_directions_v_version_entries_parent_id_idx" ON "_research_directions_v_version_entries" USING btree ("_parent_id");
  CREATE INDEX "_research_directions_v_version_entries_work_idx" ON "_research_directions_v_version_entries" USING btree ("work_id");
  CREATE INDEX "_research_directions_v_parent_idx" ON "_research_directions_v" USING btree ("parent_id");
  CREATE INDEX "_research_directions_v_version_version_source_key_idx" ON "_research_directions_v" USING btree ("version_source_key");
  CREATE INDEX "_research_directions_v_version_version_updated_at_idx" ON "_research_directions_v" USING btree ("version_updated_at");
  CREATE INDEX "_research_directions_v_version_version_created_at_idx" ON "_research_directions_v" USING btree ("version_created_at");
  CREATE INDEX "_research_directions_v_version_version__status_idx" ON "_research_directions_v" USING btree ("version__status");
  CREATE INDEX "_research_directions_v_created_at_idx" ON "_research_directions_v" USING btree ("created_at");
  CREATE INDEX "_research_directions_v_updated_at_idx" ON "_research_directions_v" USING btree ("updated_at");
  CREATE INDEX "_research_directions_v_latest_idx" ON "_research_directions_v" USING btree ("latest");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_research_works_fk" FOREIGN KEY ("research_works_id") REFERENCES "public"."research_works"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_research_directions_fk" FOREIGN KEY ("research_directions_id") REFERENCES "public"."research_directions"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_research_works_id_idx" ON "payload_locked_documents_rels" USING btree ("research_works_id");
  CREATE INDEX "payload_locked_documents_rels_research_directions_id_idx" ON "payload_locked_documents_rels" USING btree ("research_directions_id");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    LOCK TABLE research_directions, research_works, _research_directions_v, _research_works_v IN ACCESS EXCLUSIVE MODE;
    DO $$
    BEGIN
      IF EXISTS (SELECT 1 FROM research_directions) OR EXISTS (SELECT 1 FROM research_works)
        OR EXISTS (SELECT 1 FROM _research_directions_v) OR EXISTS (SELECT 1 FROM _research_works_v) THEN
        RAISE EXCEPTION 'Research showcase rollback would discard content or versions';
      END IF;
    END $$;

    ALTER TABLE payload_locked_documents_rels DROP COLUMN research_directions_id, DROP COLUMN research_works_id;
    DROP TABLE _research_directions_v_version_entries, research_directions_entries;
    DROP TABLE _research_directions_v, _research_works_v;
    DROP TABLE research_directions, research_works;
    DROP TYPE enum_research_directions_status, enum__research_directions_v_version_status;
    DROP TYPE enum_research_works_status, enum__research_works_v_version_status;
  `)
}
