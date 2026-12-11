# Vortex on your phone (Android and iPhone)

The dashboard adapts to phone screens. There are two ways to keep it on your
home screen:

| | Home-screen web app | Android app (.apk) |
| --- | --- | --- |
| Phones | Android and iPhone | Android 7 or newer |
| Shows | your Vortex site | your station, directly (its own settings, like the desktop app) |
| Needs | a Vortex site (Pages, Docker, VM…) | your station's API keys |
| Install from | the browser | the repository's **Releases** page |
| Updates | automatic (it's your site) | install each release's new `.apk` |

## Option 1: add the site to your home screen

1. Open your Vortex site (e.g. `https://vortex.example.com`) in the phone's browser.
2. **Android (Chrome):** menu **⋮** → **Add to Home screen** → **Install**.
   **iPhone (Safari):** Share button → **Add to Home Screen** → **Add**.
3. Open **Vortex** from the home screen. It runs full screen, without the
   browser's address bar.

## Option 2: the Android app

Each release attaches `Vortex-Weather-<version>-android.apk` to the GitHub
Release. Like the desktop app it is **self-contained**: the dashboard is built
into the app, you enter your station's keys in its settings, and the phone
fetches the data straight from your station's cloud service. It needs no
Vortex server or website.

### Install

1. On the phone, open the repository's **Releases** page and tap
   `Vortex-Weather-…-android.apk` under **Assets**.
2. Open the download. Android asks you to allow installs from your browser
   (or file manager) the first time: allow it, go back, tap **Install**.
3. Google Play Protect may warn that it doesn't recognise the app, because it
   isn't from the Play Store. Choose **More details → Install anyway**.

### Set it up

The first time you open Vortex it shows **Vortex settings**:

1. **Where your data comes from:** pick your station's service (Ambient
   Weather, Ecowitt, Weather Underground, Davis WeatherLink, Tempest), or
   *No station* for forecast-model data for a location. The same keys as the
   desktop app; the screen links to where to get them.
2. **Several Ambient stations?** Enter the one you want in **Station MAC**
   (as shown on ambientweather.net, e.g. `00:0E:C6:12:34:56`).
3. Optionally set the name, location, units, background and radar
   (*NOAA NEXRAD* for the US, *RainViewer* worldwide).
4. Tap **Save**. The dashboard opens with your station's data.

Change settings later with the **⚙** button at the top of the dashboard, or
long-press the Vortex icon → **Settings**. **Use demo data** shows generated
data for trying it out.

Good to know:

- Your keys are kept only on the phone, in Vortex's private app storage.
- Vortex fetches new readings while it's open (every minute or so, depending
  on the service) and keeps the last 48 hours of history on the phone, so the
  charts fill in over time. It also loads the service's recent history
  when it starts, where the service offers it.
- *Local uploads only* (your station sending straight to Vortex on your
  network) needs the server or desktop app, so it isn't offered here.
- **Keep the screen on** in settings turns a spare phone or tablet into a
  wall display.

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
cd android && ./gradlew assembleRelease
```

The build copies the dashboard (`web/`), the station providers
(`server/providers`, `server/lib`) and the shared settings files from
`desktop/` into the app, with the Android-only parts from `android/web/`.

The APK is written to `android/app/build/outputs/apk/release/`.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| "App not installed" when updating | The new APK has a different signing key. Uninstall Vortex, then install it again, and set up a signing key (above) so it doesn't happen again |
| Dashboard says it can't reach the data, or "access denied" | Open **⚙ Settings** and check the keys. The error is shown under the station name |
| Shows the wrong Ambient station | Settings → **Station MAC**, copied from ambientweather.net |
| Charts are short | History builds up while Vortex is open, plus what your service provides when it starts |
| Blank radar or map | Those load from the internet; check the connection. In the US, try Radar → *NOAA NEXRAD* |
