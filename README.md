<p align="center">
  <img src="docs/hero.svg" alt="Linux Window Manager and Resizer on a GNOME laptop: Super+Shift+1 tags a Chrome window as slot 1, Super+2 jumps to the Files window in slot 2, and Super+Alt+2, 3 and 4 arrange windows into three columns, one big plus two, and four quadrants" width="100%">
</p>

<div align="center">

[![Latest release](https://img.shields.io/github/v/release/atanucsejgec/Linux-Window-Manager-and-Resizer?style=for-the-badge&logo=gnome&logoColor=white&label=Release&color=3987E5)](https://github.com/atanucsejgec/Linux-Window-Manager-and-Resizer/releases/latest)
![GNOME](https://img.shields.io/badge/GNOME%20Shell-50-4A86CF?style=for-the-badge&logo=gnome&logoColor=white)
![Wayland](https://img.shields.io/badge/Wayland-FFBC00?style=for-the-badge&logo=wayland&logoColor=black)
![JavaScript](https://img.shields.io/badge/GJS-JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
[![License](https://img.shields.io/badge/License-MIT-00C87A?style=for-the-badge)](LICENSE)

**Give any window a number and jump to it, and put 2, 3 or 4 windows side by side with one shortcut**

<a href="https://github.com/atanucsejgec/Linux-Window-Manager-and-Resizer/releases/latest"><img src="docs/download.svg" alt="Download the extension for GNOME on Linux" width="222"></a>

[⬇️ Download Extension](https://github.com/atanucsejgec/Linux-Window-Manager-and-Resizer/releases/latest) • [🐛 Report Bug](https://github.com/atanucsejgec/Linux-Window-Manager-and-Resizer/issues/new) • [💡 Request Feature](https://github.com/atanucsejgec/Linux-Window-Manager-and-Resizer/issues/new)

</div>

---

## ✨ Features

### 🔢 Window slots

<p align="center"><img src="docs/slots.svg" alt="Window slots: Super+1 goes to the Chrome window with Docs, Super+2 to another Chrome window with the inbox, and Super+3 to Files" width="100%"></p>

* **A number is one exact window**, so two Chrome windows can have two different numbers
* Works for **any app**, pinned to the dock or not
* Brings the window back even if it is **minimized or on another workspace**
* **Super+0** lists your slots; press a number to jump
* Numbers survive **locking the screen**. They are cleared when the window closes or you log out

### 🪟 Side-by-side layouts

<p align="center"><img src="docs/layouts.svg" alt="Five layouts: Super+Alt+1 two halves, 2 three columns, 3 one big plus two, 4 four quadrants, 5 two thirds plus one third" width="100%"></p>

* **Five shapes** that fill the screen with no gaps
* Uses your **last-used windows**, or your **numbered slots** if you add Shift
* Maximized and fullscreen windows are put into place too
* Minimized windows are left alone

### 🛡️ Plays nicely with your desktop

* Only takes over GNOME's **Super+1…9**, and gives it back when you turn the extension off
* Keeps **Tiling Assistant's** drag-to-edge snapping working

---

## ⌨️ Shortcuts

| Keys | What it does |
| --- | --- |
| **Super+Shift+1…9** | Give the current window that number |
| **Super+1…9** | Jump to that window |
| **Super+0** | Show your slots |
| **Super+Alt+1** | Two halves |
| **Super+Alt+2** | Three columns |
| **Super+Alt+3** | One big + two |
| **Super+Alt+4** | Four quadrants |
| **Super+Alt+5** | Two thirds + one third |
| **Super+Alt+Shift+1…5** | Same shapes, filled with slots 1, 2, 3… |

**Super** is the Windows key.

---

## 📲 Download & Install

You need **GNOME 50** (for example Ubuntu 26.04).

### Ubuntu and Debian: the `.deb`

1. Download **[Linux-Window-Manager-and-Resizer.deb](https://github.com/atanucsejgec/Linux-Window-Manager-and-Resizer/releases/latest/download/Linux-Window-Manager-and-Resizer.deb)**
2. **Double-click** it and press **Install**
3. **Log out and back in**
4. Open the **Extensions** app and turn on **Window Slots**
   (no Extensions app? Run `gnome-extensions enable window-slots@local` in a terminal)

> ⚠️ **Note:** the installer may warn that the file comes from outside the Ubuntu store. That is normal for a downloaded `.deb`; press **Install** to go on.

### Any other Linux: the `.zip`

Download **[Linux-Window-Manager-and-Resizer.zip](https://github.com/atanucsejgec/Linux-Window-Manager-and-Resizer/releases/latest/download/Linux-Window-Manager-and-Resizer.zip)**, then:

```bash
gnome-extensions install Linux-Window-Manager-and-Resizer.zip
# log out and back in, then:
gnome-extensions enable window-slots@local
```

### Uninstall

**Turn off Window Slots first**, so GNOME gets its Super+1…9 shortcuts back. Then remove it:

```bash
sudo apt remove gnome-shell-extension-window-slots    # installed from the .deb
gnome-extensions uninstall window-slots@local         # installed from the .zip
```

---

## 🛠️ Build from Source

```bash
git clone https://github.com/atanucsejgec/Linux-Window-Manager-and-Resizer.git
cd Linux-Window-Manager-and-Resizer

./install.sh            # link it into your own extensions folder
gjs -m tests/run.js     # run the tests
./build.sh              # make the .deb and .zip in dist/
```

After `./install.sh`, log out and back in, then run `gnome-extensions enable window-slots@local`.

---

## 🏗️ Tech Stack

| Technology | Purpose |
| --- | --- |
| GJS (JavaScript modules) | Extension code |
| GNOME Shell 50 | Shortcuts, notices and the slot popup |
| Mutter (Meta) | Focusing, moving and resizing windows |
| GSettings | Shortcuts and saved settings |
| dpkg-deb | The `.deb` package |

---

## 🗺️ Architecture

```mermaid
flowchart TD
    A([⌨️ Shortcut]) --> B[extension.js]
    B -->|Super+Shift+N / Super+N| C[(SlotStore<br/>slots.js)]
    B -->|Super+0| D[SlotPopup<br/>ui.js]
    B -->|Super+Alt+K| E[pick.js<br/>which windows]
    C --> E
    E --> F[geometry.js<br/>which rectangles]
    F --> G[actions.js]
    C --> G
    D --> G
    G --> H([🪟 Mutter moves and focuses windows])
    B -->|on / off| I[settingsGuard.js<br/>save and restore GNOME settings]

    style A fill:#3987E5,color:#fff
    style C fill:#A371F7,color:#fff
    style H fill:#3FB950,color:#000
```

---

## 📁 Project Structure

```text
window-slots@local/
├── extension.js             # Shortcuts and wiring
├── metadata.json
├── lib/
│   ├── slots.js             # Which window has which number
│   ├── pick.js              # Which windows go into a layout
│   ├── geometry.js          # The five shapes
│   ├── actions.js           # Focus, move and resize windows
│   ├── ui.js                # Notices and the Super+0 popup
│   ├── keys.js              # Number keys in the popup
│   └── settingsGuard.js     # Change GNOME settings and put them back
└── schemas/                 # Shortcuts
tests/                       # Tests (plain gjs)
build.sh                     # Make the .deb and .zip
install.sh                   # Install from source
```

---

## 🚀 How to Use

### Jump between windows

1. Click a window and press **Super+Shift+1**
2. Click another one and press **Super+Shift+2**
3. Now **Super+1** and **Super+2** switch between them

### Put windows side by side

1. Click the windows you want, the most important one **last**
2. Press **Super+Alt+2** for three columns, or another number for another shape

---

## ❓ FAQ

**Q: Can I change the shortcuts?**
Yes, from a terminal. For example, to show your slots with Super+grave (the key above Tab):

```bash
# for the .zip or source install, use ~/.local instead of /usr
gsettings --schemadir /usr/share/gnome-shell/extensions/window-slots@local/schemas \
  set org.gnome.shell.extensions.window-slots slot-overview "['<Super>grave']"
```

**Q: Super+1 no longer opens my dock apps. Why?**
It now jumps to slot 1. Your dock apps still open with a click, and the shortcut comes back when you turn the extension off.

**Q: Why are my numbers gone after logging in?**
Numbers belong to open windows, and those close when you log out.

**Q: Does it work on other GNOME versions?**
It is made for GNOME 50 only.

---

## 👨‍💻 Developer

<div align="center">

**Atanu Biswas**

[![GitHub](https://img.shields.io/badge/GitHub-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/atanucsejgec)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/atanu-biswas-58aa0b28b/)
[![Instagram](https://img.shields.io/badge/Instagram-E4405F?style=for-the-badge&logo=instagram&logoColor=white)](https://www.instagram.com/atanubiswas7450/)

Built with ❤️ for the Linux community

</div>

---

## 🤝 Contributors

<div align="center">

[![Contributors](https://contrib.rocks/image?repo=atanucsejgec/Linux-Window-Manager-and-Resizer)](https://github.com/atanucsejgec/Linux-Window-Manager-and-Resizer/graphs/contributors)

*Thank you to everyone who has contributed to this project!*

</div>

---

## 📄 License

This project is released under the [MIT License](LICENSE). Copyright (c) 2026 Atanu Biswas.

---

## 🙏 Acknowledgements

* GNOME Shell and Mutter
* GJS

---

<div align="center">

⭐ If you find this extension useful, please star the repository! ⭐

[⬇️ Download Extension](https://github.com/atanucsejgec/Linux-Window-Manager-and-Resizer/releases/latest)

</div>

<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:3987E5,100:39C5CF&height=120&section=footer&animation=fadeIn" width="100%"/>
</p>
