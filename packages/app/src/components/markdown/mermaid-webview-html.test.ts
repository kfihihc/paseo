import { describe, expect, it } from "vitest";
import { createMermaidWebViewHtml } from "./mermaid-webview-html";

describe("createMermaidWebViewHtml", () => {
  it("embeds the renderer script and diagram payload", () => {
    const html = createMermaidWebViewHtml({
      rendererScript: "window.__rendererLoaded = true;",
      definition: "graph TD\nA --> B\n",
      palette: {
        surface: "#101010",
        foreground: "#f8f8f8",
        foregroundMuted: "#888888",
        border: "#333333",
        accent: "#7dd3fc",
        fontFamily: "Inter",
      },
    });

    expect(html).toContain("window.__rendererLoaded = true;");
    expect(html).toContain('id="mermaid-root"');
    expect(html).toContain("window.__PASEO_MERMAID_RENDER__");
    expect(html).toContain("graph TD\\nA --> B\\n");
  });

  it("escapes closing script tags inside diagram source", () => {
    const html = createMermaidWebViewHtml({
      rendererScript: "",
      definition: 'graph TD\nA["</script><script>alert(1)</script>"]\n',
      palette: {
        surface: "#101010",
        foreground: "#f8f8f8",
        foregroundMuted: "#888888",
        border: "#333333",
        accent: "#7dd3fc",
        fontFamily: "Inter",
      },
    });

    expect(html).not.toContain("</script><script>alert(1)");
    expect(html).toContain("\\u003c/script>\\u003cscript>alert(1)\\u003c/script>");
  });
});
