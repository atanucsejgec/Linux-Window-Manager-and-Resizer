import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import {run} from './assert.js';

const dir = GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]);
const files = [];
const en = Gio.File.new_for_path(dir).enumerate_children('standard::name', 0, null);
let info;
while ((info = en.next_file(null)))
    if (/^test_.*\.js$/.test(info.get_name()))
        files.push(info.get_name());
files.sort();

let importFailures = 0;
for (const f of files) {
    try {
        await import(`./${f}`);
    } catch (err) {
        importFailures++;
        print(`FAIL import ${f}: ${err.message}`);
    }
}

const {passed, failed} = await run();
const total = failed + importFailures;
print(`${passed} passed, ${total} failed`);
if (total > 0)
    imports.system.exit(1);
