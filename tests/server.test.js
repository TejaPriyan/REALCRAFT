'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const net = require('node:net');
const crypto = require('node:crypto');

const { startServer, isPathBlocked } = require('../server.js');

function httpRequest(port, method, reqPath) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port, method, path: reqPath },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks).toString('utf8')
          });
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

function buildClientWsFrame(payloadBuf, { opcode = 0x1, masked = true, force64Bit = false, high32 = 0 } = {}) {
  const payload = Buffer.isBuffer(payloadBuf) ? payloadBuf : Buffer.from(payloadBuf || '', 'utf8');
  const len = payload.length;
  const maskBit = masked ? 0x80 : 0x00;
  let header;
  if (force64Bit) {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = maskBit | 127;
    header.writeUInt32BE(high32 >>> 0, 2);
    header.writeUInt32BE(len >>> 0, 6);
  } else if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = maskBit | len;
  } else {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = maskBit | 126;
    header.writeUInt16BE(len, 2);
  }
  if (!masked) return Buffer.concat([header, payload]);
  const mask = crypto.randomBytes(4);
  const out = Buffer.from(payload);
  for (let i = 0; i < out.length; i++) out[i] ^= mask[i & 3];
  return Buffer.concat([header, mask, out]);
}

function connectRawWs(port, wsPath = '/ws') {
  return new Promise((resolve, reject) => {
    const key = crypto.randomBytes(16).toString('base64');
    const expectedAccept = crypto
      .createHash('sha1')
      .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
      .digest('base64');

    const socket = net.createConnection({ host: '127.0.0.1', port }, () => {
      socket.write(
        `GET ${wsPath} HTTP/1.1\r\n` +
        `Host: 127.0.0.1:${port}\r\n` +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        `Sec-WebSocket-Key: ${key}\r\n` +
        'Sec-WebSocket-Version: 13\r\n\r\n'
      );
    });

    let handshakeDone = false;
    let buf = Buffer.alloc(0);
    const messages = [];
    const waiters = [];
    let closed = false;

    const flushFrames = () => {
      while (buf.length >= 2) {
        const opcode = buf[0] & 0x0f;
        let payloadLen = buf[1] & 0x7f;
        let offset = 2;
        if (payloadLen === 126) {
          if (buf.length < 4) return;
          payloadLen = buf.readUInt16BE(2);
          offset = 4;
        } else if (payloadLen === 127) {
          if (buf.length < 10) return;
          payloadLen = buf.readUInt32BE(6);
          offset = 10;
        }
        if (buf.length < offset + payloadLen) return;
        const body = buf.subarray(offset, offset + payloadLen);
        buf = buf.subarray(offset + payloadLen);
        if (opcode === 0x1) {
          const parsed = JSON.parse(body.toString('utf8'));
          if (waiters.length > 0) waiters.shift()(parsed);
          else messages.push(parsed);
        } else if (opcode === 0x9) {
          try { socket.write(buildClientWsFrame(body, { opcode: 0xA, masked: true })); } catch (_) {}
        }
      }
    };

    socket.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      if (!handshakeDone) {
        const idx = buf.indexOf('\r\n\r\n');
        if (idx === -1) return;
        const head = buf.subarray(0, idx).toString('utf8');
        buf = buf.subarray(idx + 4);
        handshakeDone = true;
        resolve({
          socket,
          head,
          expectedAccept,
          isClosed: () => closed,
          sendJson: (obj) => socket.write(buildClientWsFrame(JSON.stringify(obj))),
          sendRaw: (rawBuf) => socket.write(rawBuf),
          nextJson: (timeoutMs = 1500) => {
            if (messages.length > 0) return Promise.resolve(messages.shift());
            return new Promise((resMsg, rejMsg) => {
              const timer = setTimeout(() => {
                const i = waiters.indexOf(onMsg);
                if (i !== -1) waiters.splice(i, 1);
                rejMsg(new Error('Timed out waiting for WS JSON message'));
              }, timeoutMs);
              const onMsg = (m) => { clearTimeout(timer); resMsg(m); };
              waiters.push(onMsg);
            });
          },
          waitClose: (timeoutMs = 1500) => {
            if (closed) return Promise.resolve(true);
            return new Promise((resCl) => {
              const timer = setTimeout(() => resCl(false), timeoutMs);
              socket.once('close', () => { clearTimeout(timer); resCl(true); });
            });
          },
          close: () => { try { socket.destroy(); } catch (_) {} }
        });
        flushFrames();
      } else {
        flushFrames();
      }
    });

    socket.on('close', () => { closed = true; });
    socket.on('error', (err) => { if (!handshakeDone) reject(err); });
  });
}

test('HTTP server security, headers, methods & path blocking', async (t) => {
  const srv = await startServer({ port: 0, host: '127.0.0.1', heartbeatIntervalMs: 60000 });
  t.after(async () => { await srv.close(); });

  await t.test('serves index.html with security headers on GET /', async () => {
    const res = await httpRequest(srv.port, 'GET', '/');
    assert.equal(res.status, 200);
    assert.match(res.headers['content-type'], /text\/html/);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['referrer-policy'], 'strict-origin-when-cross-origin');
    assert.equal(res.headers['x-frame-options'], 'SAMEORIGIN');
    assert.match(res.body, /REALCRAFT/);
  });

  await t.test('supports HEAD with empty body and security headers', async () => {
    const res = await httpRequest(srv.port, 'HEAD', '/play.html');
    assert.equal(res.status, 200);
    assert.equal(res.body, '');
    assert.ok(Number(res.headers['content-length']) > 0);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
  });

  await t.test('rejects non-GET/HEAD HTTP methods with 405', async () => {
    for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) {
      const res = await httpRequest(srv.port, method, '/index.html');
      assert.equal(res.status, 405, `Expected 405 for ${method}`);
      assert.equal(res.headers.allow, 'GET, HEAD');
      assert.equal(res.headers['x-content-type-options'], 'nosniff');
    }
  });

  await t.test('blocks dotfiles, server/test/script files, and traversal attempts with 403', async () => {
    const blockedUrls = [
      '/.git/config',
      '/.env',
      '/.gitignore',
      '/.github/workflows/ci.yml',
      '/server.js',
      '/package.json',
      '/tests/server.test.js',
      '/scripts/syntax-check.js',
      '/node_modules/pkg/index.js',
      '/js/../server.js',
      '/%2e%2e/server.js',
      '/../package.json'
    ];
    for (const u of blockedUrls) {
      const res = await httpRequest(srv.port, 'GET', u);
      assert.equal(res.status, 403, `Expected 403 for ${u}, got ${res.status}`);
    }
    assert.equal(isPathBlocked('.env'), true);
    assert.equal(isPathBlocked('js/world.js'), false);
  });

  await t.test('returns 404 for missing public files and 400 for invalid encoding', async () => {
    const missing = await httpRequest(srv.port, 'GET', '/js/does-not-exist.js');
    assert.equal(missing.status, 404);
    const bad = await httpRequest(srv.port, 'GET', '/%E0%A4%A');
    assert.equal(bad.status, 400);
  });
});

test('WebSocket /ws handshake, room seed sync, payload bounds & RFC 6455 frame rejection', async (t) => {
  const srv = await startServer({ port: 0, host: '127.0.0.1', heartbeatIntervalMs: 60000 });
  t.after(async () => { await srv.close(); });

  await t.test('valid handshake, host seed sync in welcome, and block bounds filtering', async () => {
    const host = await connectRawWs(srv.port);
    const peer = await connectRawWs(srv.port);
    t.after(() => { host.close(); peer.close(); });

    assert.match(host.head, /^HTTP\/1\.1 101 Switching Protocols/);
    assert.ok(host.head.includes(`Sec-WebSocket-Accept: ${host.expectedAccept}`));

    host.sendJson({ type: 'join', room: 'SYNC99', name: 'HostA', seed: 7777 });
    const wHost = await host.nextJson();
    assert.equal(wHost.type, 'welcome');
    assert.equal(wHost.room, 'SYNC99');
    assert.equal(wHost.seed, 7777);
    assert.equal(wHost.count, 1);

    peer.sendJson({ type: 'join', room: 'SYNC99', name: 'PeerB', seed: 1234 });
    const wPeer = await peer.nextJson();
    assert.equal(wPeer.type, 'welcome');
    assert.equal(wPeer.room, 'SYNC99');
    assert.equal(wPeer.seed, 7777, 'Peer must receive room host seed');
    assert.equal(wPeer.count, 2);
    assert.equal(wPeer.peers.length, 1);

    const pJoin = await host.nextJson();
    assert.equal(pJoin.type, 'peer_join');
    assert.equal(pJoin.name, 'PeerB');

    /* Send invalid out-of-bounds blocks first, followed by a valid block:
       Peer must ONLY receive the valid block! */
    host.sendJson({ type: 'block', x: 5, y: 0, z: 5, blockId: 4, dim: 'overworld' });
    host.sendJson({ type: 'block', x: 5, y: 64, z: 5, blockId: 4, dim: 'overworld' });
    host.sendJson({ type: 'block', x: 5, y: 20, z: 5, blockId: 999, dim: 'overworld' });
    host.sendJson({ type: 'block', x: 'NaN', y: 20, z: 5, blockId: 4, dim: 'overworld' });
    host.sendJson({ type: 'pos', x: null, y: 'bad', z: 5, yaw: 0, dim: 'overworld' });
    host.sendJson({ type: 'block', x: 12, y: 28, z: -7, blockId: 6, dim: 'overworld' });

    const relayed = await peer.nextJson();
    assert.equal(relayed.type, 'block');
    assert.equal(relayed.x, 12);
    assert.equal(relayed.y, 28);
    assert.equal(relayed.z, -7);
    assert.equal(relayed.blockId, 6);
  });

  await t.test('rejects unmasked client frames per RFC 6455', async () => {
    const cli = await connectRawWs(srv.port);
    t.after(() => cli.close());
    cli.sendRaw(buildClientWsFrame('{"type":"join","room":"BAD"}', { masked: false }));
    const didClose = await cli.waitClose(1000);
    assert.equal(didClose, true, 'Server must close socket on unmasked client frame');
  });

  await t.test('rejects 64-bit length frames with non-zero high 32 bits', async () => {
    const cli = await connectRawWs(srv.port);
    t.after(() => cli.close());
    cli.sendRaw(buildClientWsFrame('hello', { masked: true, force64Bit: true, high32: 1 }));
    const didClose = await cli.waitClose(1000);
    assert.equal(didClose, true, 'Server must reject 64-bit frame with high32 !== 0');
  });
});

test('WebSocket heartbeat terminates unresponsive sockets', async (t) => {
  const srv = await startServer({ port: 0, host: '127.0.0.1', heartbeatIntervalMs: 70 });
  t.after(async () => { await srv.close(); });

  const key = crypto.randomBytes(16).toString('base64');
  const closedPromise = new Promise((resolve) => {
    const sock = net.createConnection({ host: '127.0.0.1', port: srv.port }, () => {
      sock.write(
        'GET /ws HTTP/1.1\r\n' +
        `Host: 127.0.0.1:${srv.port}\r\n` +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        `Sec-WebSocket-Key: ${key}\r\n` +
        'Sec-WebSocket-Version: 13\r\n\r\n'
      );
    });
    /* Intentionally ignore server ping frames so heartbeat detects dead socket */
    sock.resume();
    sock.on('close', () => resolve(true));
  });

  const closed = await Promise.race([
    closedPromise,
    new Promise((r) => setTimeout(() => r(false), 1200))
  ]);
  assert.equal(closed, true, 'Unresponsive WS client should be terminated by heartbeat');
  assert.equal(srv.server._clients.size, 0);
});
