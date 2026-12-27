# Inquiry to CRM

```mermaid
sequenceDiagram
    actor B as Buyer
    participant W as Workspace
    participant A as API
    participant D as Database
    actor S as Supplier
    B->>W: Need and consent
    W->>A: lead with a request key
    A->>D: Insert the lead
    D->>D: Trigger creates or finds the contact
    D->>D: Trigger creates a deal at stage new
    D->>D: Trigger writes an inquiry notification
    A-->>W: Inquiry sent
    S->>A: GET /v1/state
    A-->>S: Unread number and the lead
    S->>A: message
    A->>D: Insert the message, trigger notifies the buyer
    S->>A: qualify
    A->>D: Lead is qualified, trigger moves the deal to qualified
    S->>A: track_lead from "Save stage"
    A-->>S: 404 Unknown action (G-02)
    Note over S,A: crm_move works on the server, but no page calls it yet (G-16)
```

Code: `backend/growth/app.js:536-571`, `backend/growth/024.sql:77-112`. Tests: `backend/growth/flow.js:178-224`, `backend/growth/crm-scenario.js`.
