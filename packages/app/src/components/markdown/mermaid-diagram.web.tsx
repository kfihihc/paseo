import mermaid from "mermaid";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import type { Theme } from "@/styles/theme";
import { createMermaidPalette } from "./mermaid-palette";
import type { MermaidPalette } from "./mermaid-webview-html";

export interface MermaidDiagramProps {
  definition: string;
}

interface MermaidDiagramViewProps extends MermaidDiagramProps {
  palette: MermaidPalette;
}

const SVG_HOST_STYLE: CSSProperties = {
  width: "100%",
  overflowX: "auto",
};

let nextDiagramId = 0;

function useStableDiagramId(): string {
  const idRef = useRef<string | null>(null);
  if (!idRef.current) {
    nextDiagramId += 1;
    idRef.current = `paseo-mermaid-${nextDiagramId}`;
  }
  return idRef.current;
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

function MermaidDiagramView({ definition, palette }: MermaidDiagramViewProps) {
  const { t } = useTranslation();
  const id = useStableDiagramId();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) {
      return;
    }

    const renderHost = host;
    let cancelled = false;
    renderHost.innerHTML = "";
    setFailed(false);
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      theme: "base",
      themeVariables: renderThemeVariables(palette),
    });

    async function renderDiagram() {
      try {
        const { svg, bindFunctions } = await mermaid.render(id, definition);
        if (cancelled) {
          return;
        }
        renderHost.innerHTML = svg;
        bindFunctions?.(renderHost);
      } catch {
        if (!cancelled) {
          setFailed(true);
        }
      }
    }

    void renderDiagram();

    return () => {
      cancelled = true;
    };
  }, [definition, id, palette]);

  const hostStyle = useMemo(() => SVG_HOST_STYLE, []);

  if (failed) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>{t("common.errors.unableToRenderMermaid")}</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <div ref={hostRef} style={hostStyle} />
    </View>
  );
}

export const MermaidDiagram = withUnistyles(MermaidDiagramView, (theme: Theme) => ({
  palette: createMermaidPalette(theme),
}));

const styles = StyleSheet.create((theme) => ({
  container: {
    marginVertical: theme.spacing[3],
    padding: theme.spacing[3],
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surface2,
    overflow: "hidden",
  },
  errorText: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
    lineHeight: Math.round(theme.fontSize.sm * 1.4),
  },
}));
