import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const keyboard = {registering:true, registered:false, trying:null, host:null,
  candidates:[], candidatesNeeded:true, busy:false, typingGeneration:1, hid:{}};
const preferences = {}, editor = {}, saved = {};
let reconnects = 0, next = 0, disconnected = null;
globalThis.mockHidJava = {
  type(name) {
    return {
      staticMethod:() => () => ({}),
      constructor:() => () => ({}),
      field:key => (target, ...values) => values.length ? (target[key] = values[0]) : target[key],
      method(method) {
        if (method === 'equals') return (a,b) => a === b;
        if (method === 'clear') return list => { list.length = 0; };
        if (method === 'reconnect') return () => { reconnects++; };
        if (method === 'nextComputer') return () => { next++; };
        if (method === 'disconnect') return (_hid, device) => { disconnected = device; };
        if (method === 'getPreferences') return () => preferences;
        if (method === 'edit') return () => editor;
        if (method === 'putString') return (_editor, key, value) => { saved[key] = value; return editor; };
        if (method === 'apply') return () => {};
        if (method === 'getBondState') return () => 12;
        if (method === 'getAddress') return device => device.address;
        if (method === 'getName') return device => device.name;
        throw Error('Unexpected method: ' + name + '.' + method);
      },
    };
  },
  proxy: (_interfaces, callback) => ({object:callback, close(){}}),
  release() {},
};
const source = (await readFile(new URL('../../../js/nicotine/secure-input/android/hid.js', import.meta.url), 'utf8'))
  .replace("import {computerName} from './computer-name.js';", 'const computerName = device => device.name;')
  .replace("import {Java} from '../../../jni/java.js';", 'const Java = globalThis.mockHidJava;')
  .replace("import {Keyboard} from './keyboard-state.js';", 'const Keyboard = {field:name => (state,...values) => values.length ? state[name] = values[0] : state[name]};');
const {HidRegistration} = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const hid = new HidRegistration(keyboard, {});
hid.nextComputer = () => { next++; };
hid.reconnect = () => { reconnects++; };
hid.appStatus(true);
assert.equal(keyboard.registered, true);
assert.equal(reconnects, 1);
const device = {address:'aa:bb', name:'Acer'};
hid.postPair = {address:device.address, count:0, at:0};
keyboard.trying = device;
hid.connection(device, 0);
assert.equal(hid.postPair.count, 1);
assert.ok(hid.postPair.at > Date.now());
assert.equal(next, 0);
hid.postPair.at = Date.now() - 1;
hid.register();
assert.equal(reconnects, 2);
hid.register();
assert.equal(reconnects, 2);
keyboard.trying = device;
hid.connection(device, 2);
assert.equal(hid.postPair, null);
assert.equal(keyboard.host, device);
assert.equal(saved.host, 'aa:bb');
assert.equal(keyboard.status, 'Connected to Acer');
const stranger = {address:'cc:dd', name:'Other'};
hid.connection(stranger, 2);
assert.equal(disconnected, stranger);
assert.equal(keyboard.host, device);
keyboard.busy = true;
hid.connection(device, 0);
assert.equal(keyboard.host, null);
assert.equal(keyboard.busy, false);
assert.equal(keyboard.typingGeneration, 2);
keyboard.trying = device;
hid.connection(device, 0);
assert.equal(next, 1);
keyboard.busy = true;
hid.appStatus(false);
assert.equal(keyboard.busy, false);
assert.match(keyboard.status, /paused during typing/);
delete globalThis.mockHidJava;
console.log('HID registration callback policy passed');
