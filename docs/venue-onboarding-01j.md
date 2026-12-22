# TS-VENUE-ONB-01J — Review-only gateway reliability

Stacked on the pinned 01G candidate 7275fa108c8ce7c65b866a463837e1ef3f245ba0; includes the 01I atomic private identity publication, durability confirmation, fail-closed configuration checks and regression fixtures. Gateway agent version 0.1.1. No dependency or database schema changes; no new equipment protocol.

The existing full Venue onboarding CI runs on pushes only to `review/ts-venue-onb-01j` in addition to its original triggers; no deploy steps. Vercel Git auto deployment is disabled for this exact review branch, with the existing cron config preserved. Never merge or promote without review and qualification.

Physical power loss, actual gateway boot, cabling and route failover, 24-hour continuous isolated operation, real staging authorization and abuse controls remain qualification gates. Synthetic isolated test evidence is not production certification. No equipment purchase, customer data, live integrations or production mutation.
