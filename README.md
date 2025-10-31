# EndTime

A Chrome extension that shows when videos will end. Works on YouTube, Vimeo, and any site with video players.

## Features

- 🎥 Auto-detects videos on any webpage
- ⏱️ Real-time end time calculation (accounts for speed, pauses, seeks)
- 🎨 Smart UI: Inline on YouTube, draggable overlay elsewhere
- 🚫 Block domains where you don't want it
- 🕐 12hr/24hr time format
- ✨ Auto-hides after inactivity
- 📍 Drag to reposition (non-YouTube sites)

## Install

1. Clone this repo
2. Open `chrome://extensions/`
3. Enable "Developer mode"
4. Click "Load unpacked" → select this folder

## Usage

Play any video → end time appears. Hover to show, drag to reposition.

**Settings:** Click extension icon to:
- Block domains
- Change time format
- Toggle visibility

## How It Works

Detects `<video>` elements, calculates end time based on current position and playback rate, updates every 2 seconds.

## Privacy

Everything is local. No tracking, no external servers.

## License

MIT
