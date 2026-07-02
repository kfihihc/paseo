# Conversation Navigation Rail Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A ChatGPT-style navigation rail on the right edge of the agent chat (web + Electron desktop): one tick per user message, hover expands a prompt list, click jumps the conversation to that message.

**Architecture:** Pure client-side feature in `packages/app`. A new web-only `ConversationNavRail` component overlays the chat inside `AgentStreamView`. Jumping extends the existing `StreamViewportHandle` with `scrollToMessage(messageId)`: virtualized history rows go through tanstack `rowVirtualizer.scrollToIndex`, mounted rows through DOM `scrollIntoView` on a `data-messageid` wrapper. Active-tick tracking lives inside the rail via a scroll listener on the pane's scroll container.

**Tech Stack:** React Native Web (Expo), `@tanstack/react-virtual`, react-native-unistyles, vitest.

**Spec:** `docs/superpowers/specs/2026-07-02-conversation-nav-rail-design.md`

**Rules that apply to every task:**

- Run all commands from the repo root unless stated otherwise.
- Unit tests run from the app workspace: `cd packages/app && npx vitest run <file> --bail=1`. NEVER run a whole workspace suite.
- After each task: `npm run typecheck && npm run lint` (from repo root). Then `npm run format` before committing.
- The pre-commit hook re-runs format/lint/typecheck; if it fails on `Cannot find module '@getpaseo/server'`, run `npm run build:server` once and retry — that is a stale-declarations issue, not your change.
- Read `docs/hover.md` and `docs/unistyles.md` before Task 4. Never use `useUnistyles()`.

---

## File map

| File                                                                 | Action                              | Responsibility                                                                                             |
| -------------------------------------------------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `packages/app/src/agent-stream/nav-rail-model.ts`                    | Create                              | Pure helpers: collect user-message entries, resolve jump target, resolve active entry                      |
| `packages/app/src/agent-stream/nav-rail-model.test.ts`               | Create                              | Unit tests for the helpers                                                                                 |
| `packages/app/src/agent-stream/strategy.ts`                          | Modify (~line 42)                   | Add `scrollToMessage` to `StreamViewportHandle`                                                            |
| `packages/app/src/agent-stream/strategy-web.tsx`                     | Modify (~lines 111, 471)            | Implement `scrollToMessage`; keep a `segmentsRef`                                                          |
| `packages/app/src/agent-stream/strategy-native.tsx`                  | Modify (viewport handle assignment) | No-op `scrollToMessage` stub                                                                               |
| `packages/app/src/agent-stream/view.tsx`                             | Modify (~lines 223, 546, 581, 904)  | Extend `AgentStreamViewHandle`, tag user rows with `data-messageid` on web, derive entries, mount the rail |
| `packages/app/src/agent-stream/conversation-nav-rail.tsx`            | Create                              | Base file — returns `null` (native, v1)                                                                    |
| `packages/app/src/agent-stream/conversation-nav-rail.web.tsx`        | Create                              | Real rail: ticks, hover popover, click-to-jump, active tracking                                            |
| `packages/app/src/i18n/resources/{en,ar,es,fr,ja,pt-BR,ru,zh-CN}.ts` | Modify                              | `agentStream.navRail.label`                                                                                |

---

### Task 1: Pure model helpers (`nav-rail-model.ts`)

**Files:**

- Create: `packages/app/src/agent-stream/nav-rail-model.ts`
- Test: `packages/app/src/agent-stream/nav-rail-model.test.ts`

Context: `StreamRenderSegments` is defined in `packages/app/src/agent-stream/model.ts:12-16` as `{ historyVirtualized: StreamItem[]; historyMounted: StreamItem[]; liveHead: StreamItem[] }`. Stream order is historyVirtualized (oldest) → historyMounted → liveHead (newest). User messages are `{ kind: "user_message"; id: string; text: string; timestamp: Date; ... }` (`packages/app/src/types/stream.ts`).

- [ ] **Step 1: Write the failing test**

```ts
// packages/app/src/agent-stream/nav-rail-model.test.ts
import { describe, expect, it } from "vitest";
import type { StreamItem } from "@/types/stream";
import {
  collectNavRailEntries,
  resolveActiveNavEntryId,
  resolveNavJumpTarget,
} from "./nav-rail-model";

function userMessage(id: string): StreamItem {
  return { kind: "user_message", id, text: `prompt ${id}`, timestamp: new Date(0) };
}

function assistantMessage(id: string): StreamItem {
  return { kind: "assistant_message", id, text: `answer ${id}` } as unknown as StreamItem;
}

function segments(input: {
  historyVirtualized?: StreamItem[];
  historyMounted?: StreamItem[];
  liveHead?: StreamItem[];
}) {
  return {
    historyVirtualized: input.historyVirtualized ?? [],
    historyMounted: input.historyMounted ?? [],
    liveHead: input.liveHead ?? [],
  };
}

describe("collectNavRailEntries", () => {
  it("collects user messages across all segments in stream order", () => {
    const result = collectNavRailEntries(
      segments({
        historyVirtualized: [userMessage("a"), assistantMessage("x")],
        historyMounted: [userMessage("b")],
        liveHead: [assistantMessage("y"), userMessage("c")],
      }),
    );
    expect(result.map((entry) => entry.id)).toEqual(["a", "b", "c"]);
    expect(result[0]?.text).toBe("prompt a");
  });

  it("returns an empty array when there are no user messages", () => {
    const result = collectNavRailEntries(segments({ historyVirtualized: [assistantMessage("x")] }));
    expect(result).toEqual([]);
  });
});

describe("resolveNavJumpTarget", () => {
  it("resolves a virtualized message to its index", () => {
    const target = resolveNavJumpTarget(
      segments({
        historyVirtualized: [assistantMessage("x"), userMessage("a")],
        historyMounted: [userMessage("b")],
      }),
      "a",
    );
    expect(target).toEqual({ type: "virtualized", index: 1 });
  });

  it("resolves mounted and liveHead messages to a DOM target", () => {
    const input = segments({
      historyMounted: [userMessage("b")],
      liveHead: [userMessage("c")],
    });
    expect(resolveNavJumpTarget(input, "b")).toEqual({ type: "dom" });
    expect(resolveNavJumpTarget(input, "c")).toEqual({ type: "dom" });
  });

  it("returns null for an unknown id", () => {
    expect(resolveNavJumpTarget(segments({}), "missing")).toBeNull();
  });
});

describe("resolveActiveNavEntryId", () => {
  it("returns the entry with the greatest top at or above the anchor", () => {
    const positions = [
      { id: "a", top: -400 },
      { id: "b", top: -10 },
      { id: "c", top: 300 },
    ];
    expect(resolveActiveNavEntryId(positions, 0)).toBe("b");
  });

  it("returns null when every entry is below the anchor", () => {
    expect(resolveActiveNavEntryId([{ id: "a", top: 50 }], 0)).toBeNull();
  });

  it("returns null for an empty list", () => {
    expect(resolveActiveNavEntryId([], 0)).toBeNull();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd packages/app && npx vitest run src/agent-stream/nav-rail-model.test.ts --bail=1`
Expected: FAIL — cannot resolve `./nav-rail-model`.

- [ ] **Step 3: Write the implementation**

```ts
// packages/app/src/agent-stream/nav-rail-model.ts
import type { StreamItem } from "@/types/stream";
import type { StreamRenderSegments } from "./model";

export interface NavRailEntry {
  id: string;
  text: string;
}

export type NavJumpTarget = { type: "virtualized"; index: number } | { type: "dom" };

export function collectNavRailEntries(segments: StreamRenderSegments): NavRailEntry[] {
  const entries: NavRailEntry[] = [];
  const orderedSegments = [segments.historyVirtualized, segments.historyMounted, segments.liveHead];
  for (const items of orderedSegments) {
    for (const item of items) {
      if (item.kind === "user_message") {
        entries.push({ id: item.id, text: item.text });
      }
    }
  }
  return entries;
}

function hasItemWithId(items: StreamItem[], messageId: string): boolean {
  return items.some((item) => item.id === messageId);
}

export function resolveNavJumpTarget(
  segments: StreamRenderSegments,
  messageId: string,
): NavJumpTarget | null {
  const virtualizedIndex = segments.historyVirtualized.findIndex((item) => item.id === messageId);
  if (virtualizedIndex >= 0) {
    return { type: "virtualized", index: virtualizedIndex };
  }
  if (
    hasItemWithId(segments.historyMounted, messageId) ||
    hasItemWithId(segments.liveHead, messageId)
  ) {
    return { type: "dom" };
  }
  return null;
}

export function resolveActiveNavEntryId(
  positions: ReadonlyArray<{ id: string; top: number }>,
  anchorTop: number,
): string | null {
  let activeId: string | null = null;
  let activeTop = Number.NEGATIVE_INFINITY;
  for (const position of positions) {
    if (position.top <= anchorTop && position.top >= activeTop) {
      activeId = position.id;
      activeTop = position.top;
    }
  }
  return activeId;
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd packages/app && npx vitest run src/agent-stream/nav-rail-model.test.ts --bail=1`
Expected: PASS (7 tests).

- [ ] **Step 5: Typecheck, lint, format, commit**

```bash
npm run typecheck && npm run lint
npm run format
git add packages/app/src/agent-stream/nav-rail-model.ts packages/app/src/agent-stream/nav-rail-model.test.ts
git commit -m "feat(app): add nav rail model helpers"
```

---

### Task 2: `scrollToMessage` on the viewport handle

**Files:**

- Modify: `packages/app/src/agent-stream/strategy.ts:42-45`
- Modify: `packages/app/src/agent-stream/strategy-web.tsx` (viewport component starts ~line 95; handle effect ~line 471)
- Modify: `packages/app/src/agent-stream/strategy-native.tsx` (find the `useEffect` that assigns `viewportRef.current = { scrollToBottom..., prepareForViewportChange... }`)

- [ ] **Step 1: Extend the interface** in `strategy.ts`:

```ts
export interface StreamViewportHandle {
  scrollToBottom: (reason?: BottomAnchorLocalRequest["reason"]) => void;
  prepareForViewportChange: () => void;
  scrollToMessage: (messageId: string) => void;
}
```

- [ ] **Step 2: Run typecheck to see both strategies fail**

Run: `npm run typecheck`
Expected: FAIL — `strategy-web.tsx` and `strategy-native.tsx` handles are missing `scrollToMessage`.

- [ ] **Step 3: Implement in `strategy-web.tsx`**

3a. Import the resolver at the top of the file:

```ts
import { resolveNavJumpTarget } from "./nav-rail-model";
```

3b. Inside `WebStreamViewport`, next to the other refs (~line 126), add a segments ref so the handle effect does not need `segments` in its dependency array:

```ts
const segmentsRef = useRef(segments);
segmentsRef.current = segments;
```

3c. In the handle `useEffect` (currently `const handle: StreamViewportHandle = { scrollToBottom..., prepareForViewportChange... }` at ~line 471), add:

```ts
scrollToMessage: (messageId: string) => {
  const scrollContainer = scrollContainerRef.current;
  if (!scrollContainer) {
    return;
  }
  const target = resolveNavJumpTarget(segmentsRef.current, messageId);
  if (!target) {
    return;
  }
  cancelPendingStickToBottom();
  setFollowOutput(false);
  if (target.type === "virtualized") {
    rowVirtualizer.scrollToIndex(target.index, { align: "start" });
    return;
  }
  const row = scrollContainer.querySelector(`[data-messageid="${CSS.escape(messageId)}"]`);
  // The wrapper is display:contents (no box) — scroll its first child.
  const box = row?.firstElementChild ?? row;
  box?.scrollIntoView({ block: "start" });
},
```

Add `rowVirtualizer` to that effect's dependency array (the tanstack virtualizer instance is referentially stable, so this does not churn the handle).

- [ ] **Step 4: Stub in `strategy-native.tsx`**

In the effect that assigns `viewportRef.current`, add:

```ts
// v1: conversation nav rail is web-only; see docs/superpowers/specs/2026-07-02-conversation-nav-rail-design.md
scrollToMessage: () => {},
```

- [ ] **Step 5: Tag user message rows in `view.tsx`**

In `renderUserMessageItem` (~line 581), wrap the returned `<UserMessage />` in a web-only `data-messageid` carrier. `isWeb` is already imported in this file. A plain `div` with `display: contents` adds no layout box:

```tsx
const renderUserMessageItem = useCallback(
  (layoutItem: StreamLayoutItem, item: Extract<StreamItem, { kind: "user_message" }>) => {
    const message = (
      <UserMessage
        serverId={resolvedServerId}
        agentId={agentId}
        messageId={item.id}
        message={item.text}
        images={item.images}
        attachments={item.attachments}
        timestamp={item.timestamp.getTime()}
        capabilities={agent.capabilities}
        client={client}
        isFirstInGroup={layoutItem.isFirstInUserGroup}
        isLastInGroup={layoutItem.isLastInUserGroup}
      />
    );
    if (!isWeb) {
      return message;
    }
    return (
      <div data-messageid={item.id} style={{ display: "contents" }}>
        {message}
      </div>
    );
  },
  [agent.capabilities, agentId, client, resolvedServerId],
);
```

- [ ] **Step 6: Typecheck, lint, commit**

```bash
npm run typecheck && npm run lint
npm run format
git add packages/app/src/agent-stream/strategy.ts packages/app/src/agent-stream/strategy-web.tsx packages/app/src/agent-stream/strategy-native.tsx packages/app/src/agent-stream/view.tsx
git commit -m "feat(app): add scrollToMessage to stream viewport handle"
```

---

### Task 3: Wire entries and the public handle in `view.tsx`

**Files:**

- Modify: `packages/app/src/agent-stream/view.tsx` (~lines 223, 546, 904)

- [ ] **Step 1: Extend the public handle** (~line 223):

```ts
export interface AgentStreamViewHandle {
  scrollToBottom(reason?: BottomAnchorLocalRequest["reason"]): void;
  prepareForViewportChange(): void;
  scrollToMessage(messageId: string): void;
}
```

And in the `useImperativeHandle` (~line 546):

```ts
scrollToMessage(messageId: string) {
  viewportRef.current?.scrollToMessage(messageId);
},
```

- [ ] **Step 2: Derive entries and the jump callback.** Near the `scrollToBottom` callback (~line 559). `renderModel` is the same value already passed to `streamRenderStrategy.render` at ~line 887:

```ts
const navRailEntries = useMemo(
  () => collectNavRailEntries(renderModel.segments),
  [renderModel.segments],
);
const handleNavRailJump = useCallback((messageId: string) => {
  viewportRef.current?.scrollToMessage(messageId);
}, []);
```

Imports: `collectNavRailEntries` from `./nav-rail-model`, `ConversationNavRail` from `./conversation-nav-rail`.

- [ ] **Step 3: Mount the rail** inside the root container `View`, after the scroll-to-bottom block (~line 922):

```tsx
<ConversationNavRail entries={navRailEntries} onJumpToMessage={handleNavRailJump} />
```

- [ ] **Step 4: Create the base component** so native compiles (Task 4 adds the web file):

```tsx
// packages/app/src/agent-stream/conversation-nav-rail.tsx
import type { NavRailEntry } from "./nav-rail-model";

export interface ConversationNavRailProps {
  entries: NavRailEntry[];
  onJumpToMessage: (messageId: string) => void;
}

// v1 is web-only; the real implementation lives in conversation-nav-rail.web.tsx
// (Metro platform resolution). Native renders nothing.
export function ConversationNavRail(_props: ConversationNavRailProps): null {
  return null;
}
```

- [ ] **Step 5: Typecheck, lint, commit**

```bash
npm run typecheck && npm run lint
npm run format
git add packages/app/src/agent-stream/view.tsx packages/app/src/agent-stream/conversation-nav-rail.tsx
git commit -m "feat(app): wire conversation nav rail entries and handle"
```

---

### Task 4: The web rail component

**Files:**

- Create: `packages/app/src/agent-stream/conversation-nav-rail.web.tsx`

**Read first:** `docs/hover.md` (the canonical pattern — hover on a plain `View`, press on separate inner `Pressable`s), `docs/unistyles.md`. Copy the open/close + grace-timer + `useHoverSafeZone` shape from `packages/app/src/components/workspace-hover-card.tsx:118-201`.

Key decisions locked in the spec:

- Hidden when `entries.length < 2` or `useIsCompactFormFactor()` is true.
- Rail: absolute overlay on the right edge, vertically centered, one tick per user message. If there are more than 30 entries, the rail shows the most recent 30 ticks; the popover always lists all entries.
- Active tick: computed from a scroll listener on this pane's scroll container (found by parent-scoped query — NOT `document.querySelector`, which would hit the wrong pane in split view).
- Popover: absolutely positioned to the left of the rail, scrollable, click jumps and closes.

- [ ] **Step 1: Write the component**

```tsx
// packages/app/src/agent-stream/conversation-nav-rail.web.tsx
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useTranslation } from "react-i18next";
import { useIsCompactFormFactor } from "@/constants/layout";
import { useHoverSafeZone } from "@/hooks/use-hover-safe-zone";
import { resolveActiveNavEntryId, type NavRailEntry } from "./nav-rail-model";
import type { ConversationNavRailProps } from "./conversation-nav-rail";

const MAX_RAIL_TICKS = 30;
const MIN_ENTRIES = 2;
const HOVER_GRACE_MS = 120;
const ACTIVE_ANCHOR_OFFSET_PX = 24;

export type { ConversationNavRailProps };

export function ConversationNavRail({ entries, onJumpToMessage }: ConversationNavRailProps) {
  const isCompact = useIsCompactFormFactor();
  if (isCompact || entries.length < MIN_ENTRIES) {
    return null;
  }
  return <ConversationNavRailImpl entries={entries} onJumpToMessage={onJumpToMessage} />;
}

function ConversationNavRailImpl({ entries, onJumpToMessage }: ConversationNavRailProps) {
  const { t } = useTranslation();
  const rootRef = useRef<View>(null);
  const triggerRef = useRef<View>(null);
  const contentRef = useRef<View>(null);
  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const graceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const tickEntries = useMemo(
    () =>
      entries.length > MAX_RAIL_TICKS ? entries.slice(entries.length - MAX_RAIL_TICKS) : entries,
    [entries],
  );

  const clearGraceTimer = useCallback(() => {
    if (graceTimerRef.current) {
      clearTimeout(graceTimerRef.current);
      graceTimerRef.current = null;
    }
  }, []);

  const scheduleClose = useCallback(() => {
    if (graceTimerRef.current) return;
    graceTimerRef.current = setTimeout(() => {
      graceTimerRef.current = null;
      setOpen(false);
    }, HOVER_GRACE_MS);
  }, []);

  const handleTriggerEnter = useCallback(() => {
    clearGraceTimer();
    setOpen(true);
  }, [clearGraceTimer]);

  useHoverSafeZone({
    enabled: open,
    triggerRef,
    contentRef,
    onEnterSafeZone: clearGraceTimer,
    onLeaveSafeZone: scheduleClose,
  });

  useEffect(() => clearGraceTimer, [clearGraceTimer]);

  // Track which user message sits at the viewport top. Scoped to THIS pane's
  // scroll container: walk up from our own DOM node instead of querying the
  // document, so split view panes don't cross-talk.
  useEffect(() => {
    const rootNode = rootRef.current as unknown as HTMLElement | null;
    const scrollContainer = rootNode?.parentElement?.querySelector(
      '[data-testid="agent-chat-scroll"]',
    );
    if (!(scrollContainer instanceof HTMLElement)) {
      return;
    }
    let frame: number | null = null;
    const updateActive = () => {
      frame = null;
      const containerTop = scrollContainer.getBoundingClientRect().top;
      const rows = scrollContainer.querySelectorAll("[data-messageid]");
      const positions: { id: string; top: number }[] = [];
      for (const row of rows) {
        const id = row.getAttribute("data-messageid");
        const box = row.firstElementChild ?? row;
        if (!id) continue;
        positions.push({ id, top: box.getBoundingClientRect().top - containerTop });
      }
      setActiveId(resolveActiveNavEntryId(positions, ACTIVE_ANCHOR_OFFSET_PX));
    };
    const handleScroll = () => {
      if (frame !== null) return;
      frame = window.requestAnimationFrame(updateActive);
    };
    updateActive();
    scrollContainer.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      scrollContainer.removeEventListener("scroll", handleScroll);
      if (frame !== null) window.cancelAnimationFrame(frame);
    };
  }, [entries]);

  const handleJump = useCallback(
    (messageId: string) => {
      onJumpToMessage(messageId);
      clearGraceTimer();
      setOpen(false);
    },
    [clearGraceTimer, onJumpToMessage],
  );

  return (
    <View ref={rootRef} style={styles.root}>
      <View
        ref={triggerRef}
        style={styles.rail}
        onPointerEnter={handleTriggerEnter}
        onPointerLeave={scheduleClose}
        accessibilityLabel={t("agentStream.navRail.label")}
        testID="conversation-nav-rail"
      >
        {tickEntries.map((entry) => (
          <Pressable
            key={entry.id}
            style={styles.tickHit}
            onPress={() => handleJump(entry.id)}
            accessibilityRole="button"
          >
            <View style={[styles.tick, entry.id === activeId && styles.tickActive]} />
          </Pressable>
        ))}
      </View>
      {open ? (
        <View ref={contentRef} style={styles.popover}>
          <ScrollView style={styles.popoverScroll} contentContainerStyle={styles.popoverContent}>
            {entries.map((entry: NavRailEntry) => (
              <Pressable
                key={entry.id}
                style={[styles.popoverRow, entry.id === activeId && styles.popoverRowActive]}
                onPress={() => handleJump(entry.id)}
                accessibilityRole="button"
              >
                <Text style={styles.popoverRowText} numberOfLines={1}>
                  {entry.text}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  root: {
    position: "absolute",
    top: 0,
    bottom: 0,
    right: 4,
    justifyContent: "center",
    pointerEvents: "box-none",
  },
  rail: {
    maxHeight: "70%",
    justifyContent: "center",
    paddingHorizontal: theme.spacing[1],
    gap: 4,
  },
  tickHit: {
    paddingVertical: 2,
    alignItems: "flex-end",
  },
  tick: {
    width: 12,
    height: 2,
    borderRadius: 1,
    backgroundColor: theme.colors.foregroundMuted,
    opacity: 0.5,
  },
  tickActive: {
    width: 16,
    backgroundColor: theme.colors.foreground,
    opacity: 1,
  },
  popover: {
    position: "absolute",
    right: 28,
    maxHeight: 360,
    width: 280,
    borderRadius: theme.spacing[2],
    backgroundColor: theme.colors.surface2,
    ...theme.shadow.sm,
    overflow: "hidden",
  },
  popoverScroll: {
    maxHeight: 360,
  },
  popoverContent: {
    paddingVertical: theme.spacing[1],
  },
  popoverRow: {
    paddingVertical: theme.spacing[2],
    paddingHorizontal: theme.spacing[3],
  },
  popoverRowActive: {
    backgroundColor: theme.colors.surface3,
  },
  popoverRowText: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.sm,
  },
}));
```

**Notes for the implementer:**

- If `theme.colors.surface3` or `theme.shadow.sm` do not exist, check `docs/design.md` and the theme definition for the closest token (`surface2`/`surface1`, `shadow.md`) — do not hardcode colors.
- The popover is vertically centered relative to the rail by default (absolute child of a centered parent); if it overflows the pane on short conversations that's acceptable for v1.
- `styles.root` uses `pointerEvents="box-none"` so the empty vertical band doesn't steal clicks from messages.

- [ ] **Step 2: Typecheck and lint**

Run: `npm run typecheck && npm run lint`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
npm run format
git add packages/app/src/agent-stream/conversation-nav-rail.web.tsx
git commit -m "feat(app): add conversation nav rail web component"
```

---

### Task 5: i18n labels

**Files:**

- Modify: `packages/app/src/i18n/resources/en.ts` (inside the `agentStream` object, ~line 169)
- Modify: the same `agentStream` object in `ar.ts`, `es.ts`, `fr.ts`, `ja.ts`, `pt-BR.ts`, `ru.ts`, `zh-CN.ts`

- [ ] **Step 1: Add the key.** In each file, add a `navRail` object inside `agentStream` (after `scrollToBottom`):

| File       | Value                                                    |
| ---------- | -------------------------------------------------------- |
| `en.ts`    | `navRail: { label: "Conversation navigation" },`         |
| `zh-CN.ts` | `navRail: { label: "对话导航" },`                        |
| `ja.ts`    | `navRail: { label: "会話ナビゲーション" },`              |
| `es.ts`    | `navRail: { label: "Navegación de la conversación" },`   |
| `fr.ts`    | `navRail: { label: "Navigation dans la conversation" },` |
| `pt-BR.ts` | `navRail: { label: "Navegação da conversa" },`           |
| `ru.ts`    | `navRail: { label: "Навигация по беседе" },`             |
| `ar.ts`    | `navRail: { label: "التنقل في المحادثة" },`              |

- [ ] **Step 2: Typecheck, lint, commit**

```bash
npm run typecheck && npm run lint
npm run format
git add packages/app/src/i18n/resources/
git commit -m "feat(app): add nav rail i18n labels"
```

---

### Task 6: Full verification

- [ ] **Step 1: Run the unit tests**

Run: `cd packages/app && npx vitest run src/agent-stream/nav-rail-model.test.ts --bail=1`
Expected: PASS.

- [ ] **Step 2: Run the adjacent existing suites** (files this work touches):

```bash
cd packages/app && npx vitest run src/agent-stream/strategy-web.test.tsx src/agent-stream/model.test.ts --bail=1 > /tmp/nav-rail-adjacent-tests.txt 2>&1
tail -20 /tmp/nav-rail-adjacent-tests.txt
```

Expected: PASS. If `strategy-web.test.tsx` fails on the new `scrollToMessage` handle shape, update the test's handle expectations — do not weaken assertions.

- [ ] **Step 3: Final typecheck + lint from repo root**

```bash
npm run typecheck && npm run lint
```

Expected: PASS in all workspaces (rebuild with `npm run build:server` first if cross-package declarations are stale).

- [ ] **Step 4: Report done.** Manual QA (hover popover, tick click, virtualized-history jump, active-tick highlight, split view isolation) happens in review with the web dev server — not part of this plan's automated steps.

---

## Manual QA checklist (for the reviewer)

1. `npm run dev` + `npm run dev:app`, open the web client, open an agent with 5+ user messages.
2. Rail appears on the right edge; hidden when the window is narrow (compact breakpoint).
3. Hover the rail → popover lists all prompts; moving the pointer from rail to popover does not close it.
4. Click a prompt → conversation scrolls so that message is at the top; popover closes; follow-output stops.
5. Scroll manually → the active tick tracks the message at the viewport top.
6. Load an agent with a long history (virtualized rows) → jumping to the oldest prompt lands on it.
7. Split view with two agents → each pane's rail only reflects and controls its own pane.
8. iOS/Android (or narrow web): no rail rendered, no crashes.
