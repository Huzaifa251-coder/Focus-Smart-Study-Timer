/* ===========================
   Focus — Smart Study Timer
   Application Logic
   =========================== */

// --- State ---
let model = null;
let videoStream = null;
let isSessionActive = false;
let isModelLoaded = false;

let sessionStartTime = null;
let activeTimeMs = 0;
let lastCheckTime = null;
let wasFaceDetected = false;
let isFaceCurrentlyDetected = false;

let detectionIntervalId = null;
let displayIntervalId = null;

const DETECTION_INTERVAL_MS = 600;
const HISTORY_KEY = 'focus_session_history';

// --- DOM References ---
const webcamEl = document.getElementById('webcam');
const overlayEl = document.getElementById('overlay');
const cameraPlaceholder = document.getElementById('cameraPlaceholder');
const faceIndicator = document.getElementById('faceIndicator');
const faceText = document.getElementById('faceText');
const detectionBadge = document.getElementById('detectionBadge');
const modelStatus = document.getElementById('modelStatus');
const statusCard = document.getElementById('statusCard');
const statusLabel = document.getElementById('statusLabel');
const statusSublabel = document.getElementById('statusSublabel');
const activeTimerEl = document.getElementById('activeTimer');
const totalTimerEl = document.getElementById('totalTimer');
const timerProgress = document.getElementById('timerProgress');
const startBtn = document.getElementById('startBtn');
const resetBtn = document.getElementById('resetBtn');
const statActive = document.getElementById('statActive');
const statBreak = document.getElementById('statBreak');
const statFocus = document.getElementById('statFocus');
const statTotal = document.getElementById('statTotal');
const summaryModal = document.getElementById('summaryModal');
const historyList = document.getElementById('historyList');

// --- Initialize ---
document.addEventListener('DOMContentLoaded', () => {
    addTimerGradient();
    loadHistory();
    loadModel();
});

/** Add SVG gradient definition for the timer ring */
function addTimerGradient() {
    const svg = document.querySelector('.timer-svg');
    if (!svg) return;
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    const gradient = document.createElementNS('http://www.w3.org/2000/svg', 'linearGradient');
    gradient.setAttribute('id', 'timerGradient');
    gradient.setAttribute('x1', '0%');
    gradient.setAttribute('y1', '0%');
    gradient.setAttribute('x2', '100%');
    gradient.setAttribute('y2', '100%');

    const stop1 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    stop1.setAttribute('offset', '0%');
    stop1.setAttribute('stop-color', '#667eea');

    const stop2 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
    stop2.setAttribute('offset', '100%');
    stop2.setAttribute('stop-color', '#764ba2');

    gradient.appendChild(stop1);
    gradient.appendChild(stop2);
    defs.appendChild(gradient);
    svg.insertBefore(defs, svg.firstChild);
}

// --- Model Loading ---
async function loadModel() {
    setModelStatus('loading', 'Loading face detection model...');
    detectionBadge.className = 'detection-badge loading';
    detectionBadge.querySelector('.badge-text').textContent = 'Loading model...';

    try {
        // Ensure TensorFlow.js is loaded
        if (typeof tf === 'undefined') {
            console.log('[Focus] TF not found, loading dynamically...');
            await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs');
        }

        // Ensure BlazeFace is loaded
        if (typeof blazeface === 'undefined') {
            console.log('[Focus] BlazeFace not found, loading dynamically...');
            await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow-models/blazeface');
        }

        // Set TensorFlow.js backend
        await tf.setBackend('webgl');
        await tf.ready();

        model = await blazeface.load();
        isModelLoaded = true;

        setModelStatus('loaded', '✓ Face detection model ready');
        detectionBadge.className = 'detection-badge';
        detectionBadge.querySelector('.badge-text').textContent = 'Model ready';

        // Hide model status after 3 seconds
        setTimeout(() => {
            modelStatus.classList.add('hidden');
        }, 3000);

        console.log('[Focus] BlazeFace model loaded successfully');
    } catch (err) {
        console.error('[Focus] Failed to load model:', err);
        setModelStatus('error', '✗ Failed to load model. Please use a local server (not file://).');
        detectionBadge.querySelector('.badge-text').textContent = 'Model error';
    }
}

/** Dynamically load a script and wait for it */
function loadScript(src) {
    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.onload = resolve;
        script.onerror = () => reject(new Error(`Failed to load script: ${src}`));
        document.head.appendChild(script);
    });
}

function setModelStatus(state, message) {
    modelStatus.className = `model-status ${state}`;
    const spinner = modelStatus.querySelector('.loading-spinner');
    const text = modelStatus.querySelector('span');

    if (state === 'loading') {
        spinner.style.display = 'block';
    } else {
        spinner.style.display = 'none';
    }
    text.textContent = message;
}

// --- Camera ---
async function startCamera() {
    try {
        videoStream = await navigator.mediaDevices.getUserMedia({
            video: {
                width: { ideal: 640 },
                height: { ideal: 480 },
                facingMode: 'user'
            }
        });

        webcamEl.srcObject = videoStream;
        await webcamEl.play();

        // Set overlay canvas size to match video
        overlayEl.width = webcamEl.videoWidth;
        overlayEl.height = webcamEl.videoHeight;

        cameraPlaceholder.classList.add('hidden');
        console.log('[Focus] Camera started');
        return true;
    } catch (err) {
        console.error('[Focus] Camera access failed:', err);
        alert('Camera access is required for face detection.\nPlease allow camera access and try again.');
        return false;
    }
}

function stopCamera() {
    if (videoStream) {
        videoStream.getTracks().forEach(track => track.stop());
        videoStream = null;
    }
    webcamEl.srcObject = null;
    cameraPlaceholder.classList.remove('hidden');

    // Clear overlay
    const ctx = overlayEl.getContext('2d');
    ctx.clearRect(0, 0, overlayEl.width, overlayEl.height);

    // Hide face indicator
    faceIndicator.className = 'face-indicator';
}

// --- Face Detection ---
async function detectFaces() {
    if (!model || !webcamEl.videoWidth) return false;

    try {
        const predictions = await model.estimateFaces(webcamEl, false);
        const ctx = overlayEl.getContext('2d');
        ctx.clearRect(0, 0, overlayEl.width, overlayEl.height);

        if (predictions.length > 0) {
            // Draw face bounding boxes
            predictions.forEach(pred => {
                const start = pred.topLeft;
                const end = pred.bottomRight;
                const size = [end[0] - start[0], end[1] - start[1]];

                // Bounding box
                ctx.strokeStyle = '#00e676';
                ctx.lineWidth = 2;
                ctx.setLineDash([6, 4]);
                ctx.strokeRect(start[0], start[1], size[0], size[1]);
                ctx.setLineDash([]);

                // Corner accents
                const cornerLen = 12;
                ctx.strokeStyle = '#00e676';
                ctx.lineWidth = 3;
                ctx.setLineDash([]);

                // Top-left
                ctx.beginPath();
                ctx.moveTo(start[0], start[1] + cornerLen);
                ctx.lineTo(start[0], start[1]);
                ctx.lineTo(start[0] + cornerLen, start[1]);
                ctx.stroke();

                // Top-right
                ctx.beginPath();
                ctx.moveTo(end[0] - cornerLen, start[1]);
                ctx.lineTo(end[0], start[1]);
                ctx.lineTo(end[0], start[1] + cornerLen);
                ctx.stroke();

                // Bottom-left
                ctx.beginPath();
                ctx.moveTo(start[0], end[1] - cornerLen);
                ctx.lineTo(start[0], end[1]);
                ctx.lineTo(start[0] + cornerLen, end[1]);
                ctx.stroke();

                // Bottom-right
                ctx.beginPath();
                ctx.moveTo(end[0] - cornerLen, end[1]);
                ctx.lineTo(end[0], end[1]);
                ctx.lineTo(end[0], end[1] - cornerLen);
                ctx.stroke();

                // Confidence label
                const confidence = (pred.probability[0] * 100).toFixed(0);
                ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
                ctx.fillRect(start[0], start[1] - 22, 60, 20);
                ctx.fillStyle = '#00e676';
                ctx.font = '12px Inter, sans-serif';
                ctx.fillText(`${confidence}%`, start[0] + 6, start[1] - 6);
            });

            return true;
        }

        return false;
    } catch (err) {
        console.error('[Focus] Detection error:', err);
        return false;
    }
}

// --- Session Management ---
async function toggleSession() {
    if (isSessionActive) {
        endSession();
    } else {
        await startSession();
    }
}

async function startSession() {
    if (!isModelLoaded) {
        alert('Please wait for the face detection model to finish loading.');
        return;
    }

    // Start camera
    const cameraStarted = await startCamera();
    if (!cameraStarted) return;

    // Initialize session state
    isSessionActive = true;
    sessionStartTime = Date.now();
    activeTimeMs = 0;
    lastCheckTime = Date.now();
    wasFaceDetected = false;
    isFaceCurrentlyDetected = false;

    // Update UI
    startBtn.innerHTML = `
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <rect x="6" y="4" width="4" height="16"/>
            <rect x="14" y="4" width="4" height="16"/>
        </svg>
        <span>End Session</span>
    `;
    startBtn.classList.add('stop');
    resetBtn.disabled = true;

    setStatus('waiting');

    // Start detection loop
    detectionIntervalId = setInterval(async () => {
        if (!isSessionActive) return;

        const now = Date.now();
        const detected = await detectFaces();

        // If face was detected in previous check AND current check, add time
        if (wasFaceDetected && detected) {
            activeTimeMs += (now - lastCheckTime);
        } else if (wasFaceDetected && !detected) {
            // Face just left — add partial time up to now
            activeTimeMs += (now - lastCheckTime);
        }

        isFaceCurrentlyDetected = detected;
        lastCheckTime = now;
        wasFaceDetected = detected;

        // Update detection status
        if (detected) {
            setStatus('active');
            setFaceIndicator(true);
            detectionBadge.className = 'detection-badge active';
            detectionBadge.querySelector('.badge-text').textContent = 'Face detected';
        } else {
            setStatus('away');
            setFaceIndicator(false);
            detectionBadge.className = 'detection-badge away';
            detectionBadge.querySelector('.badge-text').textContent = 'No face detected';
        }
    }, DETECTION_INTERVAL_MS);

    // Start display update loop
    displayIntervalId = setInterval(updateDisplay, 100);

    console.log('[Focus] Session started');
}

function endSession() {
    if (!isSessionActive) return;

    // Final time check — if face was detected, add remaining time
    if (wasFaceDetected) {
        activeTimeMs += (Date.now() - lastCheckTime);
    }

    isSessionActive = false;

    // Stop intervals
    clearInterval(detectionIntervalId);
    clearInterval(displayIntervalId);

    // Stop camera
    stopCamera();

    // Calculate final stats
    const totalMs = Date.now() - sessionStartTime;
    const breakMs = Math.max(0, totalMs - activeTimeMs);
    const focusPercent = totalMs > 0 ? Math.round((activeTimeMs / totalMs) * 100) : 0;

    // Update UI
    startBtn.innerHTML = `
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <polygon points="5 3 19 12 5 21 5 3"/>
        </svg>
        <span>Start Session</span>
    `;
    startBtn.classList.remove('stop');
    resetBtn.disabled = false;

    setStatus('idle');
    detectionBadge.className = 'detection-badge';
    detectionBadge.querySelector('.badge-text').textContent = 'Session ended';
    faceIndicator.className = 'face-indicator';

    // Save to history
    saveSession({
        date: new Date(sessionStartTime).toISOString(),
        activeMs: activeTimeMs,
        totalMs: totalMs,
        breakMs: breakMs,
        focusPercent: focusPercent
    });

    // Show summary modal
    showSummary(activeTimeMs, totalMs, breakMs, focusPercent);

    // Final display update
    updateDisplay();

    console.log('[Focus] Session ended. Active:', formatTime(activeTimeMs), 'Focus:', focusPercent + '%');
}

function resetSession() {
    activeTimeMs = 0;
    sessionStartTime = null;

    activeTimerEl.textContent = '00:00:00';
    totalTimerEl.textContent = 'Session: 00:00:00';
    statActive.textContent = '00:00:00';
    statBreak.textContent = '00:00:00';
    statFocus.textContent = '0%';
    statTotal.textContent = '00:00:00';

    timerProgress.style.strokeDashoffset = 565.48;

    setStatus('idle');
    statusLabel.textContent = 'Ready to Focus';
    statusSublabel.textContent = 'Start a session to begin tracking';

    resetBtn.disabled = true;

    console.log('[Focus] Session reset');
}

// --- UI Updates ---
function setStatus(state) {
    statusCard.className = `status-card ${state}`;

    switch (state) {
        case 'active':
            statusLabel.textContent = 'Studying Actively';
            statusSublabel.textContent = 'Face detected — timer is running';
            break;
        case 'away':
            statusLabel.textContent = 'Away from Desk';
            statusSublabel.textContent = 'No face detected — timer paused';
            break;
        case 'waiting':
            statusLabel.textContent = 'Looking for you...';
            statusSublabel.textContent = 'Position yourself in front of the camera';
            break;
        case 'idle':
        default:
            statusLabel.textContent = 'Session Ended';
            statusSublabel.textContent = 'Check your results below';
            break;
    }
}

function setFaceIndicator(detected) {
    if (detected) {
        faceIndicator.className = 'face-indicator visible detected';
        faceText.textContent = 'Face Detected';
    } else {
        faceIndicator.className = 'face-indicator visible not-detected';
        faceText.textContent = 'No Face';
    }
}

function updateDisplay() {
    if (!sessionStartTime) return;

    const now = Date.now();
    const totalMs = now - sessionStartTime;

    // Calculate current active time (including ongoing detection)
    let currentActiveMs = activeTimeMs;
    if (isSessionActive && wasFaceDetected) {
        currentActiveMs += (now - lastCheckTime);
    }

    const breakMs = Math.max(0, totalMs - currentActiveMs);
    const focusPercent = totalMs > 0 ? Math.round((currentActiveMs / totalMs) * 100) : 0;

    // Update timer displays
    activeTimerEl.textContent = formatTime(currentActiveMs);
    totalTimerEl.textContent = `Session: ${formatTime(totalMs)}`;

    // Update stats
    statActive.textContent = formatTime(currentActiveMs);
    statBreak.textContent = formatTime(breakMs);
    statFocus.textContent = `${focusPercent}%`;
    statTotal.textContent = formatTime(totalMs);

    // Update timer ring progress (completes one revolution per hour)
    const progressPercent = (currentActiveMs / 3600000) % 1;
    const circumference = 565.48;
    const offset = circumference - (progressPercent * circumference);
    timerProgress.style.strokeDashoffset = offset;
}

// --- Summary Modal ---
function showSummary(activeMs, totalMs, breakMs, focusPercent) {
    document.getElementById('summaryActive').textContent = formatTime(activeMs);
    document.getElementById('summaryTotal').textContent = formatTime(totalMs);
    document.getElementById('summaryBreak').textContent = formatTime(breakMs);
    document.getElementById('summaryFocus').textContent = `${focusPercent}%`;

    // Generate encouragement message
    const msgEl = document.getElementById('summaryMessage');
    if (focusPercent >= 80) {
        msgEl.textContent = '🌟 Outstanding focus! You were incredibly productive!';
        msgEl.style.background = 'rgba(0, 230, 118, 0.08)';
        msgEl.style.borderColor = 'rgba(0, 230, 118, 0.15)';
        msgEl.style.color = '#00e676';
    } else if (focusPercent >= 60) {
        msgEl.textContent = '👍 Good job! Try to minimize breaks for even better focus.';
        msgEl.style.background = 'rgba(255, 193, 7, 0.08)';
        msgEl.style.borderColor = 'rgba(255, 193, 7, 0.15)';
        msgEl.style.color = '#ffc107';
    } else if (focusPercent >= 40) {
        msgEl.textContent = '💪 Decent effort! Consider shorter, more focused sessions.';
        msgEl.style.background = 'rgba(255, 145, 0, 0.08)';
        msgEl.style.borderColor = 'rgba(255, 145, 0, 0.15)';
        msgEl.style.color = '#ff9100';
    } else {
        msgEl.textContent = '🔄 Lots of breaks detected. Try a distraction-free zone next time!';
        msgEl.style.background = 'rgba(255, 82, 82, 0.08)';
        msgEl.style.borderColor = 'rgba(255, 82, 82, 0.15)';
        msgEl.style.color = '#ff5252';
    }

    summaryModal.classList.add('visible');
}

function closeSummary() {
    summaryModal.classList.remove('visible');
}

// Close modal on overlay click
summaryModal.addEventListener('click', (e) => {
    if (e.target === summaryModal) closeSummary();
});

// --- Session History ---
function saveSession(session) {
    const history = getHistory();
    history.unshift(session);
    // Keep only last 20 sessions
    if (history.length > 20) history.pop();
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    loadHistory();
}

function getHistory() {
    try {
        return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
    } catch {
        return [];
    }
}

function loadHistory() {
    const history = getHistory();

    if (history.length === 0) {
        historyList.innerHTML = `
            <div class="history-empty">
                <p>No sessions yet. Start your first study session!</p>
            </div>
        `;
        return;
    }

    historyList.innerHTML = history.map((session, i) => {
        const date = new Date(session.date);
        const dateStr = date.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric'
        });
        const timeStr = date.toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit'
        });

        let focusClass = 'focus-low';
        if (session.focusPercent >= 80) focusClass = 'focus-high';
        else if (session.focusPercent >= 50) focusClass = 'focus-medium';

        return `
            <div class="history-item" style="animation: fadeInUp 0.3s ease-out ${i * 0.05}s both">
                <div class="history-item-left">
                    <div>
                        <div class="history-date">${dateStr} at ${timeStr}</div>
                    </div>
                </div>
                <div class="history-item-right">
                    <div class="history-stat">
                        <span class="history-stat-value">${formatTime(session.activeMs)}</span>
                        <span class="history-stat-label">Active</span>
                    </div>
                    <div class="history-stat">
                        <span class="history-stat-value">${formatTime(session.totalMs)}</span>
                        <span class="history-stat-label">Total</span>
                    </div>
                    <span class="history-focus-badge ${focusClass}">${session.focusPercent}%</span>
                </div>
            </div>
        `;
    }).join('');
}

function clearHistory() {
    if (confirm('Clear all session history?')) {
        localStorage.removeItem(HISTORY_KEY);
        loadHistory();
    }
}

// --- Utility ---
function formatTime(ms) {
    const totalSeconds = Math.floor(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

function pad(n) {
    return n.toString().padStart(2, '0');
}

// --- Keyboard Shortcuts ---
document.addEventListener('keydown', (e) => {
    // Space bar to toggle session
    if (e.code === 'Space' && e.target === document.body) {
        e.preventDefault();
        toggleSession();
    }
    // Escape to close modal
    if (e.code === 'Escape') {
        closeSummary();
    }
});

// --- Handle page unload ---
window.addEventListener('beforeunload', (e) => {
    if (isSessionActive) {
        e.preventDefault();
        e.returnValue = 'You have an active study session. Are you sure you want to leave?';
    }
});
