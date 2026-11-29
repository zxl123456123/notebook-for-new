import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_archives_kind" AS ENUM('meeting', 'album');
  CREATE TYPE "public"."enum_team_profile_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__team_profile_v_version_status" AS ENUM('draft', 'published');
  CREATE TABLE "archives" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"kind" "enum_archives_kind" NOT NULL,
  	"title" varchar NOT NULL,
  	"date" timestamp(3) with time zone NOT NULL,
  	"presenter" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "archives_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"resources_id" integer
  );
  
  CREATE TABLE "team_profile_people" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"role" varchar,
  	"bio" varchar,
  	"url" varchar
  );
  
  CREATE TABLE "team_profile_works" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"year" varchar,
  	"summary" varchar,
  	"url" varchar
  );
  
  CREATE TABLE "team_profile" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"introduction" varchar,
  	"_status" "enum_team_profile_status" DEFAULT 'draft',
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "_team_profile_v_version_people" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"role" varchar,
  	"bio" varchar,
  	"url" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_team_profile_v_version_works" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"year" varchar,
  	"summary" varchar,
  	"url" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_team_profile_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"version_introduction" varchar,
  	"version__status" "enum__team_profile_v_version_status" DEFAULT 'draft',
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "archives_id" integer;
  ALTER TABLE "archives_rels" ADD CONSTRAINT "archives_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."archives"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "archives_rels" ADD CONSTRAINT "archives_rels_resources_fk" FOREIGN KEY ("resources_id") REFERENCES "public"."resources"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "team_profile_people" ADD CONSTRAINT "team_profile_people_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."team_profile"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "team_profile_works" ADD CONSTRAINT "team_profile_works_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."team_profile"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_team_profile_v_version_people" ADD CONSTRAINT "_team_profile_v_version_people_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_team_profile_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_team_profile_v_version_works" ADD CONSTRAINT "_team_profile_v_version_works_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_team_profile_v"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "archives_kind_idx" ON "archives" USING btree ("kind");
  CREATE INDEX "archives_date_idx" ON "archives" USING btree ("date");
  CREATE INDEX "archives_updated_at_idx" ON "archives" USING btree ("updated_at");
  CREATE INDEX "archives_created_at_idx" ON "archives" USING btree ("created_at");
  CREATE INDEX "archives_rels_order_idx" ON "archives_rels" USING btree ("order");
  CREATE INDEX "archives_rels_parent_idx" ON "archives_rels" USING btree ("parent_id");
  CREATE INDEX "archives_rels_path_idx" ON "archives_rels" USING btree ("path");
  CREATE INDEX "archives_rels_resources_id_idx" ON "archives_rels" USING btree ("resources_id");
  CREATE INDEX "team_profile_people_order_idx" ON "team_profile_people" USING btree ("_order");
  CREATE INDEX "team_profile_people_parent_id_idx" ON "team_profile_people" USING btree ("_parent_id");
  CREATE INDEX "team_profile_works_order_idx" ON "team_profile_works" USING btree ("_order");
  CREATE INDEX "team_profile_works_parent_id_idx" ON "team_profile_works" USING btree ("_parent_id");
  CREATE INDEX "team_profile__status_idx" ON "team_profile" USING btree ("_status");
  CREATE INDEX "_team_profile_v_version_people_order_idx" ON "_team_profile_v_version_people" USING btree ("_order");
  CREATE INDEX "_team_profile_v_version_people_parent_id_idx" ON "_team_profile_v_version_people" USING btree ("_parent_id");
  CREATE INDEX "_team_profile_v_version_works_order_idx" ON "_team_profile_v_version_works" USING btree ("_order");
  CREATE INDEX "_team_profile_v_version_works_parent_id_idx" ON "_team_profile_v_version_works" USING btree ("_parent_id");
  CREATE INDEX "_team_profile_v_version_version__status_idx" ON "_team_profile_v" USING btree ("version__status");
  CREATE INDEX "_team_profile_v_created_at_idx" ON "_team_profile_v" USING btree ("created_at");
  CREATE INDEX "_team_profile_v_updated_at_idx" ON "_team_profile_v" USING btree ("updated_at");
  CREATE INDEX "_team_profile_v_latest_idx" ON "_team_profile_v" USING btree ("latest");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_archives_fk" FOREIGN KEY ("archives_id") REFERENCES "public"."archives"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_archives_id_idx" ON "payload_locked_documents_rels" USING btree ("archives_id");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "archives_id";
  DROP TABLE "archives_rels";
  DROP TABLE "archives";
  DROP TABLE "team_profile_people", "team_profile_works";
  DROP TABLE "team_profile";
  DROP TABLE "_team_profile_v_version_people", "_team_profile_v_version_works";
  DROP TABLE "_team_profile_v";
  DROP TYPE "public"."enum_archives_kind";
  DROP TYPE "public"."enum_team_profile_status";
  DROP TYPE "public"."enum__team_profile_v_version_status";`)
}
