BEGIN;
SET LOCAL statement_timeout = '90s';
DELETE FROM recent_reads WHERE viewed_at <= now() - interval '720 hours';
DELETE FROM login_events WHERE logged_at <= now() - interval '720 hours';
COMMIT;
