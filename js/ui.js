// UI Renderer for เกมเศรษฐีอัจฉริยะ (EduPoly Thailand)
import { AVATARS, BOARD_TILES, REACTION_EMOJIS, SUBJECTS, SUBJECT_IDS } from './data/board.js';
import { getLeaderboard, loadStats } from './storage.js';

const CHOICE_LETTERS = ['ก', 'ข', 'ค', 'ง'];
const DICE_FACES = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

export function getAvatarEmoji(avatarId) {
  return AVATARS.find(a => a.id === avatarId)?.emoji || '🦁';
}

export function showToast(msg, duration = 2600) {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s';
    setTimeout(() => el.remove(), 260);
  }, duration);
}

export function spawnFloatingReaction(fromName, emoji) {
  const layer = document.getElementById('reaction-layer');
  const el = document.createElement('div');
  el.className = 'floating-reaction';
  el.style.left = `${14 + Math.random() * 64}%`;
  el.textContent = `${emoji} ${fromName}`;
  layer.appendChild(el);
  setTimeout(() => el.remove(), 2300);
}

export function switchScreen(screenId) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const target = document.getElementById(screenId);
  if (target) target.classList.add('active');
}

export function openModal(modalId) {
  document.getElementById(modalId)?.classList.remove('hidden');
}

export function closeModal(modalId) {
  document.getElementById(modalId)?.classList.add('hidden');
}

export function renderAvatarPicker(container, selectedId, onSelect) {
  container.innerHTML = '';
  for (const av of AVATARS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'avatar-btn' + (av.id === selectedId ? ' selected' : '');
    btn.title = av.name;
    btn.textContent = av.emoji;
    btn.addEventListener('click', () => {
      container.querySelectorAll('.avatar-btn').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      onSelect(av.id);
    });
    container.appendChild(btn);
  }
}

export function renderReactionButtons(onReact) {
  const wrap = document.getElementById('reaction-btns');
  wrap.innerHTML = '';
  for (const emoji of REACTION_EMOJIS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'react-btn';
    btn.textContent = emoji;
    btn.addEventListener('click', () => onReact(emoji));
    wrap.appendChild(btn);
  }
}

export function buildBoardDOM(onTileClick) {
  const grid = document.getElementById('board-grid');
  // Remove previously built tiles while keeping .board-center
  grid.querySelectorAll('.tile').forEach(el => el.remove());

  for (const tile of BOARD_TILES) {
    const el = document.createElement('div');
    el.className = 'tile' + (['start', 'jail', 'freeparking', 'gotojail'].includes(tile.type) ? ' tile-corner' : '');
    el.dataset.tileId = tile.id;
    el.dataset.type = tile.type;
    el.style.gridColumn = tile.gridCol;
    el.style.gridRow = tile.gridRow;

    const showBar = tile.type === 'property' || tile.type === 'station';
    el.innerHTML = `
      ${showBar ? `<div class="tile-bar" style="background:${tile.color}"></div>` : '<div style="height:2px"></div>'}
      <div class="tile-stars" id="tile-stars-${tile.id}"></div>
      <div class="tile-icon">${tile.icon}</div>
      <div class="tile-name">${tile.shortName}</div>
      <div class="tile-price">${tile.price ? `${tile.price}🪙` : ''}</div>
      <div class="tile-owner-ribbon" id="tile-owner-${tile.id}"></div>
      <div class="tile-tokens" id="tile-tokens-${tile.id}"></div>
    `;

    el.addEventListener('click', () => onTileClick(tile.id));
    grid.appendChild(el);
  }
}

export function renderTileInspector(tileId, state) {
  const tile = BOARD_TILES[tileId];
  if (!tile) return;
  const own = state?.ownership?.[tile.id];
  const owner = own?.ownerId ? state.players.find(p => p.id === own.ownerId) : null;
  const subj = tile.group && SUBJECTS[tile.group] ? SUBJECTS[tile.group] : null;

  let bodyHtml = `
    <div class="tile-info-header">
      <div class="tile-info-icon">${tile.icon}</div>
      <div>
        <h3 style="margin:0">${tile.name}</h3>
        ${subj ? `<span class="subject-badge" style="display:inline-block;margin-top:4px;font-size:0.75rem;padding:2px 8px;background:${subj.bg};color:${subj.color};border-color:${subj.border}">${subj.icon} โซน${subj.name}</span>` : ''}
      </div>
    </div>
  `;

  if (tile.type === 'property' || tile.type === 'station') {
    bodyHtml += `
      <table class="tile-info-table">
        <tr><td>เจ้าของ</td><td>${owner ? `${getAvatarEmoji(owner.avatar)} ${owner.name}` : 'ยังไม่มีเจ้าของ'}</td></tr>
        <tr><td>ราคาซื้อปกติ (ตอบถูกลด 20%)</td><td>${tile.price} 🪙</td></tr>
        ${tile.type === 'property' ? `
          <tr><td>ระดับการพัฒนา</td><td>${own?.level ? '⭐'.repeat(own.level) : 'ที่ดินเปล่า'}</td></tr>
          <tr><td>ค่าอัปเกรด (ตอบถูกลด 50%)</td><td>${tile.upgradeCost} 🪙</td></tr>
          <tr><td>ค่าเช่า (ระดับ 0 / 1 / 2 / 3)</td><td>${tile.rent.join(' / ')} 🪙</td></tr>
        ` : `
          <tr><td>ค่าเช่า (มี 1 สถานี / 2 สถานี)</td><td>${tile.rent.join(' / ')} 🪙</td></tr>
        `}
      </table>
      <p style="font-size:0.78rem;color:#64748b;margin:10px 0 0">💡 ตกพื้นที่เพื่อนสามารถตอบคำถามคละวิชาเพื่อลดค่าเช่า 50% ได้!</p>
    `;
  } else {
    bodyHtml += `<p style="font-size:0.92rem;color:#334155;line-height:1.5">${tile.desc || ''}</p>`;
  }

  document.getElementById('tile-info-content').innerHTML = bodyHtml;
  openModal('modal-tile');
}

export function renderGameState(state, { myPlayerId, isOnline, roomCode, onAnswer, onDecideProperty, onContinue }) {
  if (!state) return;

  // Top bar
  const roomBadge = document.getElementById('hud-room-badge');
  if (isOnline && roomCode) {
    roomBadge.classList.remove('hidden');
    roomBadge.textContent = `ห้อง ${roomCode}`;
  } else {
    roomBadge.classList.add('hidden');
  }

  const maxR = state.settings.maxRounds;
  document.getElementById('hud-round').textContent = maxR > 0 ? `รอบ ${state.round}/${maxR}` : `รอบ ${state.round}`;
  document.getElementById('hud-pot').textContent = `🎪 ${state.pot} 🪙`;

  const current = state.players[state.currentPlayerIndex];
  const canIAct = !current.isBot && (!isOnline || current.id === myPlayerId);

  // Update tiles ownership, stars, tokens, active highlight
  for (const tile of BOARD_TILES) {
    const tileEl = document.querySelector(`.tile[data-tile-id="${tile.id}"]`);
    if (tileEl) {
      tileEl.classList.toggle('active-tile', current && current.position === tile.id);
    }

    const own = state.ownership[tile.id];
    const ownerEl = document.getElementById(`tile-owner-${tile.id}`);
    const starsEl = document.getElementById(`tile-stars-${tile.id}`);
    if (own && own.ownerId) {
      const owner = state.players.find(p => p.id === own.ownerId);
      if (ownerEl) ownerEl.style.background = owner ? owner.color : 'transparent';
      if (starsEl) starsEl.textContent = own.level > 0 ? '⭐'.repeat(own.level) : '';
    } else {
      if (ownerEl) ownerEl.style.background = 'transparent';
      if (starsEl) starsEl.textContent = '';
    }

    const tokenWrap = document.getElementById(`tile-tokens-${tile.id}`);
    if (tokenWrap) {
      tokenWrap.innerHTML = '';
      const here = state.players.filter(p => !p.bankrupt && p.position === tile.id);
      for (const p of here) {
        const tok = document.createElement('div');
        tok.className = 'token' + (p.id === current.id ? ' current-token' : '');
        tok.style.background = p.color;
        tok.textContent = getAvatarEmoji(p.avatar);
        tok.title = p.name;
        tokenWrap.appendChild(tok);
      }
    }
  }

  // Center Hub Turn Info
  document.getElementById('turn-avatar').textContent = getAvatarEmoji(current.avatar);
  document.getElementById('turn-name').textContent = `ตาของ ${current.name}${current.isBot ? ' 🤖' : ''}`;
  const turnSub = document.getElementById('turn-sub');
  if (current.inJail) {
    turnSub.textContent = '📚 อยู่ในห้องสมุดทบทวน';
  } else if (state.phase === 'waiting_roll') {
    turnSub.textContent = canIAct ? 'กดทอยลูกเต๋าเพื่อเดิน!' : `รอ ${current.name} ทอยลูกเต๋า...`;
  } else if (state.phase === 'quiz') {
    turnSub.textContent = '🧠 กำลังตอบคำถามคละวิชา...';
  } else {
    turnSub.textContent = 'กำลังดำเนินการ...';
  }

  // Dice display
  document.getElementById('die-1').textContent = DICE_FACES[(state.dice[0] || 1) - 1];
  document.getElementById('die-2').textContent = DICE_FACES[(state.dice[1] || 1) - 1];

  // Center Action Buttons
  const rollBtn = document.getElementById('btn-roll-dice');
  const jailBox = document.getElementById('jail-actions');
  const bailBtn = document.getElementById('btn-jail-bail');

  if (state.phase === 'waiting_roll' && canIAct) {
    if (current.inJail) {
      rollBtn.classList.add('hidden');
      jailBox.classList.remove('hidden');
      bailBtn.disabled = current.money < 100;
    } else {
      rollBtn.classList.remove('hidden');
      rollBtn.disabled = false;
      jailBox.classList.add('hidden');
    }
  } else {
    rollBtn.classList.remove('hidden');
    rollBtn.disabled = true;
    jailBox.classList.add('hidden');
  }

  // Mini log & Full log
  const latestLog = state.logs[0]?.text || '';
  document.getElementById('mini-log').textContent = latestLog;
  const fullLog = document.getElementById('full-log-list');
  fullLog.innerHTML = state.logs.map(l => `<li>${l.text}</li>`).join('');

  // Players Dock
  const dock = document.getElementById('players-dock');
  dock.innerHTML = '';
  for (const p of state.players) {
    const ownedCount = Object.values(state.ownership).filter(o => o.ownerId === p.id).length;
    const isTurn = p.id === current.id;
    const card = document.createElement('div');
    card.className = 'player-card' + (isTurn ? ' active' : '') + (p.bankrupt ? ' bankrupt' : '');
    card.innerHTML = `
      <div class="p-avatar" style="background:${p.color}">${getAvatarEmoji(p.avatar)}</div>
      <div class="p-meta">
        <div class="p-name">${p.name}${p.isBot ? ' 🤖' : ''}${p.inJail ? ' 📚' : ''}${p.bankrupt ? ' 💥' : ''}</div>
        <div class="p-stats">
          <span class="p-money">🪙 ${p.money}</span>
          <span>🏡 ${ownedCount}</span>
          <span>✅ ${p.correctAnswers}/${p.totalAnswers}</span>
        </div>
      </div>
    `;
    dock.appendChild(card);
  }

  // ---- Modals per phase ----
  if (state.phase === 'quiz' && state.pendingQuiz) {
    closeModal('modal-quiz-result');
    closeModal('modal-card');
    renderQuizModal(state.pendingQuiz, canIAct, current, onAnswer);
  } else {
    closeModal('modal-quiz');
  }

  if (state.phase === 'quiz_result' && state.quizResult) {
    closeModal('modal-card');
    renderQuizResultModal(state.quizResult, canIAct, onDecideProperty, onContinue);
  } else {
    closeModal('modal-quiz-result');
  }

  if (state.phase === 'card_event' && state.pendingCard) {
    renderCardEventModal(state.pendingCard, canIAct, onContinue);
  } else {
    closeModal('modal-card');
  }

  if (state.phase === 'gameover' && state.winnerSummary) {
    closeModal('modal-quiz');
    closeModal('modal-quiz-result');
    closeModal('modal-card');
    renderGameOverModal(state.winnerSummary);
  } else {
    closeModal('modal-gameover');
  }
}

function renderQuizModal(quiz, canIAct, currentPlayer, onAnswer) {
  const q = quiz.question;
  const subj = q.subjectInfo || SUBJECTS[q.subject];

  const subjBadge = document.getElementById('quiz-subject-badge');
  subjBadge.textContent = `${subj.icon} ${subj.name}`;
  subjBadge.style.background = subj.bg;
  subjBadge.style.color = subj.color;
  subjBadge.style.borderColor = subj.border;

  document.getElementById('quiz-grade-badge').textContent = q.grade === 'lower' ? 'ป.1 – ป.3' : 'ป.4 – ป.6';
  document.getElementById('quiz-title').textContent = quiz.title;
  document.getElementById('quiz-subtitle').textContent = quiz.subtitle;
  document.getElementById('quiz-question-text').textContent = q.q;

  const choicesEl = document.getElementById('quiz-choices');
  choicesEl.innerHTML = '';
  q.choices.forEach((choiceText, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice-btn';
    btn.disabled = !canIAct;
    btn.innerHTML = `<span class="choice-letter">${CHOICE_LETTERS[idx]}</span><span>${choiceText}</span>`;
    if (canIAct) {
      btn.addEventListener('click', () => onAnswer(idx));
    }
    choicesEl.appendChild(btn);
  });

  const specNote = document.getElementById('quiz-spectator-note');
  if (canIAct) {
    specNote.classList.add('hidden');
  } else {
    specNote.classList.remove('hidden');
    specNote.textContent = `👀 กำลังรอ ${currentPlayer.name} ตอบคำถาม... ลองคิดคำตอบในใจไปด้วยกันนะ!`;
  }

  openModal('modal-quiz');
}

function renderQuizResultModal(res, canIAct, onDecideProperty, onContinue) {
  const banner = document.getElementById('result-banner');
  banner.className = 'result-banner ' + (res.isCorrect ? 'correct' : 'wrong');
  document.getElementById('result-headline').textContent = res.headline;

  const correctText = `${CHOICE_LETTERS[res.question.answer]}. ${res.question.choices[res.question.answer]}`;
  document.getElementById('result-correct-text').textContent = correctText;
  document.getElementById('result-explain-text').textContent = res.question.explain;
  document.getElementById('result-outcome-text').textContent = res.outcomeText;

  const actionsEl = document.getElementById('result-actions');
  const specNote = document.getElementById('result-spectator-note');
  actionsEl.innerHTML = '';

  if (canIAct) {
    specNote.classList.add('hidden');
    if (res.context === 'buy' || res.context === 'upgrade') {
      const buyBtn = document.createElement('button');
      buyBtn.className = 'btn btn-success btn-block';
      buyBtn.textContent = res.canBuyOrUpgrade ? `✅ ${res.actionLabel}` : `เหรียญไม่พอ (${res.actionPrice} 🪙)`;
      buyBtn.disabled = !res.canBuyOrUpgrade;
      buyBtn.addEventListener('click', () => onDecideProperty(true));
      actionsEl.appendChild(buyBtn);

      const skipBtn = document.createElement('button');
      skipBtn.className = 'btn btn-outline btn-block';
      skipBtn.textContent = '➡️ ไม่ซื้อ / จบตา';
      skipBtn.addEventListener('click', () => onDecideProperty(false));
      actionsEl.appendChild(skipBtn);
    } else {
      const contBtn = document.createElement('button');
      contBtn.className = 'btn btn-primary btn-block';
      contBtn.textContent = res.escapedJail ? '🎲 ออกจากห้องสมุดแล้ว ทอยลูกเต๋าเลย!' : 'ดำเนินการต่อ →';
      contBtn.addEventListener('click', () => onContinue());
      actionsEl.appendChild(contBtn);
    }
  } else {
    specNote.classList.remove('hidden');
  }

  openModal('modal-quiz-result');
}

function renderCardEventModal(card, canIAct, onContinue) {
  document.getElementById('card-event-icon').textContent = card.icon || '⚡';
  document.getElementById('card-event-title').textContent = card.title;
  document.getElementById('card-event-desc').textContent = card.desc;

  const actionsEl = document.getElementById('card-event-actions');
  const specNote = document.getElementById('card-spectator-note');
  if (canIAct) {
    actionsEl.classList.remove('hidden');
    specNote.classList.add('hidden');
    const btn = document.getElementById('btn-card-continue');
    btn.onclick = () => onContinue();
  } else {
    actionsEl.classList.add('hidden');
    specNote.classList.remove('hidden');
  }

  openModal('modal-card');
}

function renderGameOverModal(summary) {
  document.getElementById('gameover-reason').textContent = summary.reason || '';
  const winner = summary.rankings[0];
  if (winner) {
    document.getElementById('gameover-winner-card').innerHTML = `
      <div style="font-size:2rem">${getAvatarEmoji(winner.avatar)}</div>
      <div style="font-size:1.15rem;font-weight:700;color:#92400e">แชมป์เศรษฐีอัจฉริยะ: ${winner.name}</div>
      <div style="font-size:0.86rem;color:#78350f;margin-top:2px">
        ทรัพย์สินรวม <strong>${winner.netWorth} 🪙</strong> • ตอบถูก <strong>${winner.correctAnswers}/${winner.totalAnswers}</strong> ข้อ
      </div>
    `;
  }

  const medals = ['🥇', '🥈', '🥉'];
  document.getElementById('gameover-rankings').innerHTML = summary.rankings.map((r, i) => `
    <div class="rank-row">
      <div class="rank-num">${medals[i] || `#${i + 1}`}</div>
      <div style="font-size:1.3rem">${getAvatarEmoji(r.avatar)}</div>
      <div style="flex:1;min-width:0">
        <div style="font-weight:700">${r.name}${r.isBot ? ' 🤖' : ''}</div>
        <div style="font-size:0.74rem;color:#64748b">🏡 ${r.properties} แห่ง • ตอบถูก ${r.correctAnswers}/${r.totalAnswers}</div>
      </div>
      <div style="font-weight:700;color:#b45309">${r.netWorth} 🪙</div>
    </div>
  `).join('');

  openModal('modal-gameover');
}

export function renderStatsModal() {
  const leaderboard = getLeaderboard();
  const raw = loadStats();
  const lbEl = document.getElementById('stats-tab-leaderboard');
  const histEl = document.getElementById('stats-tab-history');

  if (leaderboard.length === 0) {
    lbEl.innerHTML = `<div class="empty-state">🏆 ยังไม่มีสถิติการแข่งขัน<br/>เล่นให้จบอย่างน้อย 1 เกมเพื่อบันทึกสถิติผู้ชนะ!</div>`;
  } else {
    const medals = ['🥇', '🥈', '🥉'];
    lbEl.innerHTML = leaderboard.map((p, idx) => {
      const winRate = p.games ? Math.round((p.wins / p.games) * 100) : 0;
      const acc = p.totalAnswers ? Math.round((p.totalCorrect / p.totalAnswers) * 100) : 0;
      const subjHtml = SUBJECT_IDS.map(sid => {
        const s = SUBJECTS[sid];
        const st = p.subjects?.[sid] || { correct: 0, total: 0 };
        const pct = st.total ? `${Math.round((st.correct / st.total) * 100)}%` : '-';
        return `<div class="subject-mini">${s.icon}<strong>${pct}</strong>${s.short}</div>`;
      }).join('');

      return `
        <div class="stat-player-card">
          <div class="stat-top">
            <div class="stat-medal">${medals[idx] || `#${idx + 1}`}</div>
            <div style="font-size:1.35rem">${getAvatarEmoji(p.avatar)}</div>
            <div class="stat-name">${p.name}</div>
            <div class="stat-wins">🏆 ชนะ ${p.wins} ครั้ง</div>
          </div>
          <div class="stat-meta">
            <span>🎮 เล่น ${p.games} เกม (ชนะ ${winRate}%)</span>
            <span>💰 สูงสุด ${p.bestNetWorth} 🪙</span>
            <span>🧠 แม่นยำ ${acc}% (${p.totalCorrect}/${p.totalAnswers})</span>
          </div>
          <div class="subject-mini-grid">${subjHtml}</div>
        </div>
      `;
    }).join('');
  }

  if (!raw.matches || raw.matches.length === 0) {
    histEl.innerHTML = `<div class="empty-state">📜 ยังไม่มีประวัติการแข่งขัน</div>`;
  } else {
    histEl.innerHTML = raw.matches.map(m => {
      const dateStr = new Date(m.date).toLocaleString('th-TH', {
        day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
      });
      const modeTag = m.mode === 'online' ? '🌐 ออนไลน์' : '👥 เครื่องเดียวกัน';
      return `
        <div class="history-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
            <strong>🏆 ${getAvatarEmoji(m.winnerAvatar)} ${m.winnerName} (${m.winnerNetWorth} 🪙)</strong>
            <span style="font-size:0.74rem;color:#64748b">${dateStr}</span>
          </div>
          <div style="font-size:0.76rem;color:#475569">
            ${modeTag} • ผู้เล่น ${m.playerCount} คน • ${m.roundsPlayed} รอบ
          </div>
        </div>
      `;
    }).join('');
  }
}
