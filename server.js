const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Serve static files from the 'public' directory
app.use(express.static(path.join(__dirname, 'public')));

// Routes
app.get('/display', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'display.html'));
});

app.get('/control', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'control.html'));
});

app.get('/', (req, res) => {
    res.redirect('/control');
});

// State management (in-memory)
let activeNumbers = []; // Array of called numbers
let spotifyVisible = true; // State for Spotify widget

io.on('connection', (socket) => {
    console.log('New client connected:', socket.id);

    // Send the current state to the newly connected client
    socket.emit('sync-state', { activeNumbers, spotifyVisible });

    // Handle a new number being called
    socket.on('call-number', (data) => {
        const num = data.number;
        if (!activeNumbers.includes(num)) {
            activeNumbers.push(num);
            io.emit('number-called', { number: num, allActive: activeNumbers });
        }
    });

    // Handle removing a specific number
    socket.on('remove-number', (data) => {
        const num = data.number;
        activeNumbers = activeNumbers.filter(n => n !== num);
        io.emit('number-removed', { number: num, allActive: activeNumbers });
    });

    // Handle clearing all numbers
    socket.on('clear-all', () => {
        activeNumbers = [];
        io.emit('all-cleared');
    });

    // Handle recall flash (trigger display to pulse & pling a specific number)
    socket.on('recall-flash', (data) => {
        io.emit('trigger-flash', data);
    });

    // Toggle Spotify widget on display
    socket.on('toggle-spotify', (data) => {
        spotifyVisible = data.visible;
        io.emit('spotify-toggle', data);
    });
    
    socket.on('disconnect', () => {
        console.log('Client disconnected:', socket.id);
    });
});

const PORT = process.env.PORT || 2000;
server.listen(PORT, () => {
    console.log(`PALMYRA System running on port ${PORT}`);
    console.log(`- Display: http://localhost:${PORT}/display`);
    console.log(`- Control: http://localhost:${PORT}/control`);
});
