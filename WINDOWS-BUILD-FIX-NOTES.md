# Windows build-script correction

The original build batch file could fail with a CMD message such as:

`is was unexpected at this time.`

This is caused by CMD's parsing of parentheses in expanded Visual Studio paths (commonly `C:\Program Files (x86)\...`) while parsing parenthesised IF command blocks.

The corrected `BUILD-WINDOWS-INSTALLER.bat` avoids parenthesised IF blocks around expanded paths and captures the Visual Studio installation path through a temporary file before checking/launching `VsDevCmd.bat`.

## Apply the fix

Replace the old `BUILD-WINDOWS-INSTALLER.bat` in the extracted `personal-os` folder with the corrected file from this package, then run it from Command Prompt or double-click it.

The script performs tool checks, runs `npm install`, runs `npm run tauri build`, and verifies that an NSIS `.exe` installer exists before reporting success.
