# Planned improvements

Pending work only; completed software and durable decisions belong in the shared plans and handover.

- [ ] Complete the private patient sex review, then save only explicitly confirmed values using verified identifiers. Keep family messages naming the patient until reviewed demographic/relationship data are available. This is a separate clinical task, not permission to change patient records during development.
- [ ] Reconcile six legacy browser checks with existing shared controls: `nurse-messages` copy selector/placement, `active-issue` description alignment, `clinic-roster` old phone-menu layout, and `oat-schedule`/`oat-history`/`oat-ava` chart-link accessible names. Each failure was reproduced on unchanged baseline `dbdbd79` during the roster editor review; the focused current shared-controls checks pass. Keep behavioural fixes separate from merely updating stale selectors.
- [ ] Investigate `roster-billing-browser.mjs` save-status assertion after closing the contacts panel: it reports Form in progress while the verified folder-save message is present. Reproduced on unchanged `8e0d775` and the compact-card branch. Check dialog-close timing and pending-form state before changing product behaviour.

- [ ] Publish the tested TRIM hospital-return medication reconciliation and layout updates from [PR #15](https://github.com/rmanocha85/trim-manager/pull/15) when deployment is requested, then verify hosted assets and the synthetic return-reconciliation browser check.
