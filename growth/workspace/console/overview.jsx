import { Loaded, money, useCommand } from "../ui.jsx";
import { Stats } from "./parts.jsx";
import { time, words } from "./text.js";
export function Overview({ api }) {
  const state = useCommand(api, "overview");
  return (
    <Loaded state={state}>
      {(d) => (
        <>
          <section>
            <h2>Work to do</h2>
            <Stats items={[["Pending verifications", d.pending_verifications], ["Open tickets", d.open_tickets], ["Open approvals", d.open_approvals], ["Open refunds", d.open_refunds]]} />
          </section>
          <section>
            <h2>Marketplace</h2>
            <Stats items={[["Live listings", d.live_listings], ["Open requests", d.open_requests]]} />
            <h3 style={{ marginTop: 20 }}>Organizations</h3>
            {d.organizations.length ? (
              <Stats items={d.organizations.map((o) => [`${words(o.kind)}s, ${o.status}`, o.total])} />
            ) : <p>No organizations have registered.</p>}
          </section>
          {"mrr_contracted" in d && (
            <section>
              <h2>Plans</h2>
              <Stats items={[["Active paid plans", d.active_paid_plans], ["Contracted monthly value", money(d.mrr_contracted)]]} />
              <p style={{ marginTop: 14 }}>This is the monthly price of all active plans. It is not collected money.</p>
            </section>
          )}
          <button onClick={state.reload}>Refresh</button>
        </>
      )}
    </Loaded>
  );
}
export function SystemHealth({ api }) {
  const state = useCommand(api, "system_health");
  return (
    <Loaded state={state}>
      {(d) => (
        <>
          <section>
            <h2>Scheduled jobs</h2>
            {d.jobs.length ? d.jobs.map((job) => (
              <article key={job.name}>
                <h3>{words(job.name)}</h3>
                <p>{job.runs} runs and {job.failures} failures in 24 hours · Last start {time(job.last_started)} · Last success {time(job.last_success)}</p>
              </article>
            )) : <p>No job has run yet.</p>}
          </section>
          <section>
            <h2>Email queue</h2>
            <Stats items={[["Waiting", d.outbox.waiting], ["Retrying", d.outbox.retrying], ["Stopped after 5 attempts", d.outbox.stopped]]} />
            {d.outbox.oldest && <p style={{ marginTop: 14 }}>Oldest message: {time(d.outbox.oldest)}</p>}
          </section>
          <section>
            <h2>Payment provider events</h2>
            <Stats items={[["Waiting", d.provider_events.waiting], ["Retrying", d.provider_events.retrying], ["Failed", d.provider_events.failed]]} />
          </section>
          <button onClick={state.reload}>Refresh</button>
        </>
      )}
    </Loaded>
  );
}
