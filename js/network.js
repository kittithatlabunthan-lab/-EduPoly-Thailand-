// PeerJS WebRTC Online Multiplayer Manager (Zero-Backend! Works directly on GitHub Pages HTTPS)
// Host creates a 4-digit room code -> peer ID: "edupoly-th-v1-XXXX"
// Students open the GitHub Pages link on their smartphones, enter the 4-digit code (or scan QR), and play live!

const PEER_PREFIX = 'edupoly-th-v1-';

export class OnlineManager {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.peer = null;
    this.role = null; // 'host' | 'client'
    this.roomCode = null;
    this.clientId = this.getOrCreateClientId();
    this.connections = new Map(); // host: clientId -> DataConnection
    this.hostConn = null; // client: DataConnection to host
    this.lobbyPlayers = []; // [{ id, name, avatar, isHost, isBot, connected }]
    this.lobbySettings = {
      gradeLevel: 'all',
      maxRounds: 15,
      quizTimerSec: 25
    };
    this.gameStarted = false;
  }

  getOrCreateClientId() {
    let cid = sessionStorage.getItem('edupoly_client_id');
    if (!cid) {
      cid = 'u_' + Math.random().toString(36).slice(2, 10);
      sessionStorage.setItem('edupoly_client_id', cid);
    }
    return cid;
  }

  isPeerAvailable() {
    return typeof window.Peer !== 'undefined';
  }

  generateRoomCode() {
    return String(1000 + Math.floor(Math.random() * 9000));
  }

  cleanup() {
    try {
      for (const conn of this.connections.values()) {
        try { conn.close(); } catch (_) {}
      }
      this.connections.clear();
      if (this.hostConn) {
        try { this.hostConn.close(); } catch (_) {}
        this.hostConn = null;
      }
      if (this.peer) {
        try { this.peer.destroy(); } catch (_) {}
        this.peer = null;
      }
    } catch (_) {}
    this.role = null;
    this.roomCode = null;
    this.lobbyPlayers = [];
    this.gameStarted = false;
  }

  // ---- HOST: Create Online Room ----
  createRoom(hostProfile, settings = {}) {
    return new Promise((resolve, reject) => {
      if (!this.isPeerAvailable()) {
        reject(new Error('ไม่สามารถโหลดระบบเชื่อมต่อออนไลน์ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วรีเฟรชหน้าเว็บ'));
        return;
      }
      this.cleanup();
      this.role = 'host';
      this.roomCode = this.generateRoomCode();
      this.lobbySettings = {
        gradeLevel: settings.gradeLevel || 'all',
        maxRounds: settings.maxRounds ?? 15,
        quizTimerSec: settings.quizTimerSec ?? 25
      };
      this.lobbyPlayers = [
        {
          id: this.clientId,
          name: hostProfile.name || 'หัวหน้าห้อง',
          avatar: hostProfile.avatar || 'lion',
          isHost: true,
          isBot: false,
          connected: true
        }
      ];

      const peerId = PEER_PREFIX + this.roomCode;
      const peer = new window.Peer(peerId, {
        debug: 0,
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' }
          ]
        }
      });
      this.peer = peer;

      let settled = false;
      const timeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.cleanup();
          reject(new Error('เชื่อมต่อเซิร์ฟเวอร์ห้องออนไลน์ไม่ทันเวลา กรุณาลองใหม่'));
        }
      }, 12000);

      peer.on('open', () => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        this.cb.onLobbyUpdate?.(this.getLobbySnapshot());
        resolve(this.roomCode);
      });

      peer.on('connection', (conn) => {
        this.setupHostConnection(conn);
      });

      peer.on('error', (err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          this.cleanup();
          reject(new Error(err?.message || 'สร้างห้องออนไลน์ไม่สำเร็จ'));
        } else {
          this.cb.onError?.('การเชื่อมต่อห้องออนไลน์ขัดข้อง: ' + (err?.type || 'error'));
        }
      });
    });
  }

  setupHostConnection(conn) {
    conn.on('data', (msg) => {
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'JOIN') {
        const { clientId, name, avatar } = msg;
        if (!clientId) return;

        // Check reconnect
        const existing = this.lobbyPlayers.find(p => p.id === clientId);
        if (existing) {
          existing.connected = true;
          existing.name = name || existing.name;
          existing.avatar = avatar || existing.avatar;
          this.connections.set(clientId, conn);
          conn.send({ type: 'JOIN_OK', roomCode: this.roomCode, clientId });
          this.broadcastLobby();
          if (this.gameStarted && this.cb.getLatestState) {
            conn.send({ type: 'STATE_SYNC', state: this.cb.getLatestState() });
          }
          return;
        }

        if (this.gameStarted) {
          conn.send({ type: 'JOIN_ERR', reason: 'เกมในห้องนี้เริ่มไปแล้ว!' });
          return;
        }
        if (this.lobbyPlayers.length >= 6) {
          conn.send({ type: 'JOIN_ERR', reason: 'ห้องเต็มแล้ว (สูงสุด 6 คน)' });
          return;
        }

        // Ensure unique display name
        let cleanName = (name || 'ผู้เล่น').trim().slice(0, 16);
        const dup = this.lobbyPlayers.some(p => p.name.toLowerCase() === cleanName.toLowerCase());
        if (dup) {
          cleanName = `${cleanName} ${this.lobbyPlayers.length + 1}`;
        }

        this.lobbyPlayers.push({
          id: clientId,
          name: cleanName,
          avatar: avatar || 'rabbit',
          isHost: false,
          isBot: false,
          connected: true
        });
        this.connections.set(clientId, conn);
        conn.send({ type: 'JOIN_OK', roomCode: this.roomCode, clientId, assignedName: cleanName });
        this.broadcastLobby();
      } else if (msg.type === 'ACTION') {
        this.cb.onRemoteAction?.(msg.clientId, msg.action, msg.payload);
      } else if (msg.type === 'REACTION') {
        this.broadcast({ type: 'REACTION', fromName: msg.fromName, emoji: msg.emoji });
        this.cb.onReaction?.(msg.fromName, msg.emoji);
      }
    });

    conn.on('close', () => {
      for (const [cid, c] of this.connections.entries()) {
        if (c === conn) {
          this.connections.delete(cid);
          const p = this.lobbyPlayers.find(pl => pl.id === cid);
          if (p) {
            if (!this.gameStarted) {
              this.lobbyPlayers = this.lobbyPlayers.filter(pl => pl.id !== cid);
            } else {
              p.connected = false;
            }
          }
          this.broadcastLobby();
          break;
        }
      }
    });
  }

  hostAddBot(botName, avatar) {
    if (this.role !== 'host' || this.lobbyPlayers.length >= 6) return;
    const id = 'bot_' + Math.random().toString(36).slice(2, 7);
    this.lobbyPlayers.push({
      id,
      name: botName,
      avatar,
      isHost: false,
      isBot: true,
      connected: true
    });
    this.broadcastLobby();
  }

  hostRemovePlayer(playerId) {
    if (this.role !== 'host' || playerId === this.clientId) return;
    const conn = this.connections.get(playerId);
    if (conn) {
      try {
        conn.send({ type: 'KICKED' });
        conn.close();
      } catch (_) {}
      this.connections.delete(playerId);
    }
    this.lobbyPlayers = this.lobbyPlayers.filter(p => p.id !== playerId);
    this.broadcastLobby();
  }

  hostUpdateSettings(partial) {
    if (this.role !== 'host') return;
    this.lobbySettings = { ...this.lobbySettings, ...partial };
    this.broadcastLobby();
  }

  getLobbySnapshot() {
    return {
      roomCode: this.roomCode,
      role: this.role,
      players: this.lobbyPlayers,
      settings: this.lobbySettings
    };
  }

  broadcast(msg) {
    for (const conn of this.connections.values()) {
      if (conn && conn.open) {
        try { conn.send(msg); } catch (_) {}
      }
    }
  }

  broadcastLobby() {
    const snap = this.getLobbySnapshot();
    this.broadcast({ type: 'LOBBY_UPDATE', lobby: snap });
    this.cb.onLobbyUpdate?.(snap);
  }

  broadcastState(state) {
    this.gameStarted = true;
    this.broadcast({ type: 'STATE_SYNC', state });
  }

  // ---- CLIENT: Join Online Room ----
  joinRoom(code, profile) {
    return new Promise((resolve, reject) => {
      if (!this.isPeerAvailable()) {
        reject(new Error('ไม่สามารถโหลดระบบเชื่อมต่อออนไลน์ได้ กรุณาตรวจสอบอินเทอร์เน็ต'));
        return;
      }
      const cleanCode = String(code || '').replace(/\D/g, '').slice(0, 6);
      if (cleanCode.length < 4) {
        reject(new Error('กรุณากรอกรหัสห้อง 4 หลักให้ถูกต้อง'));
        return;
      }

      this.cleanup();
      this.role = 'client';
      this.roomCode = cleanCode;

      const peer = new window.Peer(undefined, {
        debug: 0,
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' }
          ]
        }
      });
      this.peer = peer;

      let settled = false;
      const timeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.cleanup();
          reject(new Error('ไม่พบห้องหมายเลข ' + cleanCode + ' หรือหัวหน้าห้องปิดหน้าจอไปแล้ว'));
        }
      }, 12000);

      peer.on('open', () => {
        const conn = peer.connect(PEER_PREFIX + cleanCode, { reliable: true });
        this.hostConn = conn;

        conn.on('open', () => {
          conn.send({
            type: 'JOIN',
            clientId: this.clientId,
            name: profile.name || 'ผู้เล่น',
            avatar: profile.avatar || 'rabbit'
          });
        });

        conn.on('data', (msg) => {
          if (!msg || typeof msg !== 'object') return;
          if (msg.type === 'JOIN_OK') {
            if (!settled) {
              settled = true;
              clearTimeout(timeout);
              resolve(msg);
            }
          } else if (msg.type === 'JOIN_ERR') {
            if (!settled) {
              settled = true;
              clearTimeout(timeout);
              this.cleanup();
              reject(new Error(msg.reason || 'เข้าห้องไม่สำเร็จ'));
            }
          } else if (msg.type === 'LOBBY_UPDATE') {
            this.lobbyPlayers = msg.lobby.players || [];
            this.lobbySettings = msg.lobby.settings || this.lobbySettings;
            this.cb.onLobbyUpdate?.({ ...msg.lobby, role: 'client' });
          } else if (msg.type === 'STATE_SYNC') {
            this.gameStarted = true;
            this.cb.onRemoteState?.(msg.state);
          } else if (msg.type === 'REACTION') {
            this.cb.onReaction?.(msg.fromName, msg.emoji);
          } else if (msg.type === 'KICKED') {
            this.cleanup();
            this.cb.onDisconnected?.('คุณถูกนำออกจากห้องโดยหัวหน้าห้อง');
          }
        });

        conn.on('close', () => {
          if (!settled) {
            settled = true;
            clearTimeout(timeout);
            reject(new Error('ไม่สามารถเชื่อมต่อกับห้องหมายเลข ' + cleanCode));
          } else {
            this.cb.onDisconnected?.('การเชื่อมต่อกับหัวหน้าห้องขาดหาย');
          }
        });

        conn.on('error', () => {
          if (!settled) {
            settled = true;
            clearTimeout(timeout);
            this.cleanup();
            reject(new Error('ไม่พบห้องหมายเลข ' + cleanCode));
          }
        });
      });

      peer.on('error', (err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          this.cleanup();
          const msg = err?.type === 'peer-unavailable'
            ? `ไม่พบห้องหมายเลข ${cleanCode} กรุณาตรวจสอบรหัสห้อง`
            : 'เชื่อมต่อออนไลน์ไม่สำเร็จ กรุณาลองใหม่';
          reject(new Error(msg));
        }
      });
    });
  }

  sendAction(action, payload = {}) {
    if (this.role === 'client' && this.hostConn && this.hostConn.open) {
      this.hostConn.send({
        type: 'ACTION',
        clientId: this.clientId,
        action,
        payload
      });
    }
  }

  sendReaction(fromName, emoji) {
    if (this.role === 'host') {
      this.broadcast({ type: 'REACTION', fromName, emoji });
      this.cb.onReaction?.(fromName, emoji);
    } else if (this.role === 'client' && this.hostConn && this.hostConn.open) {
      this.hostConn.send({ type: 'REACTION', fromName, emoji });
    }
  }
}
