import assert from 'node:assert/strict';
import {parseGoogleAuthenticatorExport} from '../google-authenticator-import.js';

const field = (tag, value) => Buffer.concat([Buffer.from([tag, value.length]), value]);
const account = (name, issuer, type) => Buffer.concat([
  field(10, Buffer.from('hello')), field(18, Buffer.from(name)), field(26, Buffer.from(issuer)),
  Buffer.from([32, 1, 40, 1, 48, type, 56, 7]),
]);
const bytes = Buffer.concat([field(10, account('alice', 'Mail', 2)), field(10, account('bob', 'Work', 1))]);
const uri = 'otpauth-migration://offline?data=' + encodeURIComponent(bytes.toString('base64'));
const result = parseGoogleAuthenticatorExport(uri);
assert.equal(result.length, 2);
assert.equal(result[0].label, 'Mail: alice');
assert.equal(result[0].secret, 'NBSWY3DP');
assert.equal(result[0].type, 'totp');
assert.equal(result[1].type, 'hotp');
assert.equal(result[1].counter, '7');
// This synthetic HOTP secret produces a literal '+' in the Base64 query value.
const hotp = Buffer.concat([
  field(10, Buffer.from([0xe0, 0xef, 0xbe])), field(18, Buffer.from('Counter')),
  Buffer.from([32, 1, 40, 1, 48, 1, 56]),
  Buffer.from([0x81, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x10]),
]);
const data = field(10, hotp).toString('base64');
assert.ok(data.includes('+'));
for (const query of [data, encodeURIComponent(data)]) {
  const [imported] = parseGoogleAuthenticatorExport('otpauth-migration://offline?data=' + query);
  assert.equal(imported.secret, '4DX34');
  assert.equal(imported.counter, '9007199254740993');
}
assert.throws(() => parseGoogleAuthenticatorExport('otpauth-migration://offline?data=CgYB'), /Truncated/);
assert.throws(() => parseGoogleAuthenticatorExport('otpauth-migration://offline'), /no data/);
console.log('Authenticator export parsing passed');
