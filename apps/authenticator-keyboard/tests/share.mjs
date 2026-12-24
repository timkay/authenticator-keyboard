import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const host = {intent:null, referrer:null, package:'com.thingcontrol.authenticatorkeyboard'};
globalThis.mockShareJava = {
  type(name) {
    return {method(method) {
      if (method === 'getIntent') return host => host.intent;
      if (method === 'getAction') return intent => intent.action;
      if (method === 'getCharSequenceExtra') return intent => intent.text;
      if (method === 'setAction') return (intent, value) => { intent.action = value; return intent; };
      if (method === 'getReferrer') return host => host.referrer;
      if (method === 'getHost') return uri => uri.host;
      if (method === 'getPackageName') return host => host.package;
      if (method === 'toString') return value => value.text;
      throw Error('Unexpected method ' + name + '.' + method);
    }};
  },
  release() {},
};
const source = (await readFile(new URL('../../../js/nicotine/secure-input/android/share.js', import.meta.url), 'utf8'))
  .replace("import {Java} from '../../../jni/java.js';", 'const Java = globalThis.mockShareJava;');
const {receiveShare} = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const received = [];
const accept = (text, returnAfterSend) => received.push({text, returnAfterSend});
host.intent = {action:'android.intent.action.SEND', text:'123456'};
assert.equal(receiveShare(host, true, true, accept), true);
assert.deepEqual(received.pop(), {text:'123456', returnAfterSend:true});
assert.equal(receiveShare(host, false, true, accept), false);
host.intent = {action:'android.intent.action.SEND', text:'123456'};
receiveShare(host, false, true, accept);
assert.deepEqual(received.pop(), {text:'123456', returnAfterSend:false});
host.intent = {action:'android.intent.action.SEND', text:{text:'hello'}};
host.referrer = {host:host.package};
receiveShare(host, false, false, accept);
assert.deepEqual(received.pop(), {text:'hello', returnAfterSend:false});
host.referrer = null;
host.intent = {action:'android.intent.action.SEND', text:'external'};
receiveShare(host, false, false, accept);
assert.deepEqual(received.pop(), {text:'external', returnAfterSend:true});
delete globalThis.mockShareJava;
console.log('Share intent routing passed');
