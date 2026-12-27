# Authentication: current journey

A person opens an account, signs in, recovers access and protects the account. Journeys: AUTH-01 to AUTH-07. The steps are in the [coverage matrix](../JOURNEY_COVERAGE_MATRIX.csv). Gap numbers refer to [GAPS](../GAPS.md). Target: [TO_BE](../TO_BE/authentication.md).

```mermaid
flowchart TD
    reg[Register] --> mail[Email with a token]
    mail -->|no link, G-36| confirm[Enter the token]
    signin[Sign in] --> code{Factor enrolled?}
    code -->|no| discover[Discover]
    code -->|yes| factor[Code or recovery code]
    factor --> discover
    factor -->|both lost, G-08| locked[Dead end]
    signin --> recover[Recover]
    recover -->|disabled member gets 500, G-17| locked2[Dead end]
    recover --> reset[Reset password]
    reset --> signin
    invite[Invitation email] --> join[Join team]
    join -->|address has an account, G-24| locked3[Dead end]
    join --> signin
```

## Dead ends

- Lost authenticator and lost recovery codes (G-08).
- An invitation to an address that already has an account (G-24).
- A disabled member gets a server error on Recover (G-17).

## Missing screens

- No page to change email, password or name while signed in.
- No list of open sessions.

## Duplicate actions

- Email and password again after registration when the session has ended.
- A token must be copied by hand from the email (G-36).

## Missing recovery

- An expired session drops the user on Discover without a message (G-35).
- A new staff account cannot enroll its first factor (G-08).

## Works well

- A wrong password and an unknown address give the same answer.
- A password reset ends all sessions and does not remove the factor.
