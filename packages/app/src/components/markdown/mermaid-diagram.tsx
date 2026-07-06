import { useCallback, useMemo, useState } from "react";
import { Text, View, type StyleProp, type ViewStyle } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { useTranslation } from "react-i18next";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import type { Theme } from "@/styles/theme";
import { createMermaidPalette } from "./mermaid-palette";
import type { MermaidPalette } from "./mermaid-webview-html";
import { createMermaidWebViewHtml } from "./mermaid-webview-html";
import { mermaidWebViewScript } from "./mermaid-webview-script";

export interface MermaidDiagramProps {
  definition: string;
}

interface MermaidDiagramViewProps extends MermaidDiagramProps {
  palette: MermaidPalette;
}

interface MermaidWebViewMessage {
  type: "height" | "error";
  height?: number;
}

const MIN_WEBVIEW_HEIGHT = 96;
const INITIAL_WEBVIEW_HEIGHT = 220;
const WEBVIEW_ORIGIN_WHITELIST = ["*"];

function parseMermaidMessage(event: WebViewMessageEvent): MermaidWebViewMessage | null {
  try {
    const message = JSON.parse(event.nativeEvent.data) as MermaidWebViewMessage;
    return message.type === "height" || message.type === "error" ? message : null;
  } catch {
    return null;
  }
}

function MermaidDiagramView({ definition, palette }: MermaidDiagramViewProps) {
  const { t } = useTranslation();
  const [height, setHeight] = useState(INITIAL_WEBVIEW_HEIGHT);
  const [failed, setFailed] = useState(false);
  const source = useMemo(
    () => ({
      html: createMermaidWebViewHtml({
        rendererScript: mermaidWebViewScript,
        definition,
        palette,
      }),
    }),
    [definition, palette],
  );
  const webViewStyle = useMemo<StyleProp<ViewStyle>>(() => [styles.webView, { height }], [height]);

  const handleMessage = useCallback((event: WebViewMessageEvent) => {
    const message = parseMermaidMessage(event);
    if (!message) {
      return;
    }
    if (message.type === "error") {
      setFailed(true);
      return;
    }
    if (typeof message.height === "number" && Number.isFinite(message.height)) {
      setHeight(Math.max(MIN_WEBVIEW_HEIGHT, Math.ceil(message.height)));
    }
  }, []);

  if (failed) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>{t("common.errors.unableToRenderMermaid")}</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <WebView
        source={source}
        style={webViewStyle}
        originWhitelist={WEBVIEW_ORIGIN_WHITELIST}
        javaScriptEnabled
        scrollEnabled={false}
        onMessage={handleMessage}
        setSupportMultipleWindows={false}
      />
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
  webView: {
    width: "100%",
    backgroundColor: "transparent",
  },
  errorText: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
    lineHeight: Math.round(theme.fontSize.sm * 1.4),
  },
}));
