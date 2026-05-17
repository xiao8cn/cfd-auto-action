# Analysis Insights Design

## Summary

The portal already had detailed operational tables and exportable reports, but product/business reviewers still needed a single surface that answers: which broker or flow stage should be reviewed first?

## Scope

- Create a business-facing analysis model from existing data.
- Prioritize open high-severity business diffs, human blockers, and script profile maintenance.
- Summarize risk by broker and by flow stage.
- Keep selector/CSS/XPath maintenance details out of the business-facing analysis output.

## Model

- `priorityQueue`: top review items, sorted by severity.
- `brokerRisks`: broker-level score from open business changes, open human tasks, and profile maintenance.
- `stageRisks`: flow-stage severity counts and open decision counts.

## UI

The Dashboard gets a new `Analysis Insights` section after the operational report. It contains:

- priority item count,
- risky broker count,
- risky stage count,
- priority queue cards,
- broker risk table,
- stage risk chips.

This section is intentionally dense and operational, consistent with the rest of the internal portal.
