# Back up and restore Growth

Use the [Compose setup](DEPLOYMENT_GUIDE.md) in the original project shell. Back up daily while active and before changing versions. Keep seven successful daily copies on encrypted local storage outside the checkout. Protect the corresponding environment file separately. Dumps contain account hashes and session data.

```sh
umask 077
backup=$(mktemp "$HOME/growth.dump.XXXXXXXX")
dc exec -T db pg_dump -Fc --no-owner --no-acl > "$backup" &&
  dc exec -T db pg_restore --list < "$backup" > /dev/null &&
  shasum -a 256 "$backup" > "$backup.sha256"
```

Only accept a successful chain. Record the source revision, image ID, project name and dump path together. A directory listing alone cannot verify recoverability.

## Restore drill

Use a trusted archive and the matching application version. Set backup to its absolute path if using another shell. Stop the original app to release 4317. Restore into a new Compose project with the same credentials and an empty volume. Skip migration and seed.

```sh
shasum -a 256 -c "$backup.sha256" &&
dc stop app &&
(
  set -e
  export COMPOSE_PROJECT_NAME="growth-restore-$(openssl rand -hex 6)"
  echo "$COMPOSE_PROJECT_NAME"
  dc up -d --wait db
  dc exec -T db pg_restore --exit-on-error --single-transaction --no-owner --no-acl -d growth < "$backup"
  dc exec -T db psql -X -c 'select count(*) from growth.members'
  dc up -d --build --wait app
  curl -fsS http://127.0.0.1:4317/health
)
```

Record the printed project name. Verify login and a known record. The parent shell still targets the original project. For a drill, stop the restored project with `docker compose -p PRINTED_NAME -f growth/compose.yaml stop` using its actual name, then run `dc start app`. For recovery, export the printed COMPOSE_PROJECT_NAME in the parent shell and keep using the original credential file. Preserve both volumes until recovery is confirmed.
