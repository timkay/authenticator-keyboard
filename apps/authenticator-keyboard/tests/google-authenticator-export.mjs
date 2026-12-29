import assert from 'node:assert/strict';
import {transferPages, transferQR} from '../google-authenticator-export.js';
import {parseGoogleAuthenticatorExport} from '../google-authenticator-import.js';
import {readQR} from '../../../js/nicotine/secure-input/android/qr-reader.js';
import {Authenticator} from '../authenticator.js';

function scan(rows) {
  const size = rows.length * 5;
  const pixels = new Uint8Array(size * size);
  for (let i = 0; i < pixels.length; i++)
    pixels[i] = rows[Math.floor(i / size / 5)][Math.floor(i % size / 5)] === '1' ? 0 : 255;
  return readQR(size, size, pixels);
}
const records = Array.from({length:23}, (_, i) => ({
  id:String(i), label:'École: User ' + i, secret:'NBSWY3DP', period:30,
  digits:i % 2 ? 8 : 6, algorithm:['SHA1','SHA256','SHA512'][i%3],
  type:i%2 ? 'hotp' : 'totp', counter:i%2 ? '9223372036854775807' : '0',
}));
const pages = transferPages(records);
assert.ok(pages.length > 1);
const decoded = pages.flatMap((page, i) => {
  const uri = scan(transferQR(pages, i, 123));
  const bytes = Buffer.from(new URL(uri).searchParams.get('data'), 'base64');
  assert.deepEqual([...bytes.subarray(-8)], [16,1,24,pages.length,32,i,40,123]);
  return parseGoogleAuthenticatorExport(uri);
});
assert.deepEqual(decoded, records.map(({id, ...rest}) => rest));
assert.throws(() => transferPages([]), /Select/);
assert.throws(() => transferPages([{...records[0],period:60}]), /30-second/);
assert.throws(() => transferPages([{...records[0],label:'x'.repeat(1000)}]), /too large/);

let symbol, prompts = 0;
const device = {
  supportsKeyboard:false, foreground:true, unlocked:true, hasAccounts:true,
  authentication:{lock() { device.unlocked = false; }, takeError() {}},
  unlock() { prompts++; },
  newAccountId:() => '12345678-1234-1234-1234-123456789abc',
  openVault:() => ({snapshot:() => structuredClone(records), close() {}}),
  hmac:() => '00'.repeat(20),
};
const app = {send() {}, evaluate(script) {
  if (script.startsWith('window.showTransfer(')) symbol = JSON.parse(script.slice(20,-1));
}};
const codes = new Authenticator(app,device);
codes.refresh();
codes.startTransfer(['1']);
assert.equal(prompts, 1);
codes.refresh();
assert.equal(symbol, undefined);
assert.throws(() => codes.showTransfer(0), /Unlock/);
device.unlocked = true;
codes.refresh();
assert.equal(symbol.total, 1);
assert.deepEqual(parseGoogleAuthenticatorExport(scan(symbol.rows)), [decoded[1]]);
assert.ok(!JSON.stringify(app.state).includes('NBSWY3DP'));
assert.ok(!JSON.stringify(app.state).includes('rows'));
device.foreground = false;
codes.refresh();
assert.equal(codes.transfer, null);
assert.throws(() => codes.showTransfer(0), /new transfer/);
console.log('QR selection, authentication, lock, migration batches and camera round trips passed');
