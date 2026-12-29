import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const android = new URL('../../../js/nicotine/secure-input/android/', import.meta.url);
const {default:encode} = await import(new URL('../qr/index.js',android));
const resolver = {}, stream = {}, bitmap = {};
let image, pixels;
function setImage(value) {
  image = encode(value, 'raw', {scale:10, border:4});
  width = height = image.length;
}
let width, height, text = 'otpauth://totp/example?secret=AAAA', closed = false;
setImage(text);
globalThis.mockQrJava = {
  elements: (_, array) => array,
  type(name) {
    return {
      constructor: () => () => ({}),
      staticField: () => () => ({}),
      staticMethod: method => {
        if (method === 'decodeStream') return () => bitmap;
        if (method === 'newInstance') return (_type, length) => { assert.ok(length <= 65536); return pixels = new Int32Array(length); };
        throw Error('Unexpected static method ' + name + '.' + method);
      },
      method(method) {
        if (method === 'getContentResolver') return () => resolver;
        if (method === 'openInputStream') return () => stream;
        if (method === 'getWidth') return () => width;
        if (method === 'getHeight') return () => height;
        if (method === 'getPixels') return (_, target, offset, stride, x, y, w, count) => {
          for (let row=0; row<count; row++)
            for (let col=0; col<w; col++)
              target[offset+row*stride+col] = image[y+row][x+col] ? -16777216 : -1;
        };
        if (method === 'recycle') return () => {};
        if (method === 'close') return () => { closed = true; };
        throw Error('Unexpected method ' + name + '.' + method);
      },
    };
  },
  release() {},
};
const source = (await readFile(new URL('../../../js/nicotine/secure-input/android/qr-image.js', import.meta.url), 'utf8'))
  .replace('./qr-reader.js',new URL('qr-reader.js',android).href)
  .replace("import {Java} from '../../../jni/java.js';", 'const Java = globalThis.mockQrJava;');
const {default: decode} = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
assert.equal(decode(null, [{}, {}]), text);
assert.equal(closed, true);
setImage('https://example.com/'); closed = false;
const {acceptQR} = await import('../authenticator.js');
assert.equal(acceptQR(decode(null, [{}, {}])), false);
assert.equal(acceptQR('otpauth://totp/example'), true);
assert.equal(acceptQR('otpauth-migration://offline?data=abc'), true);
assert.equal(closed, true);
width = 10000; height = 10000;
assert.throws(() => decode(null, [{}, {}]), /too large/);
delete globalThis.mockQrJava;
console.log('QR image worker orchestration passed');
