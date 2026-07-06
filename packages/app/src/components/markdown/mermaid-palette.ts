import type { Theme } from "@/styles/theme";
import type { MermaidPalette } from "./mermaid-webview-html";

export function createMermaidPalette(theme: Theme): MermaidPalette {
  return {
    surface: theme.colors.surface2,
    foreground: theme.colors.foreground,
    foregroundMuted: theme.colors.foregroundMuted,
    border: theme.colors.border,
    accent: theme.colors.accentBright,
    fontFamily: theme.fontFamily.ui,
  };
}
