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
