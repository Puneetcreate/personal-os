# Personal OS 0.4.0 — one-time automatic updater migration

This project adds the Tauri 2 updater plugin and an About → Check for updates flow. It is **not active until the one-time GitHub and signing-key setup is complete**.

## Important privacy note

The included simple updater feed uses public GitHub Releases. The application source code and release installer/update files will therefore be publicly downloadable. Your notes, tasks, goals and local SQLite database are not uploaded. If you do not want the source code public, stop here and choose a private update host before publishing anything.

## One-time setup

1. Download and extract this project. Keep your existing Personal OS installation in place.
2. Open the `personal-os` folder.
3. Double-click `CONFIGURE-UPDATES-ONCE.bat`.
4. The script installs project dependencies and creates a Tauri signing key under `%USERPROFILE%\.tauri\personal-os.key`. Choose a strong password and keep it safe. Never upload or share this private key. The matching `.pub` public key is automatically inserted into `src-tauri/tauri.conf.json`.
5. Enter the GitHub account/organisation and repository name when prompted. The script configures the updater URL.
6. Create a **public** GitHub repository with that exact owner/name. Upload the *contents inside this `personal-os` folder* to the repository root (including `.github/workflows/publish.yml`; if the browser uploader does not show hidden files, create `.github/workflows/publish.yml` using GitHub's Add file → Create new file). Do not upload `personal-os.key`, `.pub` private material, `node_modules`, or `src-tauri/target`.
7. In GitHub, open the repository → Settings → Secrets and variables → Actions → New repository secret. Add:
   - `TAURI_SIGNING_PRIVATE_KEY`: paste the complete contents of `%USERPROFILE%\.tauri\personal-os.key`.
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: paste the password chosen for the key.
   Do not add the `.pub` file as a secret. Do not paste either secret into chat.
8. Open the repository's Actions tab, enable workflows if GitHub asks, select **Publish Personal OS**, and choose **Run workflow**. It builds and publishes a signed Windows release using a GitHub Windows runner. The action also uploads `latest.json` for the updater feed.
9. Open Releases, download the generated `Personal OS_*_x64-setup.exe`, and run it **over your existing 0.3.4 installation**. This is the one final manual migration. Do not uninstall first. Back up your Personal OS data before running the installer.
10. Open Personal OS → Settings → About → Check now. Once the feed is published, future signed releases can be downloaded and installed there.

## Future updates

After changing the application source, increase the version in all three files:
- `package.json`
- `src-tauri/Cargo.toml`
- `src-tauri/tauri.conf.json`

Upload/commit the updated project to the same GitHub repository. In Actions → Publish Personal OS → Run workflow, GitHub builds and publishes the next signed version. Personal OS checks the `latest.json` feed when it opens and can also check manually in Settings → About.

## Security and recovery

- Keep the `.key` file and its password in at least two secure backups. If lost, already-installed copies cannot trust a new signing key without a separate key-rotation/recovery migration.
- Never commit the private `.key` file.
- The updater validates signatures; do not disable signature verification.
- The first migration cannot be delivered through the old 0.3.4 app because that installed version does not contain the updater plugin.
- On Windows, update installation closes the app during installation and relaunches it afterward.

## Official documentation

- [Tauri updater](https://v2.tauri.app/plugin/updater/)
- [Tauri process plugin](https://v2.tauri.app/plugin/process/)
- [Tauri GitHub Action](https://github.com/tauri-apps/tauri-action)
