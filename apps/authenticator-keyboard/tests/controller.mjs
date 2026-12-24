import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {Authenticator} from '../authenticator.js';
import {backupRequest, serializeBackup} from '../backup-format.js';

const records = [];
let copied, locked = false, lastSecret;
const device = {
  supportsKeyboard:false, foreground:true, unlocked:true, hasAccounts:true,
  openVault() {
    return {
      snapshot:() => structuredClone(records),
      save:next => records.splice(0, records.length, ...next),
      close:() => { locked = true; },
    };
  },
  newAccountId:() => 'test',
  hmac(name, secret, counter) {
    lastSecret = secret;
    const value = Buffer.alloc(8);
    value.writeBigUInt64BE(counter);
    return createHmac(name, Buffer.from(secret)).update(value).digest('hex');
  },
  copySensitive(value) { copied = value; },
};
const app = {send() {}, actionResult(action, error) { this.result = {action, error}; }};
const codes = new Authenticator(app, device);
codes.refresh();
assert.equal(app.state.authenticatorOnly, true);
codes.importQR('https://example.com');
assert.equal(app.result.action, 'scan');
assert.equal(records.length, 0);
codes.importQR('otpauth://hotp/Test?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&counter=1');
assert.deepEqual(app.result, {action:'add-uri', error:''});
codes.refresh();
assert.equal(app.state.accounts[0].code, '287082');
assert(!('secret' in app.state.accounts[0]));
assert(lastSecret.every(byte => byte === 0));
codes.copyAccount('test');
assert.equal(copied, '287082');
assert.equal(records[0].counter, '2');
assert.equal(JSON.parse(serializeBackup(records)).accounts[0].counter, '2');
assert.equal(backupRequest('encrypt', 'synthetic-password', [1]).marker, 'AUTHBK01');
device.unlocked = false;
codes.refresh();
assert.equal(locked, true);
assert.deepEqual(app.state.accounts, []);
assert.throws(() => codes.copyAccount('test'), /Unlock/);
console.log('Shared controller QR import, HOTP, copy, backup and lock checks passed');
