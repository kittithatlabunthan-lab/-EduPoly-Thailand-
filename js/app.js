// Main Application Controller for เกมเศรษฐีอัจฉริยะ (EduPoly Thailand)
import { AVATARS } from './data/board.js';
import { GameEngine } from './engine.js';
import { OnlineManager } from './network.js';
import { downloadQRPoster, renderQRCode } from './qrcode.js';
import { sound } from './sound.js';
import {
  clearAllStats,
  exportStatsJSON,
  importStatsJSON,
  loadProfile,
  recordGameResult,
  saveProfile
} from './storage.js';
import {
  buildBoardDOM,
  closeModal,
  getAvatarEmoji,
  openModal,
  renderAvatarPicker,
  renderGameState,
  renderReactionButtons,
  renderStatsModal,
  renderTileInspector,
  showToast,
  spawnFloatingReaction,
  switchScreen
} from './ui.js';

const BOT_NAMES = ['น้องบอทคณิต', 'น้องบอทวิทย์', 'น้องบอทอิงลิช', 'น้องบอทไทย', 'น้องบอทสังคม'];

class App {
  constructor() {
    this.profile = loadProfile();
    this.mode = 'local'; // 'local' | 'online'
    this.localPlayers = [];
    this.latestState = null;
    this.recordedMatchIds = new Set();
    this.quizTimerInterval = null;
    this.lastQuizStartedAt = null;
    this.lastDiceKey = '';

    this.engine = new GameEngine((state) => this.handleEngineState(state));
    this.online = new OnlineManager({
      onLobbyUpdate: (lobby) => this.renderOnlineLobby(lobby),
      onRemoteAction: (clientId, action, payload) => {
        if (this.online.role === 'host') {
          this.engine.handleAction(clientId, action, payload);
        }
      },
      onRemoteState: (state) => this.applyRenderedState(state),
      onReaction: (fromName, emoji) => {
        sound.click();
        spawnFloatingReaction(fromName, emoji);
      },
      getLatestState: () => this.engine.getState(),
      onDisconnected: (reason) => {
        showToast(reason || 'หลุดการเชื่อมต่อจากห้อง');
        this.exitToHome();
      },
      onError: (msg) => showToast(msg)
    });

    this.init();
  }

  init() {
    // Load saved profile into inputs
    const nameInput = document.getElementById('input-player-name');
    nameInput.value = this.profile.name || '';
    nameInput.addEventListener('input', () => {
      this.profile.name = nameInput.value.trim();
      saveProfile(this.profile);
    });

    renderAvatarPicker(
      document.getElementById('home-avatar-picker'),
      this.profile.avatar || 'lion',
      (avatarId) => {
        sound.click();
        this.profile.avatar = avatarId;
        saveProfile(this.profile);
      }
    );

    // Build static board DOM & reactions once
    buildBoardDOM((tileId) => {
      sound.click();
      renderTileInspector(tileId, this.latestState);
    });

    renderReactionButtons((emoji) => {
      const myName = this.getMyDisplayName();
      if (this.mode === 'online') {
        this.online.sendReaction(myName, emoji);
      } else {
        sound.click();
        spawnFloatingReaction(myName, emoji);
      }
    });

    this.bindEvents();
    this.updateMuteButtons();
    this.checkUrlInviteRoom();
  }

  getMyDisplayName() {
    const inputVal = document.getElementById('input-player-name').value.trim();
    return inputVal || this.profile.name || 'ผู้เล่น 1';
  }

  ensurePlayerName() {
    const nameInput = document.getElementById('input-player-name');
    let name = nameInput.value.trim();
    if (!name) {
      name = 'นักเรียน ' + (10 + Math.floor(Math.random() * 89));
      nameInput.value = name;
    }
    this.profile.name = name;
    saveProfile(this.profile);
    return name;
  }

  checkUrlInviteRoom() {
    const params = new URLSearchParams(window.location.search);
    const room = params.get('room');
    if (room) {
      const clean = room.replace(/\D/g, '').slice(0, 4);
      if (clean.length === 4) {
        document.getElementById('input-room-code').value = clean;
        const banner = document.getElementById('scan-invite-banner');
        document.getElementById('scan-invite-title').textContent = `สแกนเข้าห้อง ${clean} สำเร็จ!`;
        const quickBtn = document.getElementById('btn-quick-join-room');
        quickBtn.textContent = `🚀 เข้าห้อง ${clean} เลย!`;
        banner.classList.remove('hidden');
        document.getElementById('input-player-name').focus();
        showToast(`📱 ยินดีต้อนรับสู่ห้อง ${clean} ตั้งชื่อแล้วกดเข้าห้องได้เลย!`, 4200);
      }
    }
  }

  bindEvents() {
    // Home buttons
    document.getElementById('btn-create-online').addEventListener('click', () => this.startCreateOnlineRoom());
    document.getElementById('btn-join-online').addEventListener('click', () => this.startJoinOnlineRoom());
    document.getElementById('btn-quick-join-room').addEventListener('click', () => this.startJoinOnlineRoom());
    document.getElementById('input-room-code').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.startJoinOnlineRoom();
    });
    document.getElementById('btn-open-local').addEventListener('click', () => this.openLocalLobby());

    // QR Entrance Portal
    document.getElementById('btn-open-qr-portal').addEventListener('click', () => this.openQRPortal());
    document.getElementById('input-portal-url').addEventListener('input', () => this.refreshQRPortal());
    document.getElementById('input-portal-room').addEventListener('input', () => this.refreshQRPortal());
    document.getElementById('btn-portal-download').addEventListener('click', () => {
      const { url, room } = this.getPortalQRData();
      downloadQRPoster({ url, roomCode: room });
      showToast('💾 ดาวน์โหลดโปสเตอร์ QR Code เรียบร้อย!');
    });
    document.getElementById('btn-portal-copy').addEventListener('click', () => {
      const { url } = this.getPortalQRData();
      navigator.clipboard?.writeText(url).then(
        () => showToast('🔗 คัดลอกลิงก์ทางเข้าเกมแล้ว!'),
        () => showToast('ลิงก์ทางเข้า: ' + url, 4000)
      );
    });

    // Stats & Rules
    const openStats = () => {
      sound.click();
      renderStatsModal();
      openModal('modal-stats');
    };
    document.getElementById('btn-open-stats').addEventListener('click', openStats);
    document.getElementById('btn-game-stats').addEventListener('click', openStats);
    document.getElementById('btn-gameover-stats').addEventListener('click', () => {
      closeModal('modal-gameover');
      openStats();
    });

    document.getElementById('btn-open-rules').addEventListener('click', () => {
      sound.click();
      openModal('modal-rules');
    });

    // Mute toggles
    const toggleMute = () => {
      sound.toggleMute();
      this.updateMuteButtons();
    };
    document.getElementById('btn-home-mute').addEventListener('click', toggleMute);
    document.getElementById('btn-game-mute').addEventListener('click', toggleMute);

    // Lobby controls
    document.getElementById('btn-lobby-back').addEventListener('click', () => this.exitToHome());
    document.getElementById('btn-add-human').addEventListener('click', () => this.addLocalPlayer(false));
    document.getElementById('btn-add-bot').addEventListener('click', () => this.addBotPlayer());
    document.getElementById('btn-start-game').addEventListener('click', () => this.startGameFromLobby());

    // Settings change sync (for online host)
    ['select-grade', 'select-rounds', 'select-timer'].forEach(id => {
      document.getElementById(id).addEventListener('change', () => {
        if (this.mode === 'online' && this.online.role === 'host') {
          this.online.hostUpdateSettings(this.readLobbySettings());
        }
      });
    });

    // Share buttons
    const enlargeRoomQR = () => {
      sound.click();
      this.openQRPortal(this.online.roomCode || '');
    };
    document.getElementById('lobby-qr-box').addEventListener('click', enlargeRoomQR);
    document.getElementById('btn-enlarge-room-qr').addEventListener('click', enlargeRoomQR);
    document.getElementById('btn-download-room-qr').addEventListener('click', () => {
      const code = this.online.roomCode || '';
      downloadQRPoster({ url: this.getInviteLink(code), roomCode: code });
      showToast('💾 ดาวน์โหลดรูป QR Code ห้อง ' + code + ' แล้ว!');
    });
    document.getElementById('btn-copy-link').addEventListener('click', () => {
      const link = this.getInviteLink(this.online.roomCode);
      navigator.clipboard?.writeText(link).then(
        () => showToast('🔗 คัดลอกลิงก์ชวนเพื่อนแล้ว! ส่งให้เพื่อนในแชทได้เลย'),
        () => showToast('ลิงก์ห้อง: ' + link, 4000)
      );
    });
    document.getElementById('btn-copy-code').addEventListener('click', () => {
      navigator.clipboard?.writeText(this.online.roomCode || '').then(
        () => showToast(`📋 คัดลอกรหัสห้อง ${this.online.roomCode} แล้ว!`),
        () => showToast(`รหัสห้อง: ${this.online.roomCode}`)
      );
    });

    // Game action buttons
    document.getElementById('btn-roll-dice').addEventListener('click', () => this.dispatchAction('ROLL_DICE'));
    document.getElementById('btn-jail-quiz').addEventListener('click', () => this.dispatchAction('JAIL_QUIZ'));
    document.getElementById('btn-jail-bail').addEventListener('click', () => this.dispatchAction('PAY_BAIL'));

    document.getElementById('btn-game-end').addEventListener('click', () => {
      if (this.mode === 'online' && this.online.role !== 'host') {
        showToast('เฉพาะหัวหน้าห้องเท่านั้นที่กดจบเกมได้');
        return;
      }
      if (confirm('ต้องการจบเกมตอนนี้และสรุปผู้ชนะจากทรัพย์สินรวมหรือไม่?')) {
        this.engine.forceEndGame();
      }
    });

    document.getElementById('btn-game-exit').addEventListener('click', () => {
      if (confirm('ออกจากเกมปัจจุบันกลับหน้าหลักหรือไม่?')) {
        this.exitToHome();
      }
    });

    document.getElementById('btn-gameover-home').addEventListener('click', () => {
      closeModal('modal-gameover');
      this.exitToHome();
    });

    // Modal closers
    document.querySelectorAll('[data-close]').forEach(el => {
      el.addEventListener('click', () => closeModal(el.dataset.close));
    });

    // Stats tabs
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById('stats-tab-' + btn.dataset.tab).classList.add('active');
      });
    });

    // Export / Import / Clear Stats
    document.getElementById('btn-export-stats').addEventListener('click', () => {
      const json = exportStatsJSON();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `edupoly-stats-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('📤 ส่งออกไฟล์สถิติเรียบร้อย!');
    });

    document.getElementById('input-import-stats').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          importStatsJSON(reader.result);
          renderStatsModal();
          showToast('📥 นำเข้าและรวมสถิติเรียบร้อยแล้ว!');
        } catch (err) {
          showToast('❌ ' + err.message);
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    document.getElementById('btn-clear-stats').addEventListener('click', () => {
      if (confirm('ต้องการล้างสถิติการชนะและประวัติการเล่นทั้งหมดในเครื่องนี้หรือไม่?')) {
        clearAllStats();
        renderStatsModal();
        showToast('🗑️ ล้างสถิติเรียบร้อย');
      }
    });
  }

  updateMuteButtons() {
    const icon = sound.muted ? '🔇' : '🔊';
    document.getElementById('btn-home-mute').textContent = icon;
    document.getElementById('btn-game-mute').textContent = icon;
  }

  readLobbySettings() {
    return {
      gradeLevel: document.getElementById('select-grade').value,
      maxRounds: Number(document.getElementById('select-rounds').value),
      quizTimerSec: Number(document.getElementById('select-timer').value)
    };
  }

  getBaseGameUrl() {
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    return url.toString();
  }

  getInviteLink(roomCode) {
    const url = new URL(this.getBaseGameUrl());
    if (roomCode) url.searchParams.set('room', roomCode);
    return url.toString();
  }

  openQRPortal(prefillRoom = '') {
    sound.click();
    const urlInput = document.getElementById('input-portal-url');
    const roomInput = document.getElementById('input-portal-room');
    if (!urlInput.value.trim()) {
      urlInput.value = this.getBaseGameUrl();
    }
    roomInput.value = prefillRoom ? String(prefillRoom).replace(/\D/g, '').slice(0, 4) : '';
    this.refreshQRPortal();
    openModal('modal-qr-portal');
  }

  getPortalQRData() {
    const baseRaw = document.getElementById('input-portal-url').value.trim() || this.getBaseGameUrl();
    const room = document.getElementById('input-portal-room').value.replace(/\D/g, '').slice(0, 4);
    try {
      const u = new URL(baseRaw);
      if (room.length === 4) u.searchParams.set('room', room);
      else u.searchParams.delete('room');
      return { url: u.toString(), room: room.length === 4 ? room : '' };
    } catch (_) {
      return { url: baseRaw, room: room.length === 4 ? room : '' };
    }
  }

  refreshQRPortal() {
    const { url, room } = this.getPortalQRData();
    renderQRCode(document.getElementById('portal-qr-canvas'), url, { size: 220 });
    document.getElementById('portal-url-preview').textContent = url;

    const badge = document.getElementById('portal-room-badge');
    if (room) {
      badge.textContent = `รหัสห้อง: ${room}`;
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }

    const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(url) || url.startsWith('file:');
    document.getElementById('portal-localhost-note').classList.toggle('hidden', !isLocal);

    // Keep "Open full-screen poster page" link synced with current URL + room
    const posterLink = document.getElementById('btn-portal-poster-page');
    const qrPageUrl = new URL('qr.html', window.location.href);
    qrPageUrl.searchParams.set('url', document.getElementById('input-portal-url').value.trim() || this.getBaseGameUrl());
    if (room) qrPageUrl.searchParams.set('room', room);
    posterLink.href = qrPageUrl.toString();
  }

  // ==================== LOCAL LOBBY ====================
  openLocalLobby() {
    sound.click();
    const myName = this.ensurePlayerName();
    this.mode = 'local';
    this.online.cleanup();

    const secondAvatar = AVATARS.find(a => a.id !== this.profile.avatar)?.id || 'rabbit';
    this.localPlayers = [
      { id: 'local_1', name: myName, avatar: this.profile.avatar || 'lion', isBot: false },
      { id: 'local_2', name: 'น้องบอทคณิต', avatar: secondAvatar, isBot: true }
    ];

    document.getElementById('lobby-title').textContent = '👥 ตั้งค่าเกม (เครื่องเดียวกัน / บอท)';
    document.getElementById('online-share-card').classList.add('hidden');
    document.getElementById('lobby-add-controls').classList.remove('hidden');
    document.getElementById('btn-add-human').classList.remove('hidden');
    document.getElementById('btn-add-bot').classList.remove('hidden');
    document.getElementById('btn-start-game').classList.remove('hidden');
    document.getElementById('lobby-wait-msg').classList.add('hidden');
    this.setSettingsDisabled(false);

    this.renderLocalLobbyPlayers();
    switchScreen('screen-lobby');
  }

  addLocalPlayer(isBot = false) {
    if (this.localPlayers.length >= 6) {
      showToast('เพิ่มผู้เล่นได้สูงสุด 6 คน');
      return;
    }
    sound.click();
    const usedAvatars = new Set(this.localPlayers.map(p => p.avatar));
    const nextAvatar = AVATARS.find(a => !usedAvatars.has(a.id))?.id || AVATARS[this.localPlayers.length % AVATARS.length].id;
    const idx = this.localPlayers.length + 1;
    const botIdx = this.localPlayers.filter(p => p.isBot).length;

    this.localPlayers.push({
      id: `local_${Date.now()}_${idx}`,
      name: isBot ? BOT_NAMES[botIdx % BOT_NAMES.length] : `ผู้เล่น ${idx}`,
      avatar: nextAvatar,
      isBot
    });
    this.renderLocalLobbyPlayers();
  }

  addBotPlayer() {
    if (this.mode === 'local') {
      this.addLocalPlayer(true);
    } else if (this.mode === 'online' && this.online.role === 'host') {
      if (this.online.lobbyPlayers.length >= 6) {
        showToast('ห้องเต็มแล้ว (สูงสุด 6 คน)');
        return;
      }
      sound.click();
      const usedAvatars = new Set(this.online.lobbyPlayers.map(p => p.avatar));
      const nextAvatar = AVATARS.find(a => !usedAvatars.has(a.id))?.id || 'robot';
      const botCount = this.online.lobbyPlayers.filter(p => p.isBot).length;
      this.online.hostAddBot(BOT_NAMES[botCount % BOT_NAMES.length], nextAvatar);
    }
  }

  renderLocalLobbyPlayers() {
    const list = document.getElementById('lobby-players-list');
    document.getElementById('lobby-player-count').textContent = this.localPlayers.length;
    list.innerHTML = '';

    this.localPlayers.forEach((p, idx) => {
      const row = document.createElement('div');
      row.className = 'player-setup-row';
      row.innerHTML = `
        <button type="button" class="player-setup-avatar" title="แตะเปลี่ยนตัวละคร">${getAvatarEmoji(p.avatar)}</button>
        <div class="player-setup-name">
          <input type="text" maxlength="16" value="${p.name}" />
        </div>
        <span class="player-tag ${p.isBot ? 'bot' : ''}">${p.isBot ? '🤖 บอท' : '👤 คน'}</span>
        ${this.localPlayers.length > 2 ? `<button type="button" class="btn-remove-player" title="ลบ">✕</button>` : ''}
      `;

      row.querySelector('.player-setup-avatar').addEventListener('click', () => {
        sound.click();
        const curIdx = AVATARS.findIndex(a => a.id === p.avatar);
        p.avatar = AVATARS[(curIdx + 1) % AVATARS.length].id;
        this.renderLocalLobbyPlayers();
      });

      row.querySelector('input').addEventListener('input', (e) => {
        p.name = e.target.value;
      });

      const remBtn = row.querySelector('.btn-remove-player');
      if (remBtn) {
        remBtn.addEventListener('click', () => {
          this.localPlayers.splice(idx, 1);
          this.renderLocalLobbyPlayers();
        });
      }

      list.appendChild(row);
    });
  }

  // ==================== ONLINE LOBBY ====================
  async startCreateOnlineRoom() {
    sound.click();
    const name = this.ensurePlayerName();
    const btn = document.getElementById('btn-create-online');
    btn.disabled = true;
    showToast('🌐 กำลังสร้างห้องออนไลน์...');

    try {
      this.mode = 'online';
      const code = await this.online.createRoom(
        { name, avatar: this.profile.avatar || 'lion' },
        this.readLobbySettings()
      );
      showToast(`✅ สร้างห้อง ${code} สำเร็จ! ชวนเพื่อนสแกน QR ได้เลย`);
      switchScreen('screen-lobby');
    } catch (err) {
      showToast('❌ ' + err.message, 4000);
      this.mode = 'local';
    } finally {
      btn.disabled = false;
    }
  }

  async startJoinOnlineRoom() {
    sound.click();
    const name = this.ensurePlayerName();
    const code = document.getElementById('input-room-code').value.trim();
    const btn = document.getElementById('btn-join-online');
    btn.disabled = true;
    showToast(`📱 กำลังเชื่อมต่อห้อง ${code}...`);

    try {
      this.mode = 'online';
      await this.online.joinRoom(code, { name, avatar: this.profile.avatar || 'rabbit' });
      showToast(`🎉 เข้าห้อง ${code} สำเร็จ!`);
      switchScreen('screen-lobby');
    } catch (err) {
      showToast('❌ ' + err.message, 4000);
      this.mode = 'local';
    } finally {
      btn.disabled = false;
    }
  }

  renderOnlineLobby(lobby) {
    const isHost = lobby.role === 'host';
    document.getElementById('lobby-title').textContent = isHost ? '🌐 ห้องออนไลน์ (หัวหน้าห้อง)' : '🌐 ห้องออนไลน์';

    const shareCard = document.getElementById('online-share-card');
    shareCard.classList.remove('hidden');
    document.getElementById('display-room-code').textContent = lobby.roomCode;

    // Crisp offline-ready QR Code canvas pointing to invite URL
    const inviteUrl = this.getInviteLink(lobby.roomCode);
    renderQRCode(document.getElementById('room-qr-canvas'), inviteUrl, { size: 102, quietZone: 2 });

    document.getElementById('lobby-player-count').textContent = lobby.players.length;
    document.getElementById('lobby-add-controls').classList.toggle('hidden', !isHost);
    document.getElementById('btn-add-human').classList.add('hidden');
    document.getElementById('btn-add-bot').classList.toggle('hidden', !isHost);
    document.getElementById('btn-start-game').classList.toggle('hidden', !isHost);
    document.getElementById('lobby-wait-msg').classList.toggle('hidden', isHost);

    // Sync settings dropdowns
    document.getElementById('select-grade').value = lobby.settings.gradeLevel || 'all';
    document.getElementById('select-rounds').value = String(lobby.settings.maxRounds ?? 15);
    document.getElementById('select-timer').value = String(lobby.settings.quizTimerSec ?? 25);
    this.setSettingsDisabled(!isHost);

    const list = document.getElementById('lobby-players-list');
    list.innerHTML = '';
    for (const p of lobby.players) {
      const row = document.createElement('div');
      row.className = 'player-setup-row';
      const tagClass = p.isHost ? 'host' : (p.isBot ? 'bot' : '');
      const tagText = p.isHost ? '👑 หัวหน้า' : (p.isBot ? '🤖 บอท' : '📱 ออนไลน์');
      row.innerHTML = `
        <div class="player-setup-avatar" style="cursor:default">${getAvatarEmoji(p.avatar)}</div>
        <div class="player-setup-name" style="font-weight:700">${p.name}${p.id === this.online.clientId ? ' (คุณ)' : ''}</div>
        <span class="player-tag ${tagClass}">${tagText}</span>
        ${isHost && !p.isHost ? `<button type="button" class="btn-remove-player" title="นำออก">✕</button>` : ''}
      `;
      const remBtn = row.querySelector('.btn-remove-player');
      if (remBtn) {
        remBtn.addEventListener('click', () => this.online.hostRemovePlayer(p.id));
      }
      list.appendChild(row);
    }
  }

  setSettingsDisabled(disabled) {
    ['select-grade', 'select-rounds', 'select-timer'].forEach(id => {
      document.getElementById(id).disabled = disabled;
    });
  }

  // ==================== START GAME & DISPATCH ====================
  startGameFromLobby() {
    sound.click();
    const settings = this.readLobbySettings();

    if (this.mode === 'local') {
      if (this.localPlayers.length < 2) {
        showToast('ต้องมีผู้เล่นอย่างน้อย 2 คน');
        return;
      }
      const cleanPlayers = this.localPlayers.map((p, idx) => ({
        ...p,
        name: (p.name || '').trim() || `ผู้เล่น ${idx + 1}`
      }));
      switchScreen('screen-game');
      this.engine.startGame(cleanPlayers, { ...settings, mode: 'local' });
    } else if (this.mode === 'online' && this.online.role === 'host') {
      if (this.online.lobbyPlayers.length < 2) {
        showToast('รอเพื่อนเข้าห้องอย่างน้อย 2 คน (หรือกด "+ เพิ่มบอท AI" เพื่อเริ่มเล่นได้เลย!)');
        return;
      }
      switchScreen('screen-game');
      this.engine.startGame(this.online.lobbyPlayers, { ...settings, mode: 'online' });
    }
  }

  dispatchAction(action, payload = {}) {
    if (!this.latestState) return;
    if (action === 'ROLL_DICE') {
      sound.dice();
      this.animateDice();
    } else {
      sound.click();
    }

    if (this.mode === 'online' && this.online.role === 'client') {
      this.online.sendAction(action, payload);
    } else {
      const current = this.engine.getCurrentPlayer();
      if (!current) return;
      const actorId = this.mode === 'online' ? this.online.clientId : current.id;
      this.engine.handleAction(actorId, action, payload);
    }
  }

  animateDice() {
    const d1 = document.getElementById('die-1');
    const d2 = document.getElementById('die-2');
    d1.classList.add('rolling');
    d2.classList.add('rolling');
    setTimeout(() => {
      d1.classList.remove('rolling');
      d2.classList.remove('rolling');
    }, 450);
  }

  handleEngineState(state) {
    if (this.mode === 'online' && this.online.role === 'host') {
      this.online.broadcastState(state);
    }
    this.applyRenderedState(state);
  }

  applyRenderedState(state) {
    if (!state) return;
    const prevPhase = this.latestState?.phase;
    this.latestState = state;

    // Ensure client switches to game screen as soon as host starts!
    if (!document.getElementById('screen-game').classList.contains('active')) {
      switchScreen('screen-game');
    }

    // Play contextual sounds on phase transitions
    if (state.phase === 'quiz_result' && prevPhase !== 'quiz_result' && state.quizResult) {
      if (state.quizResult.isCorrect) sound.correct();
      else sound.wrong();
    } else if (state.phase === 'card_event' && prevPhase !== 'card_event') {
      sound.card();
    } else if (state.phase === 'gameover' && prevPhase !== 'gameover') {
      sound.win();
    }

    // Record win stats automatically once per matchId
    if (state.phase === 'gameover' && state.winnerSummary && !this.recordedMatchIds.has(state.winnerSummary.matchId)) {
      this.recordedMatchIds.add(state.winnerSummary.matchId);
      recordGameResult(state.winnerSummary);
    }

    renderGameState(state, {
      myPlayerId: this.online.clientId,
      isOnline: this.mode === 'online',
      roomCode: this.online.roomCode,
      onAnswer: (choiceIdx) => this.dispatchAction('SUBMIT_ANSWER', { choiceIndex: choiceIdx }),
      onDecideProperty: (buy) => {
        if (buy) sound.buy();
        this.dispatchAction('DECIDE_PROPERTY', { buy });
      },
      onContinue: () => this.dispatchAction('CONTINUE')
    });

    this.manageQuizTimer(state);
  }

  manageQuizTimer(state) {
    if (this.quizTimerInterval) {
      clearInterval(this.quizTimerInterval);
      this.quizTimerInterval = null;
    }

    const timerSec = state.settings?.quizTimerSec || 0;
    const timerBadge = document.getElementById('quiz-timer-badge');
    const timerTrack = document.getElementById('quiz-timer-track');
    const timerBar = document.getElementById('quiz-timer-bar');

    if (state.phase !== 'quiz' || !state.pendingQuiz || timerSec <= 0) {
      timerBadge.classList.add('hidden');
      timerTrack.classList.add('hidden');
      return;
    }

    timerBadge.classList.remove('hidden');
    timerTrack.classList.remove('hidden');

    const current = state.players[state.currentPlayerIndex];
    const isMyTurn = !current.isBot && (this.mode === 'local' || current.id === this.online.clientId);
    const startedAt = state.pendingQuiz.startedAt || Date.now();

    const tick = () => {
      const elapsed = (Date.now() - startedAt) / 1000;
      const remain = Math.max(0, Math.ceil(timerSec - elapsed));
      const pct = Math.max(0, Math.min(100, ((timerSec - elapsed) / timerSec) * 100));
      timerBadge.textContent = `⏱️ ${remain}s`;
      timerBar.style.width = `${pct}%`;

      if (remain <= 0) {
        clearInterval(this.quizTimerInterval);
        this.quizTimerInterval = null;
        if (isMyTurn) {
          this.dispatchAction('SUBMIT_ANSWER', { choiceIndex: -1 });
        }
      }
    };

    tick();
    this.quizTimerInterval = setInterval(tick, 250);
  }

  exitToHome() {
    if (this.quizTimerInterval) {
      clearInterval(this.quizTimerInterval);
      this.quizTimerInterval = null;
    }
    this.engine.destroy();
    this.online.cleanup();
    this.latestState = null;
    this.mode = 'local';
    closeModal('modal-quiz');
    closeModal('modal-quiz-result');
    closeModal('modal-card');
    closeModal('modal-tile');
    closeModal('modal-gameover');
    switchScreen('screen-home');
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__edupoly = new App();
});
