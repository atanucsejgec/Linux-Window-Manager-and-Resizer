import {test, assertEqual} from './assert.js';
import {needsShiftPaste} from '../window-slots@local/lib/pasteKeys.js';

test('terminals paste with Ctrl+Shift+V', () => {
    for (const c of ['gnome-terminal-server', 'Gnome-terminal', 'org.gnome.Ptyxis', 'kitty', 'Alacritty',
        'org.wezfurlong.wezterm', 'foot', 'com.mitchellh.ghostty', 'konsole', 'xterm', 'Tilix', 'org.gnome.Console'])
        assertEqual([c, needsShiftPaste(c)], [c, true]);
});

test('other apps paste with Ctrl+V', () => {
    for (const c of ['google-chrome', 'Code', 'org.gnome.Nautilus', 'org.gnome.TextEditor', null, ''])
        assertEqual([c, needsShiftPaste(c)], [c, false]);
});
