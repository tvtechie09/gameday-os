# TS-VENUE-ONB-01J — Integrated release candidate and extended reliability

Candidate starts on 01I (ffccb215598c2c1175e50f1a38b3d41329e77b1e), which includes 01H discovery and reconciled the existing 01J review storage changes. Original review branch is preserved. Automatic Vercel deployment disabled for this exact feature branch. No dependency, hosted DB, production, hardware or live vendor changes.

## Real-time isolated soak (MacBook / Mac mini / Linux, Node 24)
Run from the candidate repository root. The harness launches the actual heartbeat agent child, a loopback-only HTTP simulator and a private synthetic identity. It never uses production URLs, credentials, OS route changes, or real customer equipment. The first heartbeat receives a synthetic 503; subsequent 90-second 503 windows every six hours. Real wall-clock timers and OS process metrics (POSIX ps) are used. The test ends by gracefully stopping the agent and deleting its synthetic identity. Evidence contains no credentials, IPs, raw request or process arguments.

Short smoke:
```sh
node bridge/lab/gateway-soak.mjs --seconds=75 > gateway-smoke.json
```

24-hour continuous isolated soak (keep machine powered and awake, use approved host settings; on macOS caffeinate holds sleep during the process):
```sh
caffeinate -i node bridge/lab/gateway-soak.mjs > gateway-soak-24h.json
```
On Linux omit caffeinate. Do not run this 24-hour workload on paid CI. No arbitrary URL flags. Use one persistent lab host; interruption or early exit fails rather than qualifying. A smoke report never qualifies the 24-hour gate. Retain the JSON privately with branch SHA and host identification in the QA record.

Evidence captures actual elapsed time, attempts, accepted heartbeats, injected failures, recoveries, max recovery/healthy gaps, peak agent RSS and sampled CPU, storage bytes, identity consistency, rejected/unexpected requests and agent exit. Acceptance: requested duration, at least expected cadence (35-second budget less scheduled outage allowance), recovery within 150 seconds of observed failure, healthy gaps <=45 seconds, no credential leaks or unexpected requests, successful graceful exit and OS resource samples. This checks isolated software health, not network failover or physical hardware performance; resource peaks are observations, not pilot thresholds. Full CI still runs the existing suite, typecheck, lint, build, audit and PostgreSQL fixture. No release or deployment without separate signoff.

## Release gates
24-hour wall-clock evidence from persistent host, macOS compatibility, actual power loss and boot supervisor recovery, physical Ethernet/Wi-Fi/cellular route switching, staging auth/tenant/RLS and abuse validation, vendor interface permission and field pilot signoff as defined in 01I. No pilot is certified by the smoke run.
