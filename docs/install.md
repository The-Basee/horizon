# Install Horizon

Take the file for your computer from the [releases page](https://github.com/The-Basee/horizon/releases).

| Computer | File |
| --- | --- |
| Mac with Apple silicon (M1 or newer), macOS 13.3 or newer | `Horizon_<version>_aarch64.dmg` |
| Mac with an Intel processor, macOS 13.3 or newer | `Horizon_<version>_x64.dmg` |
| Windows 10 or 11 | `Horizon_<version>_x64-setup.exe` |
| Ubuntu 22.04, Linux Mint 21, Debian 12 or newer | `Horizon_<version>_amd64.deb` |
| Fedora | `Horizon-<version>-1.x86_64.rpm` |
| Another Linux | `Horizon_<version>_amd64.AppImage` |

Horizon is free, and its installers are not signed: a signature is paid for each year. So each system shows a warning the first time. Check the
file first, then follow the steps of your system.

## Check the file

`SHA256SUMS.txt`, on the same page, has one line for each file. The command must print the same letters and digits as the line of your
file. If it does not, delete the file and download it again.

| System | Command, in the folder of the file |
| --- | --- |
| macOS | `shasum -a 256 Horizon_*.dmg` |
| Windows, PowerShell | `Get-FileHash Horizon_*-setup.exe` (capital letters do not matter) |
| Linux | `sha256sum --check --ignore-missing SHA256SUMS.txt` |

## macOS

1. Open the `.dmg` and drag **Horizon** to **Applications**. Do not start it from the `.dmg`: an AI agent would not find it later.
2. Open Horizon. macOS says that it could not verify that the app is free of malware. Choose **Done**, not **Move to Trash**.

   <img src="assets/install-macos-warning.png" alt="The warning of macOS: Horizon Not Opened. Its buttons are Move to Trash and Done" width="292">

3. Open **System Settings**, then **Privacy & Security**. Near the end of the page, beside the line about Horizon, choose **Open Anyway**.
4. Confirm with your password or Touch ID.

Or, in place of steps 2 to 4, in the Terminal:

```bash
xattr -dr com.apple.quarantine /Applications/Horizon.app
```

## Windows

1. Open the `-setup.exe`. A blue window says **Windows protected your PC**.
2. Choose **More info**, then **Run anyway**.
3. Follow the installer. It installs Horizon for you only, and asks for no administrator password.

Horizon draws its window with Microsoft WebView2. Windows 11 and an up to date Windows 10 have it. When it is missing, the installer
downloads it: this is the only moment when Horizon needs the network. On a computer without a network, install the
["Evergreen Standalone Installer" of WebView2](https://developer.microsoft.com/microsoft-edge/webview2/) first. Our installer does not hold it,
because it would add about 127 MB.

**The antivirus removes Horizon, or "Connect an AI agent" says that the program is missing.** An antivirus can block a program that it has
never seen. Check the SHA-256, restore the file from its quarantine, then report the false alarm to the maker of the antivirus, for
[Microsoft Defender here](https://www.microsoft.com/wdsi/filesubmission).

## Linux

The `.deb`:

```bash
sudo apt install ./Horizon_*_amd64.deb
```

The `.rpm`:

```bash
sudo dnf install ./Horizon-*.x86_64.rpm
```

The AppImage needs no installation:

```bash
chmod +x Horizon_*_amd64.AppImage
./Horizon_*_amd64.AppImage
```

**It says that FUSE is missing.** Install `libfuse2` (`libfuse2t64` on Ubuntu 24.04 or newer), or extract the AppImage and start what is inside:

```bash
./Horizon_*_amd64.AppImage --appimage-extract
./squashfs-root/AppRun
```

**You moved the AppImage, or took a newer one.** Open it once yourself. AI agents find it again after that.

## Update

Install the new version over the old one, or replace the AppImage. Your projects stay. On Windows, the installer asks to close Horizon
when it is open, and the small program that AI agents use too: start your AI client again after the update.

## Uninstall

| System | How |
| --- | --- |
| macOS | Drag Horizon from **Applications** to the Trash |
| Windows | **Settings**, **Apps**, **Installed apps**, Horizon, **Uninstall** |
| Linux | `sudo apt remove horizon`, `sudo dnf remove horizon`, or delete the AppImage |

If an AI agent used Horizon, remove it there too. In Claude Code: `claude mcp remove horizon`.

**Your projects stay on the computer**, so that you find them again if you install Horizon later. To delete them as well, delete this folder.
There is no way back, and the automatic backups are inside it:

| System | Folder |
| --- | --- |
| macOS | `~/Library/Application Support/io.github.the-basee.horizon` |
| Windows | `%APPDATA%\io.github.the-basee.horizon` |
| Linux | `~/.local/share/io.github.the-basee.horizon` |

On Windows, the uninstaller can do it: tick **Delete the application data**. The files in the folders that you linked to a project are
yours, and are never deleted.
