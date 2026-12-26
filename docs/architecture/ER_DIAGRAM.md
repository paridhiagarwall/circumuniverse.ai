# ER DIAGRAM

```mermaid
erDiagram
 ORGANIZATIONS ||--o{ MEMBERS : employs
 MEMBERS ||--o{ SESSIONS : opens
 MEMBERS ||--o{ EVENTS : triggers
 ORGANIZATIONS ||--o{ LISTINGS : sells
 LISTINGS ||--o{ CAMPAIGNS : promotes
 LISTINGS ||--o{ LEADS : receives
 CAMPAIGNS o|--o{ LEADS : attributes
 MEMBERS ||--o{ LEADS : contacts
 ORGANIZATIONS ||--o{ REQUESTS : issues
 REQUESTS ||--o{ QUOTES : receives
 ORGANIZATIONS ||--o{ QUOTES : offers
 QUOTES ||--o| ORDERS : wins
 REQUESTS ||--o| ORDERS : closes
 ORGANIZATIONS ||--o{ PAYMENTS : simulates
```
