// Tiny test harness for pure modules (run with: gjs -m tests/run.js)
const tests = [];

export function test(name, fn) {
    tests.push({name, fn});
}

export function assertEqual(actual, expected) {
    const a = JSON.stringify(actual);
    const e = JSON.stringify(expected);
    if (a !== e)
        throw new Error(`expected ${e}, got ${a}`);
}

export async function run() {
    let passed = 0, failed = 0;
    for (const {name, fn} of tests) {
        try {
            await fn();
            passed++;
        } catch (err) {
            failed++;
            print(`FAIL ${name}: ${err.message}`);
        }
    }
    return {passed, failed};
}
