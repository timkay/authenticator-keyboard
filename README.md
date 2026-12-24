<img src="apps/authenticator-keyboard/icon.png" alt="" width="96">

# Authenticator Keyboard

Your Android phone can type a one-time sign-in code on your computer. Pair it once as a Bluetooth keyboard, click the code field on your computer, then **touch and hold** the account on your phone. No desktop app or browser extension is required.

<p align="center">
  <img src="screenshots/overview.png" width="340" alt="Authenticator Keyboard connected to an example laptop, with six sample accounts, two favorites and countdown timers">
</p>

## Sign in on either device

- **Add an account** with the **+** button. Scan a QR code, import a QR image, or enter a setup key. You can also import Google Authenticator export QR codes.
- **On your phone**, tap a code to copy it. Star frequently used accounts to keep them at the top.
- **On your computer**, open Bluetooth settings and make the computer discoverable. In the app’s keyboard settings, choose **Pair new computer…**. Before sending a code, check the computer name at the top of the app and make sure the correct field has focus.

## Keep your accounts recoverable

The app generates time-based and counter-based codes on your phone. Unlock your accounts with your device credential or biometrics. The encrypted vault locks when the app goes into the background.

Before replacing your phone or uninstalling the app, export an encrypted backup. Keep its password and your account recovery codes somewhere separate.

Bluetooth keyboard mode requires Android 9 or later and a phone that supports the Bluetooth HID Device profile.

[Development guide](DEVELOPMENT.md)

Built with [Nicotine](https://github.com/timkay/nicotine).

For an Android test build, follow the [installation instructions](DEVELOPMENT.md).
