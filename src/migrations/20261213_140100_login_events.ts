import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs) {
  await db.execute(sql`
    CREATE TABLE login_events (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      logged_at timestamptz NOT NULL DEFAULT clock_timestamp(),
      source text NOT NULL CHECK (source IN ('local', 'REST'))
    );
    CREATE INDEX login_events_user_time ON login_events (user_id, logged_at DESC, id DESC);
    CREATE INDEX login_events_expiry ON login_events (logged_at);
  `)
}

export async function down({ db }: MigrateDownArgs) {
  await db.execute(sql`DROP TABLE login_events`)
}
