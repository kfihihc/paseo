import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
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
          <ConversationNavRailTick
            key={entry.id}
            entry={entry}
            isActive={entry.id === activeId}
            onJump={handleJump}
          />
        ))}
      </View>
      {open ? (
        <View ref={contentRef} style={styles.popover}>
          <ScrollView style={styles.popoverScroll} contentContainerStyle={styles.popoverContent}>
            {entries.map((entry: NavRailEntry) => (
              <ConversationNavRailPopoverRow
                key={entry.id}
                entry={entry}
                isActive={entry.id === activeId}
                onJump={handleJump}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

function ConversationNavRailTick({
  entry,
  isActive,
  onJump,
}: {
  entry: NavRailEntry;
  isActive: boolean;
  onJump: (messageId: string) => void;
}) {
  const handlePress = useCallback(() => onJump(entry.id), [entry.id, onJump]);
  const tickStyle = useMemo(() => [styles.tick, isActive && styles.tickActive], [isActive]);

  return (
    <Pressable style={styles.tickHit} onPress={handlePress} accessibilityRole="button">
      <View style={tickStyle} />
    </Pressable>
  );
}

function ConversationNavRailPopoverRow({
  entry,
  isActive,
  onJump,
}: {
  entry: NavRailEntry;
  isActive: boolean;
  onJump: (messageId: string) => void;
}) {
  const handlePress = useCallback(() => onJump(entry.id), [entry.id, onJump]);
  const rowStyle = useMemo(
    () => [styles.popoverRow, isActive && styles.popoverRowActive],
    [isActive],
  );

  return (
    <Pressable style={rowStyle} onPress={handlePress} accessibilityRole="button">
      <Text style={styles.popoverRowText} numberOfLines={1}>
        {entry.text}
      </Text>
    </Pressable>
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
