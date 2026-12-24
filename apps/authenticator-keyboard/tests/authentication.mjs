import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

// Exercise app orchestration without asking the device for credentials.
let sdk = 35, credentialRequest, lifecycle, promptCallback;
const fields = new Map();
const host = {}, application = {}, window = {}, keyguard = {}, builder = {}, prompt = {}, executor = {};
const methodResults = {
  getWindow: window, getApplication: application, getSystemService: keyguard,
  isDeviceSecure: true, createConfirmDeviceCredentialIntent: {},
  setTitle: builder, setSubtitle: builder, setAllowedAuthenticators: builder,
  build: prompt, getMainExecutor: executor,
};
const java = {
  type(name) {
    return {
      staticField(field) {
        if (field === 'SDK_INT') return () => sdk;
        const key = name + '.' + field;
        return (...args) => args.length ? fields.set(key, args[0]) : fields.get(key);
      },
      constructor() { return () => name.endsWith('$Builder') ? builder : {}; },
      method(method) {
        if (method === 'equals') return (left, right) => left === right;
        if (method === 'startActivityForResult') return (_host, _intent, request) => { credentialRequest = request; };
        if (method === 'authenticate') return (_prompt, _signal, _executor, callback) => { promptCallback = callback; };
        return () => methodResults[method];
      },
    };
  },
  proxy(_interfaces, callback) { lifecycle = callback; return {object:{}, close(){}}; },
  subclass(_parent, callbacks) { return callbacks; },
  release() {},
};
globalThis.mockAuthenticationJava = java;
const source = (await readFile(new URL('../../../js/nicotine/secure-input/android/authentication.js', import.meta.url), 'utf8'))
  .replace("import {Java} from '../../../jni/java.js';", 'const Java = globalThis.mockAuthenticationJava;');
const {Authentication} = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));

const auth = new Authentication(host);
assert.equal(auth.unlocked, false);
assert.equal(auth.foreground, true);
auth.request();
assert.equal(auth.prompting, true);
promptCallback.onAuthenticationSucceeded(null);
assert.equal(auth.unlocked, true);
assert.equal(auth.prompting, false);
lifecycle('onActivityStopped', host, null);
assert.equal(auth.unlocked, false);
assert.equal(auth.foreground, false);
lifecycle('onActivityResumed', host, null);
assert.equal(auth.foreground, true);

sdk = 29;
auth.request();
assert.equal(auth.prompting, true);
// The host may stop while the system credential activity is displayed.
lifecycle('onActivityStopped', host, null);
assert.equal(auth.activityResult(credentialRequest, -1), true);
assert.equal(auth.unlocked, true);
assert.equal(auth.activityResult(credentialRequest + 1, -1), false);
auth.lock();
auth.request();
auth.activityResult(credentialRequest, 0);
assert.equal(auth.unlocked, false);
assert.equal(auth.takeError(), 'Authenticator locked.');
assert.equal(auth.takeError(), '');
sdk = 35;
auth.request();
promptCallback.onAuthenticationError(7, 'Too many attempts');
assert.equal(auth.unlocked, false);
assert.equal(auth.takeError(), 'Too many attempts');
auth.close();
delete globalThis.mockAuthenticationJava;
console.log('Authentication lifecycle and credential results passed');
