create extension if not exists pg_cron;
select cron.schedule('gate-retention','15 4 * * *','select gate.cleanup()');
