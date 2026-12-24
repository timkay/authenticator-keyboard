import assert from 'node:assert/strict';
let snapshot = [], written, result, closed = false;
const vault = {snapshot:() => snapshot, save:value => {written = value;}, close:() => {closed = true;}};
globalThis.nicotine = {platform:'android'};
globalThis.Native = {library:() => ({})};
globalThis.__jni = {
  host:{}, findClass:name => name, release() {},
  bind:(type, member) => {
    if (type === 'org/json/JSONObject' && member === '<init>') return value => JSON.parse(value);
    if (type === 'org/json/JSONObject' && member === 'getInt') return (value, key) => value[key];
    if (type === 'org/json/JSONObject' && member === 'getJSONArray') return (value, key) => value[key];
    if (type === 'org/json/JSONObject' && member === 'getString') return (value, key) => String(value[key]);
    if (type === 'org/json/JSONObject' && member === 'toString') return value => JSON.stringify(value);
    if (type === 'org/json/JSONArray' && member === '<init>') return value => JSON.parse(value);
    if (type === 'org/json/JSONArray' && member === 'getJSONObject') return (value, index) => value[index];
    if (type === 'org/json/JSONArray' && member === 'length') return value => value.length;
    if (type === 'org/json/JSONArray' && member === 'toString') return value => JSON.stringify(value);
    throw Error('Unexpected JNI binding: ' + type + '.' + member);
  },
};
const {Authenticator} = await import('../authenticator.js');
const record = {label:'Test', secret:'MY', type:'hotp', algorithm:'SHA1', digits:6, period:30, counter:'9223372036854775807'};
const {readRecords} = await import('../../../js/nicotine/secure-input/android/vault.js');
const controller = {device:{readRecords}, accounts:null, newAccountId:() => 'new-id', ensureUnlocked() {}, openVault:() => vault,
  backupJob:{finishRestore:success => { result = success; }}};
Authenticator.prototype.finishRestore.call(controller, JSON.stringify({version:1, accounts:[record]}));
assert.equal(result, true);
assert.equal(closed, true);
assert.equal(written[0].counter, '9223372036854775807');
assert.equal(written[0].id, 'new-id');
result = undefined; written = undefined; closed = false;
assert.throws(() => Authenticator.prototype.finishRestore.call(controller,
  JSON.stringify({version:1, accounts:[record, {...record, secret:'MZ'}]})), /Invalid setup key/);
assert.equal(result, false);
assert.equal(closed, true);
assert.equal(written, undefined, 'Invalid backups must not change the vault');
const many = Array.from({length:1001}, (_, index) => ({...record, label:'Account ' + index}));
let nextId = 0;
controller.newAccountId = () => String(++nextId);
function restore(accounts) {
  Authenticator.prototype.finishRestore.call(controller, JSON.stringify({version:1, accounts}));
  assert.equal(result, true);
  assert.deepEqual(written.map(account => account.label), accounts.map(account => account.label));
}
restore(many);
// The version and accounts wrapper adds bytes beyond the vault's JSON array.
const large = [{...record, id:'1'}];
large[0].label += 'a'.repeat(512 * 1024 - JSON.stringify(large).length);
restore(large);
const {Backup} = await import('../../../js/nicotine/secure-input/android/backup.js');
const workerController = Object.create(Authenticator.prototype);
workerController.backupJob = new Backup({});
const latePlaintext = [17, 23];
workerController.backupWorker = {cancel() {}, poll:() => latePlaintext};
workerController.cancelBackup();
assert.equal(workerController.backupWorker, null, 'A cancelled derivation must release the active slot immediately');
workerController.backupJob.poll();
assert.deepEqual(latePlaintext, [0, 0]);
workerController.backupMode = 'restore';
workerController.backupJob.current = {exporting:false};
workerController.backupWorker = {poll() { throw Error('AEADBadTagException'); }};
workerController.pollBackup();
assert.match(workerController.backupJob.takeResult(), /password is incorrect/);
assert.equal(workerController.backupJob.busy, false);
console.log('Backup handoff passed');
