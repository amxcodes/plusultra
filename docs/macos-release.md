# Releasing Plus Ultra for macOS

The GitHub release workflow signs and notarizes each macOS build. This prevents
the Gatekeeper dialog that says Apple cannot verify Plus Ultra.

## One-time Apple setup

1. Enroll in the paid Apple Developer Program. A free account can sign a test
   build but cannot notarize it.
2. In Certificates, Identifiers & Profiles, create a **Developer ID
   Application** certificate for direct distribution (not `Apple Development`
   or `Apple Distribution`).
3. Install the `.cer` on a Mac, export the matching certificate and private key
   from Keychain Access as a password-protected `.p12`, then encode it:

   ```bash
   openssl base64 -A -in PlusUltra-DeveloperID.p12 -out certificate-base64.txt
   security find-identity -v -p codesigning
   ```

   The second command prints the exact `Developer ID Application: …` identity
   to use below.
4. Create an app-specific password for the Apple ID used for notarization.
   Do not use the Apple ID's normal password.

## GitHub Actions secrets

Add these repository secrets before creating the next `tauri-v*` tag or
manually dispatching **Tauri Release**:

| Secret | Value |
| --- | --- |
| `APPLE_SIGNING_IDENTITY` | The full `Developer ID Application: …` identity from `security find-identity` |
| `APPLE_CERTIFICATE` | Contents of `certificate-base64.txt` |
| `APPLE_CERTIFICATE_PASSWORD` | Password chosen when exporting the `.p12` |
| `APPLE_ID` | Apple ID email used for notarization |
| `APPLE_PASSWORD` | Apple app-specific password |
| `APPLE_TEAM_ID` | Apple Developer Team ID |
| `TAURI_SIGNING_PRIVATE_KEY` | Existing Tauri updater-signing secret |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Existing updater-key password, when applicable |

The release job now stops before publishing a macOS artifact if any Apple
release secret is absent. Tauri imports the certificate, signs the app with the
Developer ID identity, submits it to Apple's notary service, and staples the
resulting ticket to the distribution bundle.

## Local testing before secrets are configured

On a Mac that you control, you can run a development build with:

```bash
npm ci
npm run tauri:dev
```

For a downloaded ad-hoc build, use **System Settings → Privacy & Security →
Open Anyway** after the first launch attempt. This is only a test workaround;
it does not make a distributed build trusted.
