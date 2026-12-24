# The General — HTML5 & JavaScript Edition

A faithful, zero-dependency **HTML5 Canvas & JavaScript** port of the Qt 6 (C++20) edition of ***The General*** (*«Генерал»*, 1999).

This is an HTML5 port of a Qt6 game https://github.com/t0m0c4/game_general_1999 

Live demo can be accessed at https://t0m0c4.github.io/game_general_99_web/

<img width="1745" height="1145" alt="image" src="https://github.com/user-attachments/assets/4df3b91b-9742-4073-a872-81ec8df44061" />


## Quick Start

Because the app has **zero build steps and zero external dependencies**, you can launch it either way:

1. **Direct Open:** Double-click [`index.html`](index.html) in Windows Explorer (works directly from `file://` with no CORS issues).
2. **Local Web Server (optional):**
   ```powershell
   python -m http.server 8080
   ```
   Then open `http://localhost:8080`.

## Features Ported from the Qt 6 Edition

- **Deterministic Equal-Start World Generator:** 2–20 nations on an organic continent with exact equal starting land, population, treasury, grain, and starting general (MT19937 seedable PRNG).
- **Interactive HTML5 Canvas Map:** HiDPI rendering with tactical checkerboard shading, crisp national borders, selected-nation outline, planned attack arrows (yellow dashed), last-turn battle arrows (solid red/grey), nation badges, hover tooltips, click-to-inspect, and double-click quick attack.
- **Full Command Deck (5 Tabs):**
  - **Economy:** Grain market trading, ×2+ harvest sowing with land & labor caps, tax rate slider (5%–35%), soldier & scientist recruitment/demobilization, and live famine/deficit forecasts.
  - **Generals:** Rotating Academy Pool + Custom Commission dialog, morale/aging/study progression, and Defend / Attack / Study / Rest orders.
  - **Science:** 6 classic branches (*Population Density*, *Natural Growth*, *Agriculture*, *Finance*, *Army Health*, *Scientific Level*) with auto-balancing 100% sliders and progress bars.
  - **World & Graphs:** Live standings table + interactive multi-line HTML5 Canvas historical charts across 6 metrics including Grain Market Price.
  - **Chronicle:** Color-coded filterable campaign history log.
- **Qt 6 Cross-Compatible JSON Saves:** Export/import `.json` save files interchangeable with the Qt 6 C++20 desktop edition, plus Browser Quick Save / Quick Load.
- **Four Color Schemes:** *Dark*, *Light*, *Colorblind-Safe* (Okabe-Ito high-contrast palette + map patterns & dashed chart lines), and *Black & White* (high-contrast monochrome with cartographic hatching & patterned charts) + draggable split-pane layout.

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `F9` | End Turn |
| `1` – `5` | Switch Command Deck tabs |
| `Alt+N` | New Campaign |
| `Ctrl+S` | Save Campaign (`.json`) |
| `Ctrl+O` | Load Campaign (`.json`) |
| `Ctrl+Shift+G` | Hidden Command Console (God Mode) |

## Running Core Simulation Tests

```powershell
node tests\core_tests.js
```
