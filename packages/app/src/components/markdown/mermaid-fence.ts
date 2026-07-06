export interface MermaidFenceInput {
  sourceInfo?: string;
  content?: string;
}

export function getMermaidFenceDefinition(input: MermaidFenceInput): string | null {
  const language = input.sourceInfo?.trim().split(/\s+/)[0]?.toLowerCase();
  if (language !== "mermaid") {
    return null;
  }
  return input.content ?? "";
}
