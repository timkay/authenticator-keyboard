import assert from 'node:assert/strict';

const fields = new Map();
globalThis.nicotine = {platform:'android'};
globalThis.Native = {library:() => ({})};
globalThis.__jni = {
  host:{}, findClass:name => name, release() {}, array:(_type, values) => [...values],
  bind:(type, member, _descriptor, kind) => {
    if (type.endsWith('/Keyboard') && kind === 'field') return (...args) =>
      args.length ? fields.set(member, args[0]) : fields.get(member);
    if (type === 'android/os/SystemClock' && member === 'elapsedRealtime') return () => 1234n;
    throw Error('Unexpected JNI binding: ' + type + '.' + member);
  },
};
const {MobileInput} = await import('../../../js/nicotine/secure-input/android/input.js');
const {keyboardReports} = await import('../keyboard.js');
const adapter = {options:{keyboardReports}, keyboard:{set:(key, value) => fields.set(key, value), get:key => fields.get(key)}};
MobileInput.prototype.queueText.call(adapter, 'a1', true);
assert.equal(fields.get('pending'), 'a1');
assert.equal(fields.get('pendingReturn'), true);
assert.equal(fields.get('received'), 1234n);
assert.deepEqual(fields.get('pendingReports'), [0,4,0,30]);
assert.equal(fields.get('shareError'), null);
MobileInput.prototype.queueText.call(adapter, 'é', false);
assert.equal(fields.get('pending'), null);
assert.equal(fields.get('pendingReports'), null);
assert.match(fields.get('shareError'), /printable English/);
console.log('Shared-text queue passed');
