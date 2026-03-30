const socket = io();

const activeStateElem = document.getElementById('activeState');
const idleStateElem = document.getElementById('idleState');
const displayGrid = document.getElementById('displayGrid');
const bgAnimations = document.getElementById('bgAnimations');
const randomIdleText = document.getElementById('randomIdleText');
const spotifyBar = document.getElementById('spotifyBar');

let activeNumbers = [];
let audioContext = null;

// The exact Spotify HTML payload to be physically injected and removed from the screen upon toggle
const spotifyIframeHTML = `<iframe id="spotifyWidget" src="https://nuttylmao.github.io/spotify-widget?client_id=aea0f110ff0e42e1b033796577711ef5&client_secret=bc7b1117d08a46c88bf54fa5cbb2038b&refresh_token=AQCW0CmDRltmETp7NsZR92-oyDboCvALrc2oKqzhXTJWyStNv25RAeA6gP6cb8GUe2x5bJd4v9lRfAaQnl6zt1_NB2bb0iOW1_LYurOCt1UaNH-tui09lj5PWMa2Xmsz3Cc" frameborder="0" scrolling="no" allowtransparency="true"></iframe>`;

const idleTexts = [
    "Välkommen! Din mat tillagas.",
    "Bästa råvarorna, bästa smaken.",
    "Snart är maten redo...",
    "Njut av dofterna från köket.",
    "Tack för din beställning!"
];

// Switch idle texts randomly every 10 seconds if idle
setInterval(() => {
    if (activeNumbers.length === 0) {
        const rnd = Math.floor(Math.random() * idleTexts.length);
        randomIdleText.textContent = idleTexts[rnd];
    }
}, 10000);

// SVG Carousel Logic (Rotates food animations in idle state)
let currentIconIndex = 0;
setInterval(() => {
    if (activeNumbers.length === 0) {
        const icons = document.querySelectorAll('.cooking-icon');
        if (icons.length > 0) {
            icons[currentIconIndex].classList.remove('active');
            currentIconIndex = (currentIconIndex + 1) % icons.length;
            icons[currentIconIndex].classList.add('active');
        }
    }
}, 8000); // Rotate every 8 seconds

// Initialize Web Audio API on first interaction if needed, 
// though displays usually run auto-play config or require one click first.
// We'll create the audio context lazily.
function getAudioContext() {
    if (!audioContext) {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioContext.state === 'suspended') {
        audioContext.resume();
    }
    return audioContext;
}

// Luxury "crystal bell" chime – multiple harmonics + reverb simulation
function playPling() {
    const ctx = getAudioContext();
    const t = ctx.currentTime;

    // Master gain (overall volume)
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.75, t);
    master.connect(ctx.destination);

    // Subtle reverb via delayed copies
    const reverbGain = ctx.createGain();
    reverbGain.gain.setValueAtTime(0.25, t);
    reverbGain.connect(master);

    const delay1 = ctx.createDelay(0.5);
    delay1.delayTime.setValueAtTime(0.12, t);
    const delay2 = ctx.createDelay(0.5);
    delay2.delayTime.setValueAtTime(0.28, t);

    // Helper: spawn one harmonic sine wave
    function spawnTone(freq, volume, attackTime, decayTime, target, detune = 0) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq + detune, t);
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(volume, t + attackTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + decayTime);
        osc.connect(gain);
        gain.connect(target);
        osc.start(t);
        osc.stop(t + decayTime);
    }

    // Direct signal
    spawnTone(523.25, 0.9,  0.005, 3.0, master);       // C5 - fundamental (bright)
    spawnTone(1046.5, 0.45, 0.005, 1.8, master);       // C6 - 2nd harmonic
    spawnTone(1318.5, 0.25, 0.010, 1.2, master);       // E6 - 5th harmonic (bell colour)
    spawnTone(784.0,  0.15, 0.015, 0.9, master);       // G5 - 3rd harmonic (warmth)
    spawnTone(2093.0, 0.10, 0.005, 0.6, master);       // C7 - shimmer

    // Sub-bass "thunk" for body
    spawnTone(130.8,  0.3,  0.002, 0.3, master);       // C3 - sub punch

    // Chorus: slight detune copies for richness
    spawnTone(523.25, 0.3,  0.005, 2.5, master, +1.5); // +1.5 Hz chorus
    spawnTone(523.25, 0.3,  0.005, 2.5, master, -1.2); // -1.2 Hz chorus

    // Reverb tails via delay lines
    const delayOsc = ctx.createOscillator();
    const delayGain = ctx.createGain();
    delayOsc.type = 'sine';
    delayOsc.frequency.setValueAtTime(523.25, t);
    delayGain.gain.setValueAtTime(0, t);
    delayGain.gain.linearRampToValueAtTime(0.5, t + 0.01);
    delayGain.gain.exponentialRampToValueAtTime(0.0001, t + 3.0);
    delayOsc.connect(delayGain);
    delayGain.connect(delay1);
    delay1.connect(delay2);
    delay2.connect(reverbGain);
    delayOsc.start(t);
    delayOsc.stop(t + 3.0);
}

// Confetti for number 67
function triggerConfetti() {
    const duration = 3000;
    const end = Date.now() + duration;
    
    (function frame() {
        confetti({
            particleCount: 5,
            angle: 60,
            spread: 55,
            origin: { x: 0 },
            colors: ['#c9a84c', '#e87c3e', '#b16c72', '#ffffff']
        });
        confetti({
            particleCount: 5,
            angle: 120,
            spread: 55,
            origin: { x: 1 },
            colors: ['#c9a84c', '#e87c3e', '#b16c72', '#ffffff']
        });

        if (Date.now() < end) {
            requestAnimationFrame(frame);
        }
    }());
}

function updateDisplay() {
    // Determine state
    if (activeNumbers.length === 0) {
        idleStateElem.style.display = 'block';
        activeStateElem.style.display = 'none';
        bgAnimations.classList.remove('hidden'); // Show float particles
    } else {
        idleStateElem.style.display = 'none';
        activeStateElem.style.display = 'flex';
        bgAnimations.classList.add('hidden'); // Hide float particles for distinct viewing

        // To restrict output, perhaps splice the array to max 8 items if needed
        // But requested: "grid somn får 6-8 nummer åt gången". We can slice the last 8.
        const numbersToShow = activeNumbers.slice(-8);

        if (numbersToShow.length > 4) {
            displayGrid.classList.add('split');
        } else {
            displayGrid.classList.remove('split');
        }

        // Render numbers
        displayGrid.innerHTML = '';
        numbersToShow.forEach(num => {
            const card = document.createElement('div');
            card.className = 'number-card new'; // Add new animation locally, CSS keeps it
            card.textContent = num;
            card.dataset.number = num; // Track element for flashing
            displayGrid.appendChild(card);
        });
    }
}

// Listen for first touch/click anywhere on display to unblock AudioContext on modern browsers natively
document.body.addEventListener('click', () => {
    getAudioContext();
}, { once: true });


// Socket Events
socket.on('sync-state', (state) => {
    activeNumbers = state.activeNumbers;
    updateDisplay();
    
    if (state.hasOwnProperty('spotifyVisible')) {
        if (state.spotifyVisible) {
            spotifyBar.style.display = 'flex';
            if (!spotifyBar.querySelector('iframe')) {
                spotifyBar.innerHTML = spotifyIframeHTML;
            }
        } else {
            spotifyBar.style.display = 'none';
            spotifyBar.innerHTML = '';
        }
    }
});

socket.on('number-called', (data) => {
    const isNew = !activeNumbers.includes(data.number);
    activeNumbers = data.allActive;
    updateDisplay();
    
    if (isNew) {
        playPling();
        if (data.number === 67) {
            triggerConfetti();
        }
    }
});

socket.on('number-removed', (data) => {
    activeNumbers = data.allActive;
    updateDisplay();
});

socket.on('all-cleared', () => {
    activeNumbers = [];
    updateDisplay();
});

// Recall specific number visually with the fancy deep pling
socket.on('trigger-flash', (data) => {
    playPling();
    const card = document.querySelector(`.number-card[data-number="${data.number}"]`);
    if (card) {
        card.classList.remove('new');
        card.classList.remove('flash');
        void card.offsetWidth; // trigger reflow
        card.classList.add('flash');
    }
});

// Spotify widget toggle
socket.on('spotify-toggle', (data) => {
    if (data.visible) {
        spotifyBar.style.display = 'flex';
        if (!spotifyBar.querySelector('iframe')) {
            spotifyBar.innerHTML = spotifyIframeHTML;
        }
    } else {
        spotifyBar.style.display = 'none';
        spotifyBar.innerHTML = '';
    }
});


