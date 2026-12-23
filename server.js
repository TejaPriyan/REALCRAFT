'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const ROOT_REAL = fs.realpathSync(ROOT);
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN'
};

const BLOCKED_ROOT_ENTRIES = new Set([
  'node_modules',
  'tests',
  'scripts',
  'package.json',
  'package-lock.json',
  'server.js'
]);

const MAX_COORD = 1000000;
const WORLD_HEIGHT = 64;
const MAX_BLOCK_ID = 64;

function isPathBlocked(relPath) {
  if (!relPath || typeof relPath !== 'string') return false;
  if (relPath.includes('\0')) return true;
  const parts = relPath.split(/[\\/]+/).filter(Boolean);
  if (parts.length === 0) return false;
  for (let i = 0; i < parts.length; i++) {
    if (parts[i].startsWith('.')) return true;
  }
  const top = parts[0].toLowerCase();
  return BLOCKED_ROOT_ENTRIES.has(top);
}

/* =========================================================================
   ZERO-DEPENDENCY RFC 6455 WEBSOCKET CO-OP ROOM RELAY (/ws)
   ========================================================================= */
function encodeWsFrame(payloadBuf, opcode = 0x1) {
  const buf = Buffer.isBuffer(payloadBuf) ? payloadBuf : Buffer.from(payloadBuf || '');
  const len = buf.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeUInt32BE(0, 2);
    header.writeUInt32BE(len, 6);
  }
  return Buffer.concat([header, buf]);
}

function encodeCloseFrame(code = 1000) {
  const payload = Buffer.alloc(2);
  payload.writeUInt16BE(code, 0);
  return encodeWsFrame(payload, 0x8);
}

function normalizeDim(dim) {
  return dim === 'nether' ? 'nether' : (dim === 'sanctum' ? 'sanctum' : 'overworld');
}

function createServer(options = {}) {
  const maxClients = Number.isInteger(options.maxClients) && options.maxClients > 0 ? options.maxClients : 128;
  const maxRooms = Number.isInteger(options.maxRooms) && options.maxRooms > 0 ? options.maxRooms : 64;
  const maxRoomClients = Number.isInteger(options.maxRoomClients) && options.maxRoomClients > 0 ? options.maxRoomClients : 16;
  const heartbeatIntervalMs = Number.isInteger(options.heartbeatIntervalMs) && options.heartbeatIntervalMs > 0 ? options.heartbeatIntervalMs : 30000;

  const rooms = new Map();
  const clients = new Set();
  let nextClientId = 1;

  function sendWsJson(client, obj) {
    if (!client || client.closed || !client.socket || client.socket.destroyed) return;
    try {
      client.socket.write(encodeWsFrame(Buffer.from(JSON.stringify(obj), 'utf8'), 0x1));
    } catch (_) {}
  }

  function broadcastRoom(roomCode, obj, excludeId = null) {
    const room = rooms.get(roomCode);
    if (!room) return;
    const frame = encodeWsFrame(Buffer.from(JSON.stringify(obj), 'utf8'), 0x1);
    for (const peer of room.clients) {
      if (peer.id === excludeId || peer.closed || peer.socket.destroyed) continue;
      try { peer.socket.write(frame); } catch (_) {}
    }
  }

  function leaveClientRoom(client) {
    if (!client.room) return;
    const room = rooms.get(client.room);
    if (room) {
      room.clients.delete(client);
      broadcastRoom(client.room, { type: 'peer_leave', id: client.id, name: client.name, count: room.clients.size }, client.id);
      if (room.clients.size === 0) rooms.delete(client.room);
    }
    client.room = null;
  }

  function handleClientMsg(client, text) {
    let msg;
    try { msg = JSON.parse(text); } catch (_) { return; }
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'join') {
      leaveClientRoom(client);
      const code = String(msg.room || 'REAL').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'REAL';
      client.name = String(msg.name || `Player${client.id}`).trim().slice(0, 18) || `Player${client.id}`;

      let room = rooms.get(code);
      if (!room) {
        if (rooms.size >= maxRooms) {
          sendWsJson(client, { type: 'error', reason: 'Room capacity reached' });
          return;
        }
        const rawSeed = Number(msg.seed);
        const roomSeed = Number.isFinite(rawSeed) ? Math.trunc(Math.max(-2147483647, Math.min(2147483647, rawSeed))) : 4096;
        room = { clients: new Set(), seed: roomSeed };
        rooms.set(code, room);
      } else if (room.clients.size >= maxRoomClients) {
        sendWsJson(client, { type: 'error', reason: 'Room is full' });
        return;
      }

      client.room = code;
      const existing = [];
      for (const p of room.clients) {
        existing.push({ id: p.id, name: p.name, x: p.x, y: p.y, z: p.z, yaw: p.yaw, dim: p.dim });
      }
      room.clients.add(client);
      sendWsJson(client, {
        type: 'welcome',
        id: client.id,
        room: code,
        seed: room.seed,
        count: room.clients.size,
        peers: existing
      });
      broadcastRoom(code, { type: 'peer_join', id: client.id, name: client.name, count: room.clients.size }, client.id);
    } else if (msg.type === 'pos' && client.room) {
      const x = Number(msg.x), y = Number(msg.y), z = Number(msg.z), yaw = Number(msg.yaw);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || !Number.isFinite(yaw)) return;
      if (Math.abs(x) > MAX_COORD || Math.abs(z) > MAX_COORD || y < -64 || y > 256) return;
      client.x = x;
      client.y = y;
      client.z = z;
      client.yaw = yaw;
      client.dim = normalizeDim(msg.dim);
      broadcastRoom(client.room, {
        type: 'pos', id: client.id, name: client.name,
        x: client.x, y: client.y, z: client.z, yaw: client.yaw, dim: client.dim
      }, client.id);
    } else if (msg.type === 'block' && client.room) {
      const x = Number(msg.x), y = Number(msg.y), z = Number(msg.z), blockId = Number(msg.blockId);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || !Number.isFinite(blockId)) return;
      const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), ib = Math.floor(blockId);
      if (iy < 1 || iy >= WORLD_HEIGHT || ib < 0 || ib >= MAX_BLOCK_ID) return;
      if (Math.abs(ix) > MAX_COORD || Math.abs(iz) > MAX_COORD) return;
      broadcastRoom(client.room, {
        type: 'block', id: client.id,
        x: ix, y: iy, z: iz, blockId: ib,
        dim: normalizeDim(msg.dim)
      }, client.id);
    } else if (msg.type === 'chat' && client.room) {
      const clean = String(msg.text || '').trim().slice(0, 120);
      if (clean) broadcastRoom(client.room, { type: 'chat', id: client.id, name: client.name, text: clean }, null);
    } else if (msg.type === 'ping' && client.room) {
      const x = Number(msg.x), y = Number(msg.y), z = Number(msg.z);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
      if (Math.abs(x) > MAX_COORD || Math.abs(z) > MAX_COORD || y < -64 || y > 256) return;
      broadcastRoom(client.room, {
        type: 'ping', id: client.id, name: client.name,
        x, y, z, dim: normalizeDim(msg.dim)
      }, client.id);
    } else if (msg.type === 'story' && client.room) {
      const rawStep = Number(msg.step);
      if (!Number.isFinite(rawStep)) return;
      const step = Math.max(0, Math.min(12, Math.floor(rawStep)));
      broadcastRoom(client.room, {
        type: 'story', id: client.id, name: client.name,
        evName: String(msg.evName || '').slice(0, 48),
        step,
        portalActivated: !!msg.portalActivated
      }, client.id);
    }
  }

  function sendText(res, status, text, extraHeaders = {}) {
    res.writeHead(status, {
      ...SECURITY_HEADERS,
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders
    });
    res.end(text);
  }

  const server = http.createServer((req, res) => {
    const method = (req.method || 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') {
      sendText(res, 405, 'Method Not Allowed', { Allow: 'GET, HEAD' });
      return;
    }

    let cleanUrl;
    try {
      cleanUrl = decodeURIComponent((req.url || '/').split('?')[0]);
    } catch (_) {
      sendText(res, 400, 'Bad Request');
      return;
    }

    if (cleanUrl.includes('\0')) {
      sendText(res, 400, 'Bad Request');
      return;
    }

    const relPath = cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\/+/, '');
    if (isPathBlocked(relPath)) {
      sendText(res, 403, 'Forbidden');
      return;
    }

    const fullPath = path.resolve(ROOT, relPath);
    if (fullPath !== ROOT && !fullPath.startsWith(ROOT + path.sep)) {
      sendText(res, 403, 'Forbidden');
      return;
    }

    const resolvedRel = path.relative(ROOT, fullPath);
    if (isPathBlocked(resolvedRel)) {
      sendText(res, 403, 'Forbidden');
      return;
    }

    let realPath;
    try {
      realPath = fs.realpathSync(fullPath);
    } catch (err) {
      if (err && (err.code === 'ENOENT' || err.code === 'ENOTDIR')) {
        sendText(res, 404, 'Not found');
      } else {
        sendText(res, 403, 'Forbidden');
      }
      return;
    }

    if (realPath !== ROOT_REAL && !realPath.startsWith(ROOT_REAL + path.sep)) {
      sendText(res, 403, 'Forbidden');
      return;
    }

    if (isPathBlocked(path.relative(ROOT_REAL, realPath))) {
      sendText(res, 403, 'Forbidden');
      return;
    }

    fs.stat(realPath, (err, stat) => {
      if (err || !stat.isFile()) {
        sendText(res, 404, 'Not found');
        return;
      }
      const ext = path.extname(realPath).toLowerCase();
      const headers = {
        ...SECURITY_HEADERS,
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Content-Length': stat.size,
        'Cache-Control': 'no-store'
      };
      if (method === 'HEAD') {
        res.writeHead(200, headers);
        res.end();
        return;
      }
      const stream = fs.createReadStream(realPath);
      stream.on('open', () => {
        res.writeHead(200, headers);
        stream.pipe(res);
      });
      stream.on('error', () => {
        if (!res.headersSent) {
          sendText(res, 500, 'Internal Server Error');
        } else {
          res.destroy();
        }
      });
      res.on('close', () => {
        if (!stream.destroyed) stream.destroy();
      });
    });
  });

  server.on('upgrade', (req, socket) => {
    const urlPath = (req.url || '').split('?')[0];
    const key = req.headers['sec-websocket-key'];
    const upgradeHdr = String(req.headers.upgrade || '').toLowerCase();
    if (urlPath !== '/ws' || upgradeHdr !== 'websocket' || typeof key !== 'string' || !key.trim()) {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }
    if (clients.size >= maxClients) {
      socket.write('HTTP/1.1 503 Service Unavailable\r\n\r\n');
      socket.destroy();
      return;
    }

    const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
    );

    const client = {
      id: 'p' + (nextClientId++),
      name: 'Explorer',
      room: null,
      x: 8.5, y: 32, z: 8.5, yaw: 0, dim: 'overworld',
      socket, closed: false, isAlive: true, buf: Buffer.alloc(0)
    };

    const cleanup = () => {
      if (client.closed) return;
      client.closed = true;
      clients.delete(client);
      leaveClientRoom(client);
    };
    client.cleanup = cleanup;
    clients.add(client);

    const rejectAndClose = (code = 1002) => {
      cleanup();
      try { socket.end(encodeCloseFrame(code)); } catch (_) {}
      socket.destroy();
    };

    socket.on('data', (chunk) => {
      client.isAlive = true;
      client.buf = Buffer.concat([client.buf, chunk]);
      if (client.buf.length > 131072) { rejectAndClose(1009); return; }
      while (client.buf.length >= 2) {
        const b0 = client.buf[0], b1 = client.buf[1];
        const opcode = b0 & 0x0f;
        const masked = (b1 & 0x80) !== 0;
        if (!masked) { rejectAndClose(1002); return; }

        let payloadLen = b1 & 0x7f;
        let offset = 2;
        if (payloadLen === 126) {
          if (client.buf.length < 4) return;
          payloadLen = client.buf.readUInt16BE(2);
          offset = 4;
        } else if (payloadLen === 127) {
          if (client.buf.length < 10) return;
          const high32 = client.buf.readUInt32BE(2);
          const low32 = client.buf.readUInt32BE(6);
          if (high32 !== 0 || low32 > 65536) { rejectAndClose(1009); return; }
          payloadLen = low32;
          offset = 10;
        }
        if (payloadLen > 65536) { rejectAndClose(1009); return; }

        const maskLen = 4;
        if (client.buf.length < offset + maskLen + payloadLen) return;
        const mask = client.buf.subarray(offset, offset + 4);
        const raw = Buffer.from(client.buf.subarray(offset + maskLen, offset + maskLen + payloadLen));
        client.buf = client.buf.subarray(offset + maskLen + payloadLen);
        for (let i = 0; i < raw.length; i++) raw[i] ^= mask[i & 3];

        if (opcode === 0x8) {
          cleanup();
          try { socket.end(encodeWsFrame(Buffer.alloc(0), 0x8)); } catch (_) {}
          return;
        }
        if (opcode === 0x9) {
          try { socket.write(encodeWsFrame(raw, 0xA)); } catch (_) {}
          continue;
        }
        if (opcode === 0xA) {
          client.isAlive = true;
          continue;
        }
        if (opcode === 0x1) {
          handleClientMsg(client, raw.toString('utf8'));
        }
      }
    });

    socket.on('close', cleanup);
    socket.on('error', cleanup);
  });

  const heartbeatTimer = setInterval(() => {
    for (const c of Array.from(clients)) {
      if (c.closed || !c.socket || c.socket.destroyed || !c.isAlive) {
        c.cleanup();
        try { c.socket.destroy(); } catch (_) {}
        continue;
      }
      c.isAlive = false;
      try {
        c.socket.write(encodeWsFrame(Buffer.alloc(0), 0x9));
      } catch (_) {
        c.cleanup();
        try { c.socket.destroy(); } catch (_) {}
      }
    }
  }, heartbeatIntervalMs);
  if (typeof heartbeatTimer.unref === 'function') heartbeatTimer.unref();

  server.on('close', () => {
    clearInterval(heartbeatTimer);
    for (const c of Array.from(clients)) {
      c.cleanup();
      try { c.socket.destroy(); } catch (_) {}
    }
    rooms.clear();
  });

  server._rooms = rooms;
  server._clients = clients;
  return server;
}

function startServer(options = {}) {
  const port = options.port !== undefined ? Number(options.port) : (Number(process.env.PORT) || 8765);
  const host = options.host || process.env.HOST || '127.0.0.1';
  const fallbackOnInUse = !!options.fallbackOnInUse;
  const server = createServer(options);

  return new Promise((resolve, reject) => {
    const onError = (err) => {
      if (fallbackOnInUse && err && err.code === 'EADDRINUSE') {
        server.listen(0, host);
      } else {
        reject(err);
      }
    };
    server.on('error', onError);
    server.once('listening', () => {
      server.removeListener('error', onError);
      const addr = server.address();
      const boundPort = typeof addr === 'object' && addr ? addr.port : port;
      resolve({
        server,
        port: boundPort,
        host,
        url: `http://${host === '0.0.0.0' ? 'localhost' : host}:${boundPort}/`,
        close: () => new Promise((resClose) => {
          for (const c of Array.from(server._clients || [])) {
            try { c.cleanup && c.cleanup(); } catch (_) {}
            try { c.socket && c.socket.destroy(); } catch (_) {}
          }
          server.close(() => resClose());
          if (typeof server.closeAllConnections === 'function') {
            server.closeAllConnections();
          }
        })
      });
    });
    server.listen(port, host);
  });
}

if (require.main === module) {
  startServer({
    port: Number(process.env.PORT) || 8765,
    host: process.env.HOST || '127.0.0.1',
    fallbackOnInUse: true
  }).then(({ port }) => {
    console.log(`LISTENING http://localhost:${port}/`);
  }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = {
  createServer,
  startServer,
  encodeWsFrame,
  isPathBlocked,
  SECURITY_HEADERS
};
