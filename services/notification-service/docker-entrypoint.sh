#!/bin/sh
set -e

# Apply any pending Prisma migrations to this service's own database, then start the app.
echo "{\"level\":\"info\",\"message\":\"running prisma migrate deploy\"}"
./node_modules/.bin/prisma migrate deploy

# exec so node becomes PID 1 and receives SIGTERM from docker stop.
exec "$@"
