# Vortex on your phone (Android and iPhone)

The dashboard adapts to phone screens. There are two ways to keep it on your
home screen:

| | Home-screen web app | Android app (.apk) |
| --- | --- | --- |
| Phones | Android and iPhone | Android 7 or newer |
| Install from | the browser | the repository's **Releases** page |
| Updates | automatic (it's your site) | install each release's new `.apk` |
| Needs | nothing | allowing installs from your browser or file manager |

Both show the same live site, so pick whichever you prefer. The web app is the
simplest.

## Option 1: add the site to your home screen

1. Open your Vortex site (e.g. `https://vortex.example.com`) in the phone's browser.
2. **Android (Chrome):** menu **⋮** → **Add to Home screen** → **Install**.
   **iPhone (Safari):** Share button → **Add to Home Screen** → **Add**.
3. Open **Vortex** from the home screen. It runs full screen, without the
   browser's address bar.

## Option 2: the Android app

Each release attaches `Vortex-Weather-<version>-android.apk` to the GitHub
Release. The app opens your Vortex site full screen; links to other sites open
in your browser.

### Install

1. On the phone, open the repository's **Releases** page and tap
   `Vortex-Weather-…-android.apk` under **Assets**.
2. Open the download. Android asks you to allow installs from your browser
   (or file manager) the first time: allow it, go back, tap **Install**.
3. Google Play Protect may warn that it doesn't recognise the app, because it
   isn't from the Play Store. Choose **More details → Install anyway**.

### Which site it opens

The address is built into the APK when it is made:

1. the repository variable `ANDROID_URL`, if set
   (e.g. `https://vortex.example.com/`, or `http://192.168.1.20:8080/` for a
   server on your home network);
2. otherwise `https://<PAGES_CNAME>/`, if that variable is set;
3. otherwise `https://<owner>.github.io/<repo>/`.

To use a different address on one phone: **long-press the Vortex icon →
Site address**, enter it and tap **Open** (**Default** goes back to the built-in
one). The same choice appears if the site can't be reached.

### Signing key (so updates install over the old version)

Android only installs an update if it is signed with the same key as the
installed app. Without a key of your own, the Android workflow signs with a
throw-away key each time, and you must uninstall the old version before
installing a new one.

Make a key once, on a computer with Java (for example the JDK from
[adoptium.net](https://adoptium.net/), or the one bundled with Android Studio):

```bash
keytool -genkeypair -v -keystore vortex-release.jks -alias vortex -keyalg RSA -keysize 4096 -validity 36500 -storetype PKCS12
```

It asks for a password (use a long one) and for names, which can be anything.
Then turn the file into text for GitHub:

```bash
base64 -w0 vortex-release.jks > vortex-release.txt
```

(On a Mac: `base64 -i vortex-release.jks -o vortex-release.txt`. On Windows
PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("vortex-release.jks")) | Set-Content vortex-release.txt`.)

In the repository: **Settings → Secrets and variables → Actions → Secrets →
New repository secret**, and add:

| Secret | Value |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | the contents of `vortex-release.txt` |
| `ANDROID_KEYSTORE_PASSWORD` | the password you chose |
| `ANDROID_KEY_ALIAS` | `vortex` |

Keep `vortex-release.jks` and its password somewhere safe (a password
manager). If you lose them, the next version can only be installed after
uninstalling the app. Delete `vortex-release.txt` once the secret is saved.

The first release signed with your key also needs the old, debug-signed app
uninstalled once.

### Build it

- **With a release:** **Actions → Release → Run workflow** builds the APK and
  attaches it to the release, along with the desktop installers and the
  Docker image.
- **On its own:** **Actions → Android app → Run workflow**. The APK is under
  the run's **Artifacts** (`vortex-Android`), as a zip.

Locally, with Android Studio or the Android SDK installed:

```bash
cd android && ./gradlew assembleRelease -PvortexUrl=https://vortex.example.com/
```

The APK is written to `android/app/build/outputs/apk/release/`.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| "App not installed" when updating | The new APK has a different signing key. Uninstall Vortex, then install it again, and set up a signing key (above) so it doesn't happen again |
| "Can't reach Vortex" | Check the phone's connection. For a server at home, the phone must be on the same network (or use your public address) |
| Blank radar or map | Those load from the internet; check the connection |
| Wrong site | Long-press the icon → **Site address** |
