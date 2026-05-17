const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const { Pool } = require('pg');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = socketIo(server, {
  cors: { origin: "*" } // nanti ganti dengan domain Netlify-mu
});

// Koneksi database PostgreSQL (Railway akan memberi DATABASE_URL)
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

// Buat tabel leaderboard jika belum ada
pool.query(`
  CREATE TABLE IF NOT EXISTS leaderboard (
    id SERIAL PRIMARY KEY,
    player_name TEXT,
    score INT
  );
`).catch(err => console.log(err));

// Menyimpan data pemain yang sedang online
let players = {};

io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  // Pemain baru bergabung
  players[socket.id] = {
    x: 200,
    y: 200,
    name: `Stick_${socket.id.slice(0,4)}`
  };
  io.emit('updatePlayers', players);

  // Terima update posisi
  socket.on('move', (data) => {
    if (players[socket.id]) {
      players[socket.id].x = data.x;
      players[socket.id].y = data.y;
      io.emit('updatePlayers', players);
    }
  });

  // Simpan skor ke database
  socket.on('saveScore', async (data) => {
    try {
      await pool.query(
        'INSERT INTO leaderboard (player_name, score) VALUES ($1, $2)',
        [data.name, data.score]
      );
      const res = await pool.query(
        'SELECT player_name, score FROM leaderboard ORDER BY score DESC LIMIT 5'
      );
      socket.emit('leaderboard', res.rows);
    } catch (err) {
      console.error(err);
    }
  });

  // Koneksi putus
  socket.on('disconnect', () => {
    delete players[socket.id];
    io.emit('updatePlayers', players);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});