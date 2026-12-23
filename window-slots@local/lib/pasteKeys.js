// Which paste keys an app expects. Pure module (no Shell imports).

const TERMINALS = /terminal|ptyxis|kitty|alacritty|wezterm|^foot|ghostty|konsole|xterm|tilix|org\.gnome\.console|kgx|terminator|guake|tilda|blackbox/i;

/** Terminals paste with Ctrl+Shift+V (Ctrl+V is a terminal key there). */
export function needsShiftPaste(wmClass) {
    return !!wmClass && TERMINALS.test(wmClass);
}
