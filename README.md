# 🎯 Focus — Smart Study Timer

**AI-powered active study tracking using real-time face detection.**

Focus is a sleek, browser-based study timer that uses your webcam and the [BlazeFace](https://github.com/nicovideo/BlazeFace) model (via TensorFlow.js) to detect whether you're actually at your desk. The timer only counts time when your face is visible — giving you an honest measure of your *active* study time versus breaks.

---

## ✨ Features

| Feature | Description |
|---|---|
| **Real-time face detection** | Uses TensorFlow.js + BlazeFace to detect your face via webcam |
| **Active vs. break time** | Timer pauses automatically when you leave your desk |
| **Focus score** | Calculates the percentage of session time you were actively studying |
| **Visual bounding box** | Draws a live bounding box with confidence score on the camera feed |
| **Session history** | Stores up to 20 past sessions in `localStorage` |
| **Session summary modal** | Motivational feedback at the end of each session |
| **Keyboard shortcuts** | `Space` to start/stop, `Esc` to close the summary modal |
| **Animated progress ring** | SVG ring that fills as active study time accumulates |
| **Page unload warning** | Prevents accidental tab closure during an active session |

---

## 🚀 Getting Started

### Prerequisites

- A modern browser (Chrome, Edge, Firefox, Safari)
- A webcam
- A local HTTP server (the app uses TensorFlow.js, which requires `http://` or `https://` — it will not work from `file://`)

### Running Locally

Any simple HTTP server will do. Here are a few options:

```bash
# Using Python 3
python -m http.server 3000

# Using Node.js (npx)
npx serve -l 3000

# Using PHP
php -S localhost:3000

# Using VS Code
# Install the "Live Server" extension and click "Go Live"
```

Then open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 🗂 Project Structure

```
Focus/
├── index.html    # App markup — camera feed, timer, stats, session history, summary modal
├── style.css     # Full design system — dark theme, glassmorphism, animations
├── app.js        # Application logic — face detection, timer, session management
└── README.md     # You are here
```

---

## 🛠 Tech Stack

- **HTML5** — semantic markup, `<video>` & `<canvas>` for camera/overlay
- **CSS3** — custom properties, glassmorphism, CSS grid, keyframe animations
- **Vanilla JavaScript** — no frameworks, no build step
- **[TensorFlow.js](https://www.tensorflow.org/js)** — ML runtime in the browser (WebGL backend)
- **[BlazeFace](https://github.com/nicovideo/BlazeFace)** — lightweight face detection model (~190 KB)
- **Google Fonts** — [Inter](https://fonts.google.com/specimen/Inter) + [JetBrains Mono](https://fonts.google.com/specimen/JetBrains+Mono)

---

## 🎮 Usage

1. **Wait for the model to load** — a status indicator shows progress.
2. **Click "Start Session"** (or press `Space`) — the webcam activates and the timer begins.
3. **Study normally** — the app detects your face and counts active time. When you leave, the timer pauses automatically.
4. **Click "End Session"** (or press `Space` again) — a summary modal displays your active time, break time, and focus score.
5. **Review your history** — past sessions appear at the bottom of the page.

---

## ⚙️ Configuration

Key constants in [`app.js`](app.js):

| Constant | Default | Description |
|---|---|---|
| `DETECTION_INTERVAL_MS` | `600` | Milliseconds between each face detection check |
| `HISTORY_KEY` | `'focus_session_history'` | `localStorage` key for session history |
| Max history entries | `20` | Oldest session is dropped when limit is exceeded |

---

## 📸 How It Works

```
┌─────────────┐    ┌────────────────┐    ┌──────────────┐
│   Webcam     │───▸│  BlazeFace     │───▸│  Face found? │
│   (video)    │    │  (TF.js)       │    │              │
└─────────────┘    └────────────────┘    └──────┬───────┘
                                                │
                                    ┌───────────┴───────────┐
                                    │                       │
                               ✅ Yes                   ❌ No
                                    │                       │
                           ┌────────▼────────┐   ┌─────────▼─────────┐
                           │ Add elapsed time │   │ Pause active      │
                           │ to activeTimeMs  │   │ timer              │
                           └────────┬────────┘   └─────────┬─────────┘
                                    │                       │
                                    └───────────┬───────────┘
                                                │
                                       ┌────────▼────────┐
                                       │  Update display  │
                                       │  every 100ms     │
                                       └─────────────────┘
```

---

## 🌐 Browser Support

| Browser | Supported |
|---|---|
| Chrome 80+ | ✅ |
| Edge 80+ | ✅ |
| Firefox 78+ | ✅ |
| Safari 14+ | ✅ |

> **Note:** Camera access requires a secure context (`https://` or `localhost`).

---

## 📄 License

This project is open source and available under the [MIT License](https://opensource.org/licenses/MIT).
