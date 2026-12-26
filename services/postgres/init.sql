\set ON_ERROR_STOP on

REVOKE CONNECT ON DATABASE postgres, template1 FROM PUBLIC;

\getenv password ORDERS_PASSWORD
CREATE ROLE orders_app LOGIN PASSWORD :'password';
CREATE DATABASE pedeo_orders OWNER orders_app;
REVOKE ALL ON DATABASE pedeo_orders FROM PUBLIC;

\getenv password MESSAGES_PASSWORD
CREATE ROLE messages_app LOGIN PASSWORD :'password';
CREATE DATABASE pedeo_messages OWNER messages_app;
REVOKE ALL ON DATABASE pedeo_messages FROM PUBLIC;

\getenv password USERS_PASSWORD
CREATE ROLE users_app LOGIN PASSWORD :'password';
CREATE DATABASE pedeo_users OWNER users_app;
REVOKE ALL ON DATABASE pedeo_users FROM PUBLIC;
