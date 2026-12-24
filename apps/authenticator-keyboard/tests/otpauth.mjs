import assert from 'node:assert/strict';
import {parseOtpAuth} from '../otpauth.js';

const timed = parseOtpAuth('otpauth://totp/Alice%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=Example');
assert.equal(timed.label, 'Example: Alice@example.com');
assert.equal(timed.type, 'totp');
assert.equal(timed.digits, 6);
assert.equal(timed.period, 30);
assert.equal(timed.counter, 0n);
assert.equal(parseOtpAuth('otpauth://totp/A+B?secret=A').label, 'A+B');

const counter = parseOtpAuth('otpauth://hotp/Example:Alice?secret=ABCD&counter=9007199254740993&digits=8');
assert.equal(counter.label, 'Example:Alice');
assert.equal(counter.counter, 9007199254740993n);
assert.equal(counter.digits, 8);
assert.throws(() => parseOtpAuth('otpauth://hotp/Test?secret=ABCD'), /Counter is missing/);
assert.throws(() => parseOtpAuth('https://example.com'), /Not an authenticator/);
assert.throws(() => parseOtpAuth('otpauth://totp/Test?secret=A&digits=1.5'), /Invalid digits/);
console.log('OTP setup URI parsing passed');
