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
