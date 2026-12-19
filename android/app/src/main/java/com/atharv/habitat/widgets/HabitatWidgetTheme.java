package com.atharv.habitat.widgets;

import android.graphics.Color;
import java.util.Locale;

/**
 * Mirrors HABITAT.EXE's 5 selectable visual themes for native Android home-screen
 * widgets and the single-habit configuration screen.
 *
 * Color values are derived directly from src/styles/tokens.css,
 * src/styles/tokens-v2.css, src/styles/themes.css, and OriginIslandTheme.java.
 * Every theme guarantees WCAG AA contrast (>= 4.5:1) for textPrimary/surface,
 * textMuted/surface, and btnText/btnBg.
 */
public final class HabitatWidgetTheme {
    public final String name;
    public final int surface;
    public final int surfaceAlt;
    public final int border;
    public final int textPrimary;
    public final int textMuted;
    public final int accent;
    public final int accentBg;
    public final int done;
    public final int track;
    public final int danger;
    public final int btnBg;
    public final int btnText;

    // Extra visual helpers for crisp Canvas rendering.
    public final int bevelHi;
    public final int bevelLo;
    public final int[] heatmapRamp;
    public final boolean isMonochromeLcd;
    public final boolean isDark;

    private HabitatWidgetTheme(
        String name,
        int surface,
        int surfaceAlt,
        int border,
        int textPrimary,
        int textMuted,
        int accent,
        int accentBg,
        int done,
        int track,
        int danger,
        int btnBg,
        int btnText,
        int bevelHi,
        int bevelLo,
        int[] heatmapRamp,
        boolean isMonochromeLcd,
        boolean isDark
    ) {
        this.name = name;
        this.surface = surface;
        this.surfaceAlt = surfaceAlt;
        this.border = border;
        this.textPrimary = textPrimary;
        this.textMuted = textMuted;
        this.accent = accent;
        this.accentBg = accentBg;
        this.done = done;
        this.track = track;
        this.danger = danger;
        this.btnBg = btnBg;
        this.btnText = btnText;
        this.bevelHi = bevelHi;
        this.bevelLo = bevelLo;
        this.heatmapRamp = heatmapRamp;
        this.isMonochromeLcd = isMonochromeLcd;
        this.isDark = isDark;
    }

    public static HabitatWidgetTheme forTheme(String themeName) {
        String key = themeName == null ? "teal" : themeName.trim().toLowerCase(Locale.US);
        switch (key) {
            case "terminal":
                return new HabitatWidgetTheme(
                    "terminal",
                    Color.parseColor("#0A110A"), // --bg-surface (14.25:1 with #33FF66)
                    Color.parseColor("#0D190D"), // --hm-0
                    Color.parseColor("#237538"), // --border-mid
                    Color.parseColor("#33FF66"), // --text-primary
                    Color.parseColor("#5DC97A"), // --text-muted (9.20:1)
                    Color.parseColor("#33FF66"), // --ui-accent
                    Color.parseColor("#0D2B14"), // --title-start
                    Color.parseColor("#33FF66"), // --success-green
                    Color.parseColor("#144D22"), // --switch-led-dim
                    Color.parseColor("#FF6B6B"), // --danger-red
                    Color.parseColor("#142614"), // --switch-paddle-bg
                    Color.parseColor("#33FF66"), // --switch-led-on (11.87:1)
                    Color.parseColor("#35B856"), // --border-light
                    Color.parseColor("#061409"), // --border-dark
                    new int[] {
                        Color.parseColor("#0D190D"),
                        Color.parseColor("#15421D"),
                        Color.parseColor("#1E732F"),
                        Color.parseColor("#28B348"),
                        Color.parseColor("#33FF66")
                    },
                    false,
                    true
                );

            case "fluorescent":
                return new HabitatWidgetTheme(
                    "fluorescent",
                    Color.parseColor("#E4E1CF"), // --bg-window (12.71:1 with #1A1F1C)
                    Color.parseColor("#F7F6EC"), // --bg-surface
                    Color.parseColor("#4C4B40"), // --border-dark
                    Color.parseColor("#1A1F1C"), // --text-primary
                    Color.parseColor("#4B544E"), // --text-muted (5.96:1)
                    Color.parseColor("#3C4B57"), // --progress-blue
                    Color.parseColor("#D8E0B8"), // --bg-well
                    Color.parseColor("#548768"), // --switch-led-clean
                    Color.parseColor("#C8C4B0"), // pipEmpty
                    Color.parseColor("#A80000"), // --danger-red
                    Color.parseColor("#ECE9D8"), // --switch-paddle-bg
                    Color.parseColor("#1A1F1C"), // --text-primary (13.70:1)
                    Color.parseColor("#FCFBF3"), // --border-light
                    Color.parseColor("#92907E"), // --border-shadow
                    new int[] {
                        Color.parseColor("#F7F6EC"),
                        Color.parseColor("#C7D1D6"),
                        Color.parseColor("#8FA3B0"),
                        Color.parseColor("#5B7282"),
                        Color.parseColor("#3C4B57")
                    },
                    false,
                    false
                );

            case "amber":
                return new HabitatWidgetTheme(
                    "amber",
                    Color.parseColor("#FFA81A"), // amber LCD plate (9.77:1 with #1A0F00)
                    Color.parseColor("#F29D12"),
                    Color.parseColor("#1A0F00"),
                    Color.parseColor("#1A0F00"),
                    Color.parseColor("#4A2E00"), // (6.46:1)
                    Color.parseColor("#1A0F00"),
                    Color.parseColor("#FFD27A"),
                    Color.parseColor("#1A0F00"),
                    Color.parseColor("#D4850A"),
                    Color.parseColor("#1A0F00"),
                    Color.parseColor("#1A0F00"),
                    Color.parseColor("#FFA81A"), // (9.77:1)
                    Color.parseColor("#1A0F00"),
                    Color.parseColor("#1A0F00"),
                    new int[] {
                        Color.parseColor("#E69614"),
                        Color.parseColor("#CC8512"),
                        Color.parseColor("#915E0C"),
                        Color.parseColor("#563606"),
                        Color.parseColor("#1A0F00")
                    },
                    true,
                    false
                );

            case "olive":
                return new HabitatWidgetTheme(
                    "olive",
                    Color.parseColor("#8C9476"), // olive LCD plate (5.45:1 with #181C12)
                    Color.parseColor("#80886B"),
                    Color.parseColor("#181C12"),
                    Color.parseColor("#181C12"),
                    Color.parseColor("#262B1E"), // (4.57:1)
                    Color.parseColor("#181C12"),
                    Color.parseColor("#9EA687"),
                    Color.parseColor("#181C12"),
                    Color.parseColor("#6D755A"),
                    Color.parseColor("#181C12"),
                    Color.parseColor("#181C12"),
                    Color.parseColor("#8C9476"), // (5.45:1)
                    Color.parseColor("#181C12"),
                    Color.parseColor("#181C12"),
                    new int[] {
                        Color.parseColor("#7D8568"),
                        Color.parseColor("#6A7157"),
                        Color.parseColor("#4F553F"),
                        Color.parseColor("#343928"),
                        Color.parseColor("#181C12")
                    },
                    true,
                    false
                );

            case "teal":
            default:
                return new HabitatWidgetTheme(
                    "teal",
                    Color.parseColor("#C6C8C3"), // plate bg (11.20:1 with #111111)
                    Color.parseColor("#D8DAD5"),
                    Color.parseColor("#404040"), // --border-dark
                    Color.parseColor("#111111"), // --text-primary
                    Color.parseColor("#3A3E3C"), // --switch-plate-text (6.44:1)
                    Color.parseColor("#000080"), // --progress-blue
                    Color.parseColor("#008080"), // --desktop-teal
                    Color.parseColor("#006B2D"), // --success-green
                    Color.parseColor("#9EA29C"),
                    Color.parseColor("#A80000"), // --danger-red
                    Color.parseColor("#D1D3CE"), // --switch-paddle-bg
                    Color.parseColor("#111111"), // --text-primary (12.52:1)
                    Color.parseColor("#E8E9E4"), // --switch-paddle-hi
                    Color.parseColor("#7F837E"), // --switch-paddle-lo
                    new int[] {
                        Color.parseColor("#E8E9E4"),
                        Color.parseColor("#9ECAE1"),
                        Color.parseColor("#4292C6"),
                        Color.parseColor("#1084D0"),
                        Color.parseColor("#000080")
                    },
                    false,
                    false
                );
        }
    }
}
