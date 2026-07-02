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
