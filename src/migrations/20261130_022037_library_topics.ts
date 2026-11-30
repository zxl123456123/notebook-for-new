import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

const legacyTopics = sql`(VALUES
  ('writing', '论文写作'),
  ('research', '科研方法'),
  ('meetings', '组会报告'),
  ('onboarding', '入组指南'),
  ('tools', '工具与模板'),
  ('life', '组内生活')
) AS legacy(code, name)`

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    CREATE TABLE "library_topics" (
      "id" serial PRIMARY KEY NOT NULL,
      "name" varchar NOT NULL,
      "legacy_code" varchar,
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );

    CREATE UNIQUE INDEX "library_topics_name_idx" ON "library_topics" USING btree ("name");
    CREATE UNIQUE INDEX "library_topics_legacy_code_idx" ON "library_topics" USING btree ("legacy_code");
    CREATE INDEX "library_topics_updated_at_idx" ON "library_topics" USING btree ("updated_at");
    CREATE INDEX "library_topics_created_at_idx" ON "library_topics" USING btree ("created_at");

    INSERT INTO "library_topics" ("legacy_code", "name")
    SELECT code, name FROM ${legacyTopics};

    ALTER TABLE "resources" ADD COLUMN "topic_ref_id" integer;
    UPDATE "resources" AS resource SET "topic_ref_id" = topic.id
    FROM "library_topics" AS topic WHERE resource.topic::text = topic.legacy_code;

    DO $$
    BEGIN
      IF EXISTS (SELECT 1 FROM "resources" WHERE "topic_ref_id" IS NULL) THEN
        RAISE EXCEPTION 'A resource has no matching legacy topic';
      END IF;
    END $$;

    ALTER TABLE "resources"
      ALTER COLUMN "topic" DROP NOT NULL,
      ADD CONSTRAINT "resources_topic_ref_id_library_topics_id_fk"
        FOREIGN KEY ("topic_ref_id") REFERENCES "public"."library_topics"("id") ON DELETE SET NULL;
    CREATE INDEX "resources_topic_ref_idx" ON "resources" USING btree ("topic_ref_id");

    ALTER TABLE "payload_locked_documents_rels"
      ADD COLUMN "library_topics_id" integer,
      ADD CONSTRAINT "payload_locked_documents_rels_library_topics_fk"
        FOREIGN KEY ("library_topics_id") REFERENCES "public"."library_topics"("id") ON DELETE CASCADE;
    CREATE INDEX "payload_locked_documents_rels_library_topics_id_idx"
      ON "payload_locked_documents_rels" USING btree ("library_topics_id");
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    LOCK TABLE "resources", "library_topics" IN ACCESS EXCLUSIVE MODE;
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1 FROM "library_topics" AS topic
        FULL JOIN ${legacyTopics} ON legacy.code = topic.legacy_code
        WHERE topic.name IS DISTINCT FROM legacy.name
      ) OR EXISTS (
        SELECT 1 FROM "resources" AS resource
        LEFT JOIN "library_topics" AS topic ON topic.id = resource.topic_ref_id
        WHERE resource.topic IS NULL OR topic.id IS NULL
          OR topic.legacy_code IS DISTINCT FROM resource.topic::text
      ) THEN
        RAISE EXCEPTION 'Library topic rollback would discard data';
      END IF;
    END $$;

    ALTER TABLE "resources"
      ALTER COLUMN "topic" SET NOT NULL,
      DROP COLUMN "topic_ref_id";
    ALTER TABLE "payload_locked_documents_rels"
      DROP COLUMN "library_topics_id";
    DROP TABLE "library_topics";
  `)
}
