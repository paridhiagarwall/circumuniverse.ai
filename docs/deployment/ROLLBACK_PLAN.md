# Growth rollback

Before an update, load the [Compose helper](DEPLOYMENT_GUIDE.md), record the project name and source revision, and take a [verified backup](BACKUP_AND_RESTORE.md). Preserve the running image under a unique local tag.

```sh
previous=$(docker inspect --format '{{.Image}}' "$(dc ps -q app)")
docker tag "$previous" "growth-local:before-$(date +%Y%m%d%H%M%S)"
echo "$previous"
```

If health, login or a critical flow regresses, stop writes with `dc stop app` and retain redacted logs. For unchanged schema and compatible data, restore the recorded image ID in the same project.

```sh
docker tag "$previous" "${COMPOSE_PROJECT_NAME}-app" &&
dc up -d --no-build --force-recreate --no-deps --wait app &&
curl -fsS http://127.0.0.1:4317/health
```

Confirm the running image matches the recorded ID and verify login. If data or schema changed incompatibly, follow the separate-project restore procedure with matching source. Keep the failed volume for investigation. Changes since the backup will be absent from the recovered copy. Never attempt an in-place schema reversal or remove volumes without explicit approval.
