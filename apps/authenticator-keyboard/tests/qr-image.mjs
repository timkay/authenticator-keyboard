import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const resolver = {}, stream = {}, bitmap = {}, pixels = {};
let width = 10, height = 20, text = 'otpauth://totp/example?secret=AAAA', closed = false;
globalThis.mockQrJava = {
  type(name) {
    return {
      constructor: () => () => ({}),
      staticField: () => () => ({}),
      staticMethod: method => {
        if (method === 'decodeStream') return () => bitmap;
        if (method === 'newInstance') return (_type, length) => { assert.equal(length, width * height); return pixels; };
        throw Error('Unexpected static method ' + name + '.' + method);
      },
      method(method) {
        if (method === 'getContentResolver') return () => resolver;
        if (method === 'openInputStream') return () => stream;
        if (method === 'getWidth') return () => width;
        if (method === 'getHeight') return () => height;
        if (method === 'getPixels' || method === 'recycle') return () => {};
        if (method === 'decode') return () => ({});
        if (method === 'getText') return () => text;
        if (method === 'close') return () => { closed = true; };
        throw Error('Unexpected method ' + name + '.' + method);
      },
    };
  },
  release() {},
};
const source = (await readFile(new URL('../../../js/nicotine/secure-input/android/qr-image.js', import.meta.url), 'utf8'))
  .replace("import {Java} from '../../../jni/java.js';", 'const Java = globalThis.mockQrJava;');
const {default: decode} = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
assert.equal(decode(null, [{}, {}]), text);
assert.equal(closed, true);
text = 'https://example.com/'; closed = false;
const {acceptQR} = await import('../authenticator.js');
assert.equal(acceptQR(decode(null, [{}, {}])), false);
assert.equal(acceptQR('otpauth://totp/example'), true);
assert.equal(acceptQR('otpauth-migration://offline?data=abc'), true);
assert.equal(closed, true);
width = 10000; height = 10000;
assert.throws(() => decode(null, [{}, {}]), /too large/);
delete globalThis.mockQrJava;
console.log('QR image worker orchestration passed');
