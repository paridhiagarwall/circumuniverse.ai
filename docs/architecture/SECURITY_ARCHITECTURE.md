# SECURITY ARCHITECTURE

Trust boundaries include untrusted browser input, same-origin sessions, internal role privileges, database credentials and synthetic billing. Protect passwords with bcrypt and 72-byte input cap. Random session material is stored as a SHA-256 digest and expires in eight hours. Strict SameSite cookies, Helmet and a required custom header reduce browser-origin risks. Local HTTP lacks Secure cookies. Never expose the sandbox.

Authorization executes before mutations. Denials record actor, org and target when supplied. No raw payment data, SMTP or file upload. Review [baseline](../audit/SECURITY_BASELINE.md) separately for legacy risks. Before staging require hardened cookie transport, authenticated recovery, MFA for privileged accounts, secure role provisioning, stronger validation of company identity, audit retention, least privilege, dependency remediation and independent release review.
