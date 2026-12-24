import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {codeFromDigest} from '../otp.js';

function code(algorithm, secret, counter, digits) {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  return codeFromDigest(createHmac(algorithm, secret).update(message).digest('hex'), digits);
}
const sha1 = '12345678901234567890';
assert.equal(code('sha1', sha1, 1, 8), '94287082');
assert.equal(code('sha1', sha1, 37037036, 8), '07081804');
assert.equal(code('sha256', '12345678901234567890123456789012', 1, 8), '46119246');
assert.equal(code('sha512', '1234567890123456789012345678901234567890123456789012345678901234', 1, 8), '90693936');
assert.equal(code('sha1', sha1, 0, 6), '755224');
assert.equal(code('sha1', sha1, 1, 6), '287082');
assert.throws(() => codeFromDigest('bad', 6));
console.log('RFC TOTP and HOTP vectors passed');
