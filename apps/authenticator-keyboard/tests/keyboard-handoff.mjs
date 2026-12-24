import assert from 'node:assert/strict';

// Exercise preference access without sending real keys.
let released = [];
let savedEnter = false, applied = false;
const preferences = {}, editor = {}, returnedEditor = {};
globalThis.nicotine = {platform:'android'};
globalThis.Native = {library:() => ({})};
globalThis.__jni = {
  host: {},
  findClass: name => name,
  bind: (type, member) => {
    if (type === 'android/content/SharedPreferences' && member === 'getBoolean')
      return (target, key) => { assert.equal(target, preferences); assert.equal(key, 'appendEnter'); return savedEnter; };
    if (type === 'android/content/SharedPreferences' && member === 'edit') return () => editor;
    if (type === 'android/content/SharedPreferences$Editor' && member === 'putBoolean')
      return (target, key, value) => { assert.equal(target, editor); assert.equal(key, 'appendEnter'); savedEnter = value; return returnedEditor; };
    if (type === 'android/content/SharedPreferences$Editor' && member === 'apply')
      return target => { assert.equal(target, editor); applied = true; };
    throw Error('Unexpected JNI binding: ' + type + '.' + member);
  },
  array: (type, values) => ({type, values}),
  release: value => released.push(value),
};
const {MobileInput} = await import('../../../js/nicotine/secure-input/android/input.js');
const adapter = {preferences:() => preferences};
MobileInput.prototype.enter.call(adapter, true);
assert.equal(applied, true);
assert.equal(MobileInput.prototype.appendEnter.call(adapter), true);
assert(released.includes(returnedEditor));
assert(released.includes(editor));
assert(released.includes(preferences));
console.log('Keyboard handoff passed');
