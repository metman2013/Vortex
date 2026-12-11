# Wall display / kiosk

Any browser can show Vortex full-screen. Add `?kiosk` to the URL to hide the
buttons and the mouse pointer.

Useful URL options (combine with `&`):

| Option | Effect |
| --- | --- |
| `?kiosk` | hide controls and cursor |
| `?units=metric` | force metric (or `imperial`) |
| `?theme=light` | light theme |
| `?api=https://host/api/` | read data from another Vortex server |

## Raspberry Pi (Raspberry Pi OS with desktop)

```bash
mkdir -p ~/.config/autostart
cat > ~/.config/autostart/vortex.desktop <<'EOT'
[Desktop Entry]
Type=Application
Name=Vortex
Exec=chromium-browser --kiosk --noerrdialogs --disable-infobars --incognito "http://localhost:8080/?kiosk"
EOT
```

Replace `localhost` with the address of the machine running Vortex if it runs elsewhere.
