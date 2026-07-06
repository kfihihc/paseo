import { describe, expect, it } from "vitest";
import { getMermaidFenceDefinition } from "./mermaid-fence";

describe("getMermaidFenceDefinition", () => {
  it("returns the diagram source for mermaid fences", () => {
    expect(
      getMermaidFenceDefinition({
        sourceInfo: "mermaid",
        content: "graph TD\nA --> B\n",
      }),
    ).toBe("graph TD\nA --> B\n");
  });

  it("matches mermaid fence info case-insensitively before extra attributes", () => {
    expect(
      getMermaidFenceDefinition({
        sourceInfo: "Mermaid {theme:neutral}",
        content: "sequenceDiagram\nAlice->>Bob: Hi\n",
      }),
    ).toBe("sequenceDiagram\nAlice->>Bob: Hi\n");
  });

  it("leaves non-mermaid fences on the code renderer path", () => {
    expect(
      getMermaidFenceDefinition({
        sourceInfo: "typescript",
        content: "const value = 1;\n",
      }),
    ).toBeNull();
  });
});
