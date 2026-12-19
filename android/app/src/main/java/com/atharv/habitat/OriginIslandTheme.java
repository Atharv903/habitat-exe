package com.atharv.habitat;

import android.graphics.Color;

/**
 * Mirrors HABITAT.EXE's 5 selectable visual themes for the native Origin Island
 * notification accent and theme-adaptive interactive reminder overlay capsule.
 */
public final class OriginIslandTheme {
    public final String name;
    public final int bg;
    public final int border;
    public final int bevelHi;
    public final int bevelLo;
    public final int textPrimary;
    public final int textMuted;
    public final int accentOn;
    public final int accentClean;
    public final int accentWarn;
    public final int pipEmpty;
    public final int keyBg;
    public final int keyText;
    public final boolean isMonochromeLcd;

    // Pop-down island capsule palette: a dark bezel that grows out of the camera
    // cutout with lit, theme-toned text. Primary and secondary text are >= 4.5:1
    // against islandBg for every theme (LCD themes read as lit segments on a dark bezel).
    public int islandBg;
    public int islandStroke;
    public int islandText;
    public int islandTextMuted;
    public int islandAccent;
    public int islandDone;
    public int islandButtonBg;
    public int islandPipEmpty;

    private OriginIslandTheme(
        String name,
        int bg,
        int border,
        int bevelHi,
        int bevelLo,
        int textPrimary,
        int textMuted,
        int accentOn,
        int accentClean,
        int accentWarn,
        int pipEmpty,
        int keyBg,
        int keyText,
        boolean isMonochromeLcd
    ) {
        this.name = name;
        this.bg = bg;
        this.border = border;
        this.bevelHi = bevelHi;
        this.bevelLo = bevelLo;
        this.textPrimary = textPrimary;
        this.textMuted = textMuted;
        this.accentOn = accentOn;
        this.accentClean = accentClean;
        this.accentWarn = accentWarn;
        this.pipEmpty = pipEmpty;
        this.keyBg = keyBg;
        this.keyText = keyText;
        this.isMonochromeLcd = isMonochromeLcd;
    }

    private OriginIslandTheme island(
        String bg,
        String stroke,
        String text,
        String textMuted,
        String accent,
        String done,
        String buttonBg,
        String pipEmpty
    ) {
        this.islandBg = Color.parseColor(bg);
        this.islandStroke = Color.parseColor(stroke);
        this.islandText = Color.parseColor(text);
        this.islandTextMuted = Color.parseColor(textMuted);
        this.islandAccent = Color.parseColor(accent);
        this.islandDone = Color.parseColor(done);
        this.islandButtonBg = Color.parseColor(buttonBg);
        this.islandPipEmpty = Color.parseColor(pipEmpty);
        return this;
    }

    public static OriginIslandTheme fromName(String raw) {
        String key = raw == null ? "teal" : raw.trim().toLowerCase();
        switch (key) {
            case "terminal":
                return new OriginIslandTheme(
                    "terminal",
                    Color.parseColor("#0A110A"),
                    Color.parseColor("#237538"),
                    Color.parseColor("#35B856"),
                    Color.parseColor("#061409"),
                    Color.parseColor("#33FF66"),
                    Color.parseColor("#5DC97A"),
                    Color.parseColor("#33FF66"),
                    Color.parseColor("#33FF66"),
                    Color.parseColor("#C9B458"),
                    Color.parseColor("#144D22"),
                    Color.parseColor("#142614"),
                    Color.parseColor("#33FF66"),
                    false
                ).island("#050C07", "#1E5C2D", "#33FF66", "#4FC46E", "#33FF66", "#9DFFB6", "#0E1F12", "#123A1C");
            case "fluorescent":
                return new OriginIslandTheme(
                    "fluorescent",
                    Color.parseColor("#E4E1CF"),
                    Color.parseColor("#92907E"),
                    Color.parseColor("#FCFBF3"),
                    Color.parseColor("#92907E"),
                    Color.parseColor("#1A1F1C"),
                    Color.parseColor("#4B544E"),
                    Color.parseColor("#C4584C"),
                    Color.parseColor("#548768"),
                    Color.parseColor("#B89048"),
                    Color.parseColor("#C8C4B0"),
                    Color.parseColor("#ECE9D8"),
                    Color.parseColor("#1A1F1C"),
                    false
                ).island("#1C211E", "#454B45", "#ECE9D8", "#B4B1A2", "#ECE9D8", "#7FAE8E", "#2A302B", "#3A403A");
            case "amber":
                return new OriginIslandTheme(
                    "amber",
                    Color.parseColor("#FFA81A"),
                    Color.parseColor("#1A0F00"),
                    Color.parseColor("#1A0F00"),
                    Color.parseColor("#1A0F00"),
                    Color.parseColor("#1A0F00"),
                    Color.parseColor("#5A3A00"),
                    Color.parseColor("#1A0F00"),
                    Color.parseColor("#1A0F00"),
                    Color.parseColor("#1A0F00"),
                    Color.parseColor("#D4850A"),
                    Color.parseColor("#FFA81A"),
                    Color.parseColor("#1A0F00"),
                    true
                ).island("#1A0F00", "#5A3A00", "#FFB23A", "#C98A2A", "#FFA81A", "#FFD27A", "#2A1A02", "#4A3000");
            case "olive":
                return new OriginIslandTheme(
                    "olive",
                    Color.parseColor("#8C9476"),
                    Color.parseColor("#181C12"),
                    Color.parseColor("#181C12"),
                    Color.parseColor("#181C12"),
                    Color.parseColor("#181C12"),
                    Color.parseColor("#3C4230"),
                    Color.parseColor("#181C12"),
                    Color.parseColor("#181C12"),
                    Color.parseColor("#181C12"),
                    Color.parseColor("#737B5E"),
                    Color.parseColor("#8C9476"),
                    Color.parseColor("#181C12"),
                    true
                ).island("#11140C", "#3C4230", "#D2DDA4", "#9CA67C", "#C2D07F", "#E2EDB4", "#1D2215", "#33392A");
            case "teal":
            default:
                return new OriginIslandTheme(
                    "teal",
                    Color.parseColor("#C6C8C3"),
                    Color.parseColor("#8C8F8A"),
                    Color.parseColor("#E8E9E4"),
                    Color.parseColor("#7F837E"),
                    Color.parseColor("#171A1C"),
                    Color.parseColor("#494E50"),
                    Color.parseColor("#C85C52"),
                    Color.parseColor("#6B997A"),
                    Color.parseColor("#C49A52"),
                    Color.parseColor("#A5A8A2"),
                    Color.parseColor("#D1D3CE"),
                    Color.parseColor("#171A1C"),
                    false
                ).island("#16191B", "#3A4043", "#E4E6E1", "#A9AEAA", "#E4E6E1", "#7FB592", "#24292B", "#3A4043");
        }
    }
}
