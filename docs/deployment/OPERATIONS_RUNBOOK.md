# Growth operations

Load the [project environment and helper](DEPLOYMENT_GUIDE.md). Check `dc ps`, then `curl -fsS http://127.0.0.1:4317/health`. The image probes every five seconds and marks the app unhealthy after twelve consecutive failures. Monitoring is local and manual. No external alerts are configured.

For a timestamped JSON status record, run the following while the app is running.

```sh
dc exec -T app node -e '
fetch("http://127.0.0.1:4317/health",{signal:AbortSignal.timeout(3000)})
.then(r=>r.status).catch(()=>0).then(status=>{
  const ok=status>=200 && status<300
  console.log(JSON.stringify({time:new Date().toISOString(),service:"growth",status,ok}))
  process.exitCode=ok?0:1
})'
```

Status zero means the request failed. Inspect `dc logs --timestamps --tail 100 app db` locally. App logs rotate at 10 MB with three files. Redact secrets, cookies and personal information before sharing any excerpt.

| Symptom | Response |
| --- | --- |
| Database unhealthy | Check disk space and original credentials. Run `dc exec -T db psql -X -c 'select 1'`. Changing the environment file does not rotate an initialized database password. |
| Missing tables or failed login | Confirm project name and check `dc exec -T db psql -X -c 'select count(*) from growth.members'`. Check the seed exit status and original demo password. Avoid reseeding an active database. |
| Port busy | Stop the other demo using 4317. Keep the loopback binding. |
| Repeated server errors | Record time, revision and failing operation. Stop writes, inspect logs and follow the [rollback plan](ROLLBACK_PLAN.md). |
| Scan failure | Review the affected package or file. Revoke exposed credentials, replace compromised demo instances and rerun checks after remediation. |
