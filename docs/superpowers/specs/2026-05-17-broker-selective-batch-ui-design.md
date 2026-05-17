# Broker-Selective Batch UI Design

## Context

Live-probe batches can now be created from the dashboard, but creating a manual batch still selected every enabled CFD broker. For real assisted flow work, operators need to start with one or a small subset of brokers to avoid opening too many real sites at once.

## Decision

- Add broker selection controls to the Batch Runs panel.
- Default to all enabled brokers selected, preserving the previous behavior.
- Support clearing the selection, selecting all, and toggling individual brokers.
- Disable manual batch creation when no broker is selected.
- Submit only the selected broker ids to `/api/run-batches`.

## Safety Boundary

This change reduces live-site blast radius. It does not add form filling, identity submission, CAPTCHA solving, Cloudflare bypassing, or automated KYC/POA completion.

## Follow-Up

- Add per-broker status chips inside the selector for recent profile quality and blocker state.
- Add saved broker groups for common analyst batches.
