# TS-VENUE-ONB-01I — Physical gateway reliability and pilot qualification

This candidate reconciles the 01H discovery branch with the independently developed 01J durability work (review commit 14b737667db2e315609689dbe150d47452ac1113). No new dependencies, hardware purchase, hosted migrations, real venue data or deployment. Branch automatic Vercel deployment disabled.

## Isolated lab (Mac/Linux, Node 24)
From the repo root run `node --test --experimental-strip-types tests/gateway-enrollment.test.ts tests/gateway-discovery.test.ts tests/gateway-identity-durability.test.ts tests/gateway-reliability.test.ts`. Fixtures use private temp directories, synthetic secrets and loopback only. This verifies SIGKILL during storage checkpoints, atomic no-overwrite, recovery after lost claim response, retry on 503, configured transport label after process restart, revocation, scope mismatch, no secret output and 01H discovery request preservation. A 24-hour **virtual clock** regression tests bounded retry and no historical replay; it is not a continuous wall-clock soak or physical power test. Run full CI separately for release.

## Physical acceptance (not executed by automated tests)
Use approved permanent device with a dedicated non-root account, pre-provisioned durable filesystem, private directory (0700) and credentials (0600), supervisor that restarts unexpected failures but holds revoked identities for operator review, and isolated staging project using fictional tenant/asset IDs. No real equipment control. Record device/OS/software version, test start/end, pass/fail, unexpected reboots, heartbeat receive timestamps and recovery intervals without tokens or private endpoints. Never put credentials in the evidence log.

| Test | Acceptance |
|---|---|
| Pair/restart | Pair once; no duplicate identity; same credential after clean restart and lost response. |
| Abrupt power removal | Repeated cuts before/after durable identity publication and during reporting; no corrupt final identity; recover or fail closed. |
| Power restore | Supervisor restarts under approved OS policy; reporting resumes; no credential overwrite. |
| Network loss | Disconnect for 5 and 30 minutes; backoff max 60 seconds; no historical heartbeat replay; accurate stale indicator after 120 seconds. |
| Transport | Verify actual OS routing/failover for installed Ethernet/Wi-Fi/cellular paths, including return to primary. Label is explicitly configured, not route detection. |
| Revocation | Revoke during outage and while online; rejected identity stops; new identity only via authorized replacement. |
| Scope | Two synthetic tenants; no cross-gateway data or discovery; exact locally authorized target only. |
| 24-hour wall-clock soak | Record heartbeats, outages, memory/disk/CPU and recovery; zero unauthorized calls or credential exposures; no unplanned termination. |
| Pilot signoff | Venue owner, engineering and QA/security sign off on device, power/network and vendor interface. |

Use Manhattan Junior High as proposed software-only baseline (no required gateway), New Lenox Baseball for mixed-field qualification and Crossroads for verified scoreboard integration readiness. These are proposed profiles, not installed or validated pilots. Production promotion and hardware procurement require separate approval. Real OS failover, macOS execution and continuous soak remain pending unless actual evidence is attached.
