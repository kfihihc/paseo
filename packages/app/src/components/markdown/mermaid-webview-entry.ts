import mermaid from "mermaid";
import type { MermaidPalette } from "./mermaid-webview-html";

interface MermaidRenderPayload {
  definition: string;
  palette: MermaidPalette;
}

type OutboundMessage = { type: "height"; height: number } | { type: "error"; message: string };

declare global {
  interface Window {
    ReactNativeWebView?: {
      postMessage?: (data: string) => void;
    };
    __PASEO_MERMAID_RENDER__?: (payload: MermaidRenderPayload) => void;
  }
}

function sendToNative(message: OutboundMessage): void {
  window.ReactNativeWebView?.postMessage?.(JSON.stringify(message));
}

function renderThemeVariables(palette: MermaidPalette) {
  return {
    background: palette.surface,
    mainBkg: palette.surface,
    primaryColor: palette.surface,
    primaryTextColor: palette.foreground,
    primaryBorderColor: palette.border,
    secondaryColor: palette.surface,
    secondaryTextColor: palette.foreground,
    secondaryBorderColor: palette.border,
    tertiaryColor: palette.surface,
    tertiaryTextColor: palette.foreground,
    tertiaryBorderColor: palette.border,
    lineColor: palette.foregroundMuted,
    textColor: palette.foreground,
    nodeTextColor: palette.foreground,
    edgeLabelBackground: palette.surface,
    clusterBkg: palette.surface,
    clusterBorder: palette.border,
    noteBkgColor: palette.surface,
    noteTextColor: palette.foreground,
    noteBorderColor: palette.border,
    fontFamily: palette.fontFamily,
  };
}

function installStyles(palette: MermaidPalette): void {
  document.documentElement.style.background = "transparent";
  document.body.style.margin = "0";
  document.body.style.padding = "0";
  document.body.style.background = "transparent";
  document.body.style.color = palette.foreground;
  document.body.style.fontFamily = palette.fontFamily;
}

function reportHeight(root: HTMLElement): void {
  const rect = root.getBoundingClientRect();
  const height = Math.ceil(Math.max(rect.height, document.documentElement.scrollHeight, 96));
  sendToNative({ type: "height", height });
}

async function renderMermaid(payload: MermaidRenderPayload): Promise<void> {
  const root = document.getElementById("mermaid-root");
  if (!root) {
    sendToNative({ type: "error", message: "Missing Mermaid root element" });
    return;
  }

  installStyles(payload.palette);
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    theme: "base",
    themeVariables: renderThemeVariables(payload.palette),
  });

  try {
    const { svg, bindFunctions } = await mermaid.render("paseo-mermaid-svg", payload.definition);
    root.innerHTML = svg;
    bindFunctions?.(root);
    requestAnimationFrame(() => reportHeight(root));
  } catch (error) {
    root.textContent = "";
    sendToNative({
      type: "error",
      message: error instanceof Error ? error.message : "Unable to render Mermaid diagram",
    });
  }
}

window.__PASEO_MERMAID_RENDER__ = (payload: MermaidRenderPayload): void => {
  void renderMermaid(payload);
};
