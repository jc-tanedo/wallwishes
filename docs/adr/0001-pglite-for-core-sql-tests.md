# Use PGlite for Session and Pledge Core SQL tests

Run the production schema and queries against PGlite so local tests exercise PostgreSQL behavior without provisioning a server. Production uses a PostgreSQL connection pool, and event transport across replicas is tested independently of the embedded database.
