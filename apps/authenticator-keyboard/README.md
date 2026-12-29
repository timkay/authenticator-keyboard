# Authenticator Keyboard

Authenticator for Android and iOS, with Bluetooth HID keyboard support on Android. Use + to add a code by
scanning a setup QR or entering a setup key. The menu also imports QR images,
including Google Authenticator export QRs. Tap a code to copy it for a local app, or touch and hold to type it on the connected computer;
accounts are ordered by most recent use within favorites and other codes.
The star before each countdown pie toggles a favorite: an outline when off and
yellow when on. Favorites stay at the top. The selection is saved in the encrypted
vault and included in encrypted backups; starring does not copy or type a code.
The original keyboard controls move to
Settings once an account is added. Shared text from another app still works.
While disconnected, the Android computer dropdown shows **Share code with…**.
It lists paired computers by name, followed by paired devices of unknown type
in alphabetical order. The top bar names the active keyboard connection. **Pair new computer…** opens a
nearby-computer picker and starts a Bluetooth scan on the phone. Make the
destination computer discoverable and choose it in the picker to initiate pairing.
The picker shows nearby candidates as their names become available. On stock GNOME,
open Bluetooth Settings for first-time discovery. Once the devices are paired,
the settings window can be closed. If the first keyboard connection fails after pairing, the phone retries after 2, 5, and 10 seconds.
Choosing a computer saves its Bluetooth address in Android private Activity preferences.

Shared text is kept in memory for at most 30 seconds while waiting for connection.
It is sent once the app has focus and the selected computer connects. It is never
replayed after a partially failed transmission. Printable ASCII is supported with
an English (US) target keyboard layout. Unsupported characters are rejected before
any keys are sent. “Send Enter after contents” is an opt-in, persisted Settings preference.
Successful share-triggered typing returns to the previous app after the final
key-release report. Manual Send and failures leave the UI open. Bluetooth report
acceptance does not prove that the destination field received the text.

The app uses Android's traditional Bluetooth HID Device profile and requires
Android 9 or later. Android may pause the keyboard when the app is backgrounded;
the app registers it again when visible. Select a discovered computer to start
pairing from the phone. On later launches, the app attempts to reconnect to the saved computer.
The + menu includes QR-image import and encrypted-backup restore. A successful
restore closes its password dialog. Keyboard reports run in a JavaScript worker;
the revised report timing and automatic pairing retry require device validation.

## Device services

The app owns the user interface, account validation, OTP calculation, QR
import rules, backup format, Bluetooth keyboard mapping and share timing.
`authenticator.js` coordinates these operations with the mobile services in
`js/nicotine/secure-input/`. The framework selects device bindings when
starting the window. The app never imports Java or native APIs.

The Android service uses the system biometric prompt, Keystore, AtomicFile,
the document picker, Bluetooth HID and the camera. Camera frames and saved QR
images are decoded locally in JavaScript. The foreground share window stays minimal for 700 ms before showing
connection status. Android can associate other Bluetooth profiles with a paired
computer. The app cannot force the device to use a keyboard-only connection.

On iOS the app uses Keychain with device passcode protection, CommonCrypto,
a photo picker and Core Image. Tap a code to copy it. Bluetooth keyboard
output, Android-style sharing and encrypted file backups are unavailable on
iOS. Native iOS behavior still needs device verification.

## Storage and backups

This app starts with empty storage under `com.thingcontrol.authenticatorkeyboard`.
It does not read another application's accounts, preferences or keys.
Android stores the vault in the app's private
`noBackupFilesDir/authenticator.dat`. On iOS the vault is a device-bound
Keychain item named `accounts` under the app identifier. Unlocking requires
device authentication. Leaving the foreground closes the vault. A shared
text request does not grant access to stored codes.

Use **Back up codes…** on Android to save a password-encrypted
`.authbackup` file. Use a password of at least 12 characters and keep it
separate from the file. Losing both the device and the password makes the
backup unusable. Choose **Restore backup…** from the add menu to merge
accounts. Refresh your backup after editing accounts or using HOTP codes.

`backup-format.js` defines the versioned account document and `AUTHBK01`
marker. The framework's password cipher uses the Android cryptography
provider with PBKDF2-HMAC-SHA256 (600,000 iterations), a fresh 16-byte
salt, a 12-byte nonce and AES-256-GCM. The header is authenticated.
The app keeps HOTP counters as decimal strings for exact round trips.
Setup keys stay out of the rendered account list. JavaScript strings and
platform-managed data cannot reliably be erased from memory.

The setup QR importer accepts individual `otpauth` records and Google
Authenticator exports. See `otpauth.js` and `google-authenticator-import.js`.
Imported records are validated together before writing to the vault.

## Local verification

Run these integration checks from a configured Nicotine checkout with the host scanner built. For standalone tests use `python3 build.py test` from the product root.
The UI checks need Chromium and Playwright Core. Set `CHROME_BIN` or
`PLAYWRIGHT_MODULE` for installations outside the defaults.

```sh
for test in apps/authenticator-keyboard/tests/*.mjs; do node "$test" || exit 1; done
node apps/authenticator-keyboard/tests/view.cjs
python3 tools/test_authenticator_backup.py
python3 tests/test_jni.py
python3 tools/build_android.py --app authenticator-keyboard --prebuilt --scanner-runtime build/linux/nicotine --abis arm64-v8a
```

A successful local build does not verify native biometrics, camera capture,
Bluetooth pairing, delivery to a computer or store availability.
