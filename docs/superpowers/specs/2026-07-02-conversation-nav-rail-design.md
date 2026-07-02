# Conversation Navigation Rail — Design

**Date:** 2026-07-02
**Branch:** `feat/conversation-nav-rail`
**Scope:** Web + Electron desktop (v1). Native (iOS/Android) is a follow-up with a tap-based variant.

## Summary

A ChatGPT-style navigation rail on the right edge of the agent chat: one tick mark per user message. Hovering the rail expands a popover listing the user's past prompts; clicking a prompt (or a tick) scrolls the conversation to that message. The tick corresponding to the current viewport position is highlighted.

This is a pure client-side feature: no protocol, daemon, or persistence changes.

## Platform scope and rationale

| Platform         | v1           | Interaction                                                                                                                     |
| ---------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| Web (browser)    | ✅           | Hover rail → popover list → click to jump                                                                                       |
| Electron desktop | ✅           | Same code path as web (Metro `web` platform)                                                                                    |
| iOS / Android    | ❌ follow-up | Hover does not exist on native; needs a tap-based variant (rail tap opens the list). Deferred until the web version proves out. |

The rail is hidden on compact form factors (`useIsCompactFormFactor()`), so narrow browser windows behave like mobile.

## Components

- **`ConversationNavRail`** — new component in `packages/app/src/agent-stream/`:
  - `conversation-nav-rail.tsx` — base file, returns `null` (native gets nothing in v1).
  - `conversation-nav-rail.web.tsx` — real implementation. Metro resolves per platform; no runtime `if (isWeb)` branching (per CLAUDE.md platform-gating rules).
- Mounted inside `AgentStreamView` (`agent-stream/view.tsx`), absolutely positioned on the right edge of the chat scroll area, vertically centered — same overlay layer as the existing scroll-to-bottom button.
- Visible only when the conversation has ≥ 2 user messages.

## Data flow

- In `view.tsx`, derive `useMemo`'d `{ id, text, timestamp }[]` by filtering stream items for `kind === "user_message"` (both the virtualized history segment and the mounted live segment). Message IDs are stable (generated at creation, persisted in the store) and serve as React keys and jump handles.
- Optimistic (in-flight) user messages are included; their IDs are already stable.
- Messages removed by history compaction never appear in the stream items, so they naturally never appear in the rail — no special-casing.

## Jump mechanism (core)

Extend the existing imperative handle:

```ts
export interface AgentStreamViewHandle {
  scrollToBottom(reason?: "jump-to-bottom" | "message-sent"): void;
  prepareForViewportChange(): void;
  scrollToMessage(messageId: string): void; // new
}
```

Implementation lives in the web strategy (`strategy-web.tsx`), dispatching on which segment holds the message:

1. **Virtualized history segment** → resolve the index in `segments.historyVirtualized` and call `rowVirtualizer.scrollToIndex(index, { align: "start" })`. The tanstack virtualizer already iterates estimate → render → measure → correct, so landing accuracy is handled by the library.
2. **Mounted live segment** → tag rendered message rows with `data-message-id`; look up the DOM node and call `scrollIntoView({ block: "start" })`.

Scrolling up away from the bottom already disengages follow-output via the existing `isNearBottom` tracking — no extra work.

## Interaction details

- **Rail ticks:** one horizontal tick per user message, up to the most recent 30; beyond that the rail shows the latest 30 ticks and the popover remains the complete list, so the rail never needs its own overflow UI.
- **Active tick:** the tick for the last user message whose top is at or above the viewport top is highlighted. The rail owns this: it attaches a scroll listener to its own pane's scroll container (located by parent-scoped DOM query, so split-view panes don't cross-talk) and reads `data-messageid`-tagged user rows' positions. Rows scrolled out of the virtualizer window keep the last known highlight.
- **Hover expansion:** strictly follows `docs/hover.md` — hover state on a plain `View` with `onPointerEnter`/`onPointerLeave`; the popover is bridged across the gap with `useHoverSafeZone` (copy the open/close shape of `components/workspace-hover-card.tsx`).
- **Popover:** rendered inline as an absolutely positioned sibling within the chat pane (no Portal — it never needs to escape the pane's bounds on web, and it unmounts with the pane so no lifecycle gating is required). Scrollable list of all user prompts, one line each, current item highlighted, click jumps and closes.
- **Clicking a tick** jumps directly without opening the popover.
- **i18n:** one accessibility label (e.g. `agentStream.navRail.label`) added to all 8 language resource files.

## Error handling

- `scrollToMessage` with an ID not present in the current stream is a no-op (message compacted away between render and click — benign race).
- The rail renders nothing while the stream is empty or still loading history.

## Testing

- Jump dispatch logic (segment resolution, index lookup) is extracted into pure helpers and unit-tested with vitest, run from the app workspace (`cd packages/app && npx vitest run <file>`).
- Interaction paths (hover popover, tick click, active-tick highlight) are verified manually against the web dev server.

## Non-goals (v1)

- Native (iOS/Android) rail — follow-up.
- Minimap-style rendering of the full conversation.
- Navigation to assistant/tool messages — user messages only, matching ChatGPT.
- Persisting rail state.
