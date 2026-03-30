var socket = io();

// Fix for mobile browser URL bar and scrolling issues (tvingar skärmen till exakt synlig yta)
function setViewportHeight() {
    var vh = window.innerHeight * 0.01;
    // Note: CSS variables might not work in Safari 9, but we keep this JS fallback just in case
    document.documentElement.style.setProperty('--vh', vh + 'px');
    document.body.style.height = window.innerHeight + 'px';
    document.documentElement.style.height = window.innerHeight + 'px';
}
window.addEventListener('resize', setViewportHeight);
window.addEventListener('orientationchange', setViewportHeight);
setViewportHeight();

// State
var activeNumbers = [];
var currentPage = 0; // 0 to 4
var totalPages = 5;
var recallQueue = []; // simple history to recall if cleared

// Generate Number Grid
var sections = [
    { start: 1, end: 19, id: 'grid-1' },
    { start: 20, end: 39, id: 'grid-2' },
    { start: 40, end: 59, id: 'grid-3' },
    { start: 60, end: 79, id: 'grid-4' },
    { start: 80, end: 99, id: 'grid-5' }
];

sections.forEach(function(sec) {
    var grid = document.getElementById(sec.id);
    for (var i = sec.start; i <= sec.end; i++) {
        // Enforce IIFE to trap the current value of i
        (function(currentI) {
            var btn = document.createElement('button');
            btn.className = 'num-btn';
            btn.textContent = currentI;
            btn.setAttribute('data-num', currentI);
            
            btn.addEventListener('click', function() {
                toggleNumber(currentI, btn);
            });

            grid.appendChild(btn);
        })(i);
    }
});

function toggleNumber(num, btnElement) {
    if (activeNumbers.indexOf(num) !== -1) {
        // Avkalla
        socket.emit('remove-number', { number: num });
        // Optimistic UI update
        if (btnElement) {
            btnElement.className = btnElement.className.replace(' active', '');
        }
        activeNumbers = activeNumbers.filter(function(n) { return n !== num; });
        recallQueue.unshift(num); // Add to recall
    } else {
        // Kalla
        socket.emit('call-number', { number: num });
        if (btnElement) {
            if (btnElement.className.indexOf('active') === -1) {
                btnElement.className += ' active';
            }
        }
        activeNumbers.push(num);
        recallQueue = recallQueue.filter(function(n) { return n !== num; }); // remove from recall if it was there
    }
}

// Socket Events
socket.on('sync-state', function(state) {
    activeNumbers = state.activeNumbers;
    
    if (state.hasOwnProperty('spotifyVisible')) {
        spotifyVisible = state.spotifyVisible;
        if (spotifyVisible) {
            spotifyToggleBtn.className = spotifyToggleBtn.className.replace(' inactive', '');
            spotifyToggleBtn.title = 'Dölj Spotify på display';
        } else {
            if (spotifyToggleBtn.className.indexOf('inactive') === -1) {
                spotifyToggleBtn.className += ' inactive';
            }
            spotifyToggleBtn.title = 'Visa Spotify på display';
        }
    }
    
    updateUI();
});

socket.on('number-called', function(data) {
    activeNumbers = data.allActive;
    updateUI();
});

socket.on('number-removed', function(data) {
    activeNumbers = data.allActive;
    updateUI();
});

socket.on('all-cleared', function() {
    recallQueue = activeNumbers.slice().reverse(); // Save removed to recall queue
    activeNumbers = [];
    updateUI();
});

function updateUI() {
    var btns = document.querySelectorAll('.num-btn');
    for (var i = 0; i < btns.length; i++) {
        var btn = btns[i];
        var num = parseInt(btn.getAttribute('data-num'), 10);
        if (activeNumbers.indexOf(num) !== -1) {
            if (btn.className.indexOf('active') === -1) {
                btn.className += ' active';
            }
        } else {
            btn.className = btn.className.replace(' active', '');
        }
    }
}


// BOTTOM BAR ACTIONS
var recallBtn = document.getElementById('recallBtn');
var recallTimeoutIds = []; // To allow cancelling recall sequence if needed

recallBtn.addEventListener('click', function() {
    // Endast om det finns aktiva siffror att återkalla (påminna om)
    if (activeNumbers.length > 0) {
        // Spara undan den exakta ordningen av siffror
        var sequence = activeNumbers.slice();

        // Rensa displayen och kontrollen helt och hållet (direkt)
        socket.emit('clear-all');

        // Rensa tidigare ghost-tryck om man spammar knappen
        recallTimeoutIds.forEach(clearTimeout);
        recallTimeoutIds = [];

        // Börja trycka tillbaka siffrorna en och en
        sequence.forEach(function(num, index) {
            var timeoutId = setTimeout(function() {
                // Skickar in siffran exakt som om du hade tryckt på den manuellt
                socket.emit('call-number', { number: num });
            }, (index + 1) * 1200); // Ger skärmen chans att vara ren lite kort innan första siffran, därefter 1.2s mellan varje
            recallTimeoutIds.push(timeoutId);
        });
    }
});

var clearAllBtn = document.getElementById('clearAllBtn');
clearAllBtn.addEventListener('click', function() {
    socket.emit('clear-all');
    recallTimeoutIds.forEach(clearTimeout);
    recallTimeoutIds = [];
});

// SPOTIFY TOGGLE
var spotifyToggleBtn = document.getElementById('spotifyToggleBtn');
var spotifyVisible = true; // default: visible

spotifyToggleBtn.addEventListener('click', function() {
    spotifyVisible = !spotifyVisible;
    socket.emit('toggle-spotify', { visible: spotifyVisible });
    if (spotifyVisible) {
        spotifyToggleBtn.className = spotifyToggleBtn.className.replace(' inactive', '');
        spotifyToggleBtn.title = 'Dölj Spotify på display';
    } else {
        if (spotifyToggleBtn.className.indexOf('inactive') === -1) {
            spotifyToggleBtn.className += ' inactive';
        }
        spotifyToggleBtn.title = 'Visa Spotify på display';
    }
});

// PAGINATION & SWIPING
var pagesContainer = document.getElementById('pagesContainer');
var prevBtn = document.getElementById('prevBtn');
var nextBtn = document.getElementById('nextBtn');
var dots = document.querySelectorAll('.dot');

function goToPage(index) {
    if (index < 0) index = 0;
    if (index > totalPages - 1) index = totalPages - 1;
    currentPage = index;

    // e.g. move container left
    pagesContainer.style.transform = 'translate3d(-' + (currentPage * 20) + '%, 0, 0)';
    pagesContainer.style.webkitTransform = 'translate3d(-' + (currentPage * 20) + '%, 0, 0)';

    // update dots
    for (var i = 0; i < dots.length; i++) {
        dots[i].className = dots[i].className.replace(' active', '');
    }
    if (dots[currentPage].className.indexOf('active') === -1) {
        dots[currentPage].className += ' active';
    }
}

prevBtn.addEventListener('click', function() { goToPage(currentPage - 1); });
nextBtn.addEventListener('click', function() { goToPage(currentPage + 1); });

// Simple Swipe Logic for Touch Devices
var touchStartX = 0;
var touchStartY = 0;
var touchEndX = 0;
var touchEndY = 0;
var swipeArea = document.getElementById('swipeArea');

// Use simple booleans for cross-browser compat rather than objects for addEventListener options
swipeArea.addEventListener('touchstart', function(e) {
    touchStartX = e.changedTouches[0].screenX;
    touchStartY = e.changedTouches[0].screenY;
}, false);

swipeArea.addEventListener('touchend', function(e) {
    touchEndX = e.changedTouches[0].screenX;
    touchEndY = e.changedTouches[0].screenY;
    handleSwipe();
}, false);

function handleSwipe() {
    var swipeThreshold = 50; // min distance
    var dirX = touchEndX - touchStartX;
    var dirY = touchEndY - touchStartY;
    
    // Check if horizontal or vertical swipe
    if (Math.abs(dirX) > Math.abs(dirY)) {
        // Horizontal
        if (dirX < -swipeThreshold) {
            // swiped left
            goToPage(currentPage + 1);
        } else if (dirX > swipeThreshold) {
            // swiped right
            goToPage(currentPage - 1);
        }
    } else {
        if (dirY > swipeThreshold) {
            // swiped down -> clear all
            socket.emit('clear-all');
        } else if (dirY < -swipeThreshold) {
            // swiped up -> recall shortcut
            recallBtn.click();
        }
    }
}
