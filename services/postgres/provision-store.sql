\set ON_ERROR_STOP on
\getenv store_password STORE_PASSWORD
SELECT pg_advisory_lock(hashtext('pedeo_store_provision'));

SELECT NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'store_app') AS create_role \gset
\if :create_role
    CREATE ROLE store_app LOGIN PASSWORD :'store_password';
\endif

SELECT NOT EXISTS (SELECT FROM pg_database WHERE datname = 'pedeo_store') AS create_db \gset
\if :create_db
    CREATE DATABASE pedeo_store OWNER store_app;
\endif
REVOKE ALL ON DATABASE pedeo_store FROM PUBLIC;
