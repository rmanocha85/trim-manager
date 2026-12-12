# Planned improvements

Pending work only; completed software and durable decisions belong in the shared plans and handover.

- [ ] Complete the private patient sex review, then save only explicitly confirmed values using verified identifiers. Keep family messages naming the patient until reviewed demographic/relationship data are available. This is a separate clinical task, not permission to change patient records during development.

## TRIM meeting closeout through the laptop Document intake worker

- [ ] Future development request recorded December 12, 2026. Allow an authorized meeting chat to trigger the existing laptop Document intake worker through the existing secure connection, without opening the app or requiring an interactive app login.
  - Preserve explicit approval for each batch. Read approved PDFs directly from the recorded meeting-date subfolder under TRIM yearly meetings or TRIM medication review, scoped to the approved inventory and hashes.
  - Leave dated originals in place and ignore unrelated Incoming files.
  - Reuse exact identity matching, duplicate prevention, conditional save, patient readback and verified archival.
  - Return run status and per-document receipts to the owning meeting chat.
  - Coordinate with Notes development before implementation. This backlog entry authorizes future planning only. Implementation, deployment, service restarts, patient processing and app changes require a later request. The separate live intake remains under its owning chat.
