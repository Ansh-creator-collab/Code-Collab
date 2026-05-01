const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*', // For dev mode
    methods: ['GET', 'POST']
  }
});

// Store room data (e.g. code content) optionally
const roomsData = {}; // key: roomId, value: { code: string }

io.on('connection', (socket) => {
  console.log(`User connected: ${socket.id}`);

  // Room handling
  socket.on('join_room', (roomId) => {
    socket.join(roomId);
    console.log(`User ${socket.id} joined room ${roomId}`);
    
    // Send existing code to the newly joined user
    if (roomsData[roomId]) {
      socket.emit('code_sync', roomsData[roomId].code);
    } else {
      roomsData[roomId] = { code: '// Welcome to CodeCollab!\n' };
      socket.emit('code_sync', roomsData[roomId].code);
    }
    
    // Notify others in the room
    socket.to(roomId).emit('user_joined', { userId: socket.id });
  });

  // Code Synchronization
  socket.on('code_change', ({ roomId, code }) => {
    // Update server state
    if (!roomsData[roomId]) {
      roomsData[roomId] = { code: '' };
    }
    roomsData[roomId].code = code;
    
    // Broadcast to everyone else in the room
    socket.to(roomId).emit('code_sync', code);
  });

  // WebRTC Signaling
  socket.on('offer', (data) => {
    socket.to(data.userToSignal).emit('offer', {
      offer: data.offer,
      senderId: socket.id
    });
  });

  socket.on('answer', (data) => {
    socket.to(data.callerID).emit('answer', {
      answer: data.answer,
      senderId: socket.id
    });
  });

  socket.on('ice_candidate', (data) => {
    socket.to(data.roomId).emit('ice_candidate', {
      candidate: data.candidate,
      senderId: socket.id
    });
  });

  socket.on('disconnecting', () => {
    // Notify rooms this user is leaving
    for (const room of socket.rooms) {
      if (room !== socket.id) {
        socket.to(room).emit('user_left', { userId: socket.id });
      }
    }
  });

  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.id}`);
  });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
