import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

let picked, nextResult, lastWorker;
const host = {}, uri = {};
globalThis.backupJava = {
  type(name) {
    return {
      constructor: () => action => ({action}),
      method(method) {
        if (method === 'startActivityForResult') return (_host, intent, request) => { picked = {intent, request}; };
        if (method === 'getData') return () => uri;
        if (method === 'getContentResolver' || method === 'query') return () => ({});
        if (method === 'getColumnIndex') return () => 0;
        if (method === 'moveToFirst') return () => true;
        if (method === 'getString') return () => 'backup.authbackup';
        return intent => intent;
      },
    };
  },
  release() {},
};
globalThis.backupWorker = class {
  constructor(entry, input, references) { this.entry = entry; this.input = structuredClone(input); this.references = references; lastWorker = this; }
  poll() { const result = nextResult; nextResult = undefined; return result; }
  cancel() { this.cancelled = true; }
};
const source = (await readFile(new URL('../../../js/nicotine/secure-input/android/backup.js', import.meta.url), 'utf8'))
  .replace("import {Java} from '../../../jni/java.js';", 'const Java = globalThis.backupJava;')
  .replace("import {Worker} from '../../android/worker.js';", 'const Worker = globalThis.backupWorker;');
const {Backup} = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const backup = new Backup(host);
backup.start(false);
assert.equal(picked.intent.action, 'android.intent.action.OPEN_DOCUMENT');
assert.equal(backup.activityResult(picked.request + 1, -1, {}), false);
assert.equal(backup.activityResult(picked.request, -1, {}), true);
assert.deepEqual(lastWorker.references, [host, uri]);
assert.equal(lastWorker.input.mode, 'read');
nextResult = [1,2,3]; backup.poll();
assert.equal(backup.hasRestore, true);
assert.equal(backup.restoreName, 'backup.authbackup');
assert.deepEqual(backup.takeDocument(), [1,2,3]);
backup.finishRestore(true);
assert.equal(backup.takeResult(), 'Encrypted backup restored.');
backup.start(true, [4,5]);
assert.equal(picked.intent.action, 'android.intent.action.CREATE_DOCUMENT');
backup.activityResult(picked.request, -1, {});
assert.deepEqual(lastWorker.input.bytes, [4,5]);
nextResult = null; backup.poll();
assert.equal(backup.takeResult(), 'Encrypted backup saved.');
backup.start(false); backup.activityResult(picked.request, -1, {});
backup.cancel();
assert.equal(lastWorker.cancelled, true);
assert.equal(backup.takeResult(), 'Backup cancelled.');
assert.equal(backup.busy, false);
const lateRead = [42, 53];
nextResult = lateRead;
backup.start(false);
backup.poll();
assert.deepEqual(lateRead, [0, 0], 'Discard and wipe bytes returned after cancellation');
assert.equal(backup.hasRestore, false, 'Old result must not populate the next restore');
assert.equal(backup.busy, true);
backup.cancel();
backup.start(false); backup.activityResult(picked.request, 0, null);
assert.equal(backup.takeResult(), 'Backup cancelled.');
delete globalThis.backupJava; delete globalThis.backupWorker;
console.log('Backup picker and worker handoff passed');
