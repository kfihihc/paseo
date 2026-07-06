export interface MermaidPalette {
  surface: string;
  foreground: string;
  foregroundMuted: string;
  border: string;
  accent: string;
  fontFamily: string;
}

interface MermaidWebViewHtmlInput {
  rendererScript: string;
  definition: string;
  palette: MermaidPalette;
}

function stringifyForInlineScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function createMermaidWebViewHtml(input: MermaidWebViewHtmlInput): string {
  const payload = stringifyForInlineScript({
    definition: input.definition,
    palette: input.palette,
  });

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no"
    />
  </head>
  <body>
    <div id="mermaid-root"></div>
    <script>${input.rendererScript}</script>
    <script>window.__PASEO_MERMAID_RENDER__(${payload});</script>
  </body>
</html>`;
}
