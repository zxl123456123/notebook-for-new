import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs) {
  await db.execute(sql`
    CREATE TABLE recent_readers (
      user_id integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
    );
    CREATE TABLE recent_reads (
      user_id integer NOT NULL REFERENCES recent_readers(user_id) ON DELETE CASCADE,
      resource_id integer NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
      viewed_at timestamptz NOT NULL,
      PRIMARY KEY (user_id, resource_id)
    );
    CREATE INDEX recent_reads_user_time ON recent_reads (user_id, viewed_at DESC, resource_id DESC);
    CREATE INDEX recent_reads_expiry ON recent_reads (viewed_at);
  `)
}

export async function down({ db }: MigrateDownArgs) {
  await db.execute(sql`DROP TABLE recent_reads, recent_readers`)
}
