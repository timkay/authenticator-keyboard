<img src="apps/authenticator-keyboard/icon.png" alt="" width="96">

# Authenticator Keyboard

Replaces Google Authenticator. Your phone sends the code to your laptop via bluetooth keyboard. Long press to send.

| App | Package size |
|---|---:|
| Google Authenticator 7.2 | 4.7 MB |
| Authenticator Keyboard 0.1.2 | 931 KB |

**Authenticator Keyboard is 80% smaller**, while also providing enhancements and Bluetooth keyboard functionality.

Google’s figure is for a [split APK bundle](https://www.apkmirror.com/apk/google-inc/authenticator/google-authenticator-7-2-release/google-authenticator-7-2-6-android-apk-download/). Actual Play downloads vary by device.

<p align="center">
  <img src="screenshots/overview.png" width="340" alt="Authenticator Keyboard connected to an example laptop, with six sample accounts, two favorites and countdown timers">
</p>

## Android installation

[Join the closed test on Google Play](https://play.google.com/apps/testing/com.thingcontrol.authenticatorkeyboard)

Bluetooth keyboard mode requires Android 9 or later and a phone that supports the Bluetooth HID Device profile.

## Sign in on either device

- **Add an account** with the **+** button. Scan a QR code, import a QR image, or enter a setup key. You can also import Google Authenticator export QR codes.
- **On your phone**, tap a code to copy it. Star frequently used accounts to keep them at the top.
- **On your computer**, open Bluetooth settings and make the computer discoverable. In the app’s keyboard settings, choose **Pair new computer…**. Before sending a code, check the computer name at the top of the app and make sure the correct field has focus.

## Transfer accounts by QR code

Open **☰ → Export accounts**, select accounts individually or choose **Select all**, then tap **Show QR codes** and authenticate again. On the other phone, scan each code in order using **+ → Scan a QR code** in Authenticator Keyboard or **Import accounts** in Google Authenticator.

**Keep these QR codes private.** They contain the setup keys. Tap **Done** after scanning. The original accounts remain on this phone. For custom time intervals, use an encrypted backup instead.

## Keep your accounts recoverable

The app generates time-based and counter-based codes on your phone. Unlock your accounts with your device credential or biometrics. The encrypted vault locks when the app goes into the background.

Before replacing your phone or uninstalling the app, export an encrypted backup. Keep its password and your account recovery codes somewhere separate.

## Built with Nicotine

Built with [Nicotine](https://github.com/timkay/nicotine).

The biggest accomplishment is that **Authenticator Keyboard demonstrates the pure Nicotine application model**, including functionality that would ordinarily require third-party native libraries.

### Application architecture

- **Pure JavaScript.** No application-specific compiled code.
- **Unmodified runtime.** Both compiled components are byte-for-byte identical to those in Checklist.
- **JavaScript QR decoding.** Camera scanning and image import without ZXing.
- **Native Google Play integration.** Update detection through Android Binder and the existing JavaScript bridge, eliminating four bundled Google libraries.
- **Small package.** 931 KB signed ARM64 APK, before Google Play processing.

### Nicotine framework

- **Better tree shaking.** Platform-specific dependencies are selected at bundle time.
- **Conditional assets.** Platform-specific resources are excluded alongside their JavaScript adapters.
- **Reusable Binder support.** Other Nicotine applications can communicate with Android services through JavaScript.
- **Cross-platform regression testing.** All 126 application/platform combinations passed the bundling checks.

### Reviewability

- Automated verification of compiled components against a standard runtime.
- Verification of packaged source against the original source files.
- Detection of unexpected compiled dependencies.
- Independent inspection of distributed applications.
- Updated developer guidance establishing pure Nicotine as the default.

### Distribution

- Repeatable Google Play closed-testing submission.
- Automated version-code and release validation.
- Website integration with Google Play enrollment and signed source downloads.
- Authenticator Keyboard 0.1.2 submitted to the Google Play closed test.

Google Play’s protected APKs contain modified Android bytecode. The native library and signed JavaScript bundle match the developer APK. End-to-end update delivery on a tester’s phone remains unverified.

## Development

[Development guide](DEVELOPMENT.md)

For an Android test build, follow the [installation instructions](DEVELOPMENT.md).

## License

Copyright (c) 2026 Tim Kay. Licensed under the [MIT License](LICENSE).
Third-party components retain their own copyright notices and licenses.
