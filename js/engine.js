// Core Game Engine for เกมเศรษฐีอัจฉริยะ (EduPoly Thailand)
// Pure state machine that works identically in Local Pass-and-Play, AI Bot mode, and Online Host-Authoritative mode.

import { BOARD_TILES, CHANCE_CARDS, PLAYER_COLORS, SUBJECT_IDS, SUBJECTS } from './data/board.js';
import { QUESTIONS } from './data/questions.js';

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function createEmptySubjectStats() {
  const obj = {};
  for (const sid of SUBJECT_IDS) {
    obj[sid] = { correct: 0, total: 0 };
  }
  return obj;
}

export class GameEngine {
  constructor(onStateChange) {
    this.onStateChange = onStateChange || (() => {});
    this.state = null;
    this.botTimer = null;
  }

  destroy() {
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
  }

  /**
   * Start a new game.
   * @param {Array} playerConfigs - [{ id, name, avatar, isBot }]
   * @param {Object} settings - { gradeLevel: 'all'|'lower'|'upper', maxRounds: 12|20|0, startMoney: 1000, quizTimerSec: 25|0, mode: 'local'|'online' }
   */
  startGame(playerConfigs, settings = {}) {
    this.destroy();
    const cfg = {
      gradeLevel: settings.gradeLevel || 'all',
      maxRounds: settings.maxRounds ?? 15,
      startMoney: settings.startMoney || 1000,
      quizTimerSec: settings.quizTimerSec ?? 25,
      mode: settings.mode || 'local'
    };

    const players = playerConfigs.map((p, idx) => ({
      id: p.id || `p_${idx + 1}`,
      name: p.name.trim() || `ผู้เล่น ${idx + 1}`,
      avatar: p.avatar || 'lion',
      color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
      isBot: !!p.isBot,
      money: cfg.startMoney,
      position: 0,
      inJail: false,
      jailTurns: 0,
      bankrupt: false,
      correctAnswers: 0,
      totalAnswers: 0,
      subjectStats: createEmptySubjectStats()
    }));

    // Tile ownership map: tileId -> { ownerId, level (0..3) }
    const ownership = {};
    for (const t of BOARD_TILES) {
      if (t.type === 'property' || t.type === 'station') {
        ownership[t.id] = { ownerId: null, level: 0 };
      }
    }

    this.state = {
      matchId: `match_${Date.now()}_${Math.floor(Math.random() * 9999)}`,
      settings: cfg,
      players,
      ownership,
      currentPlayerIndex: 0,
      round: 1,
      pot: 100, // Free parking community pot
      phase: 'waiting_roll', // waiting_roll | quiz | quiz_result | card_event | gameover
      dice: [1, 1],
      lastMovePath: [],
      pendingQuiz: null,
      quizResult: null,
      pendingCard: null,
      subjectQueue: shuffle(SUBJECT_IDS),
      lastSubject: null,
      usedQuestionIds: [],
      turnCounter: 1,
      logs: [
        {
          id: 1,
          text: `🎉 เริ่มเกมเศรษฐีอัจฉริยะ! ผู้เล่น ${players.length} คน พร้อมออกเดินทาง`,
          type: 'info'
        }
      ],
      winnerSummary: null,
      lastEventId: 1
    };

    this.emit();
    this.scheduleBotIfNeeded();
    return this.state;
  }

  getState() {
    return this.state;
  }

  getCurrentPlayer() {
    if (!this.state) return null;
    return this.state.players[this.state.currentPlayerIndex];
  }

  addLog(text, type = 'info') {
    if (!this.state) return;
    this.state.lastEventId += 1;
    this.state.logs.unshift({
      id: this.state.lastEventId,
      text,
      type
    });
    if (this.state.logs.length > 30) {
      this.state.logs = this.state.logs.slice(0, 30);
    }
  }

  emit() {
    this.onStateChange(this.state);
  }

  // ---- Smart Mixed-Subject Question Picker ----
  drawMixedQuestion() {
    const s = this.state;
    // Refill subject queue with guaranteed no back-to-back repeat
    if (!s.subjectQueue || s.subjectQueue.length === 0) {
      let nextBatch = shuffle(SUBJECT_IDS);
      if (s.lastSubject && nextBatch[0] === s.lastSubject && nextBatch.length > 1) {
        const swapIdx = 1 + Math.floor(Math.random() * (nextBatch.length - 1));
        [nextBatch[0], nextBatch[swapIdx]] = [nextBatch[swapIdx], nextBatch[0]];
      }
      s.subjectQueue = nextBatch;
    }

    const chosenSubject = s.subjectQueue.shift();
    s.lastSubject = chosenSubject;

    const grade = s.settings.gradeLevel;
    const pool = QUESTIONS.filter(q => {
      if (q.subject !== chosenSubject) return false;
      if (grade === 'lower') return q.grade === 'lower';
      if (grade === 'upper') return q.grade === 'upper';
      return true;
    });

    let unused = pool.filter(q => !s.usedQuestionIds.includes(q.id));
    if (unused.length === 0) {
      // Reset used IDs for this subject only
      const poolIds = new Set(pool.map(q => q.id));
      s.usedQuestionIds = s.usedQuestionIds.filter(id => !poolIds.has(id));
      unused = pool;
    }

    const picked = unused[Math.floor(Math.random() * unused.length)];
    s.usedQuestionIds.push(picked.id);

    // Return a clean copy
    return {
      ...picked,
      subjectInfo: SUBJECTS[picked.subject]
    };
  }

  // ---- Player Net Worth ----
  computeNetWorth(player) {
    let total = player.money;
    for (const tile of BOARD_TILES) {
      const own = this.state.ownership[tile.id];
      if (own && own.ownerId === player.id) {
        total += tile.price + (own.level * (tile.upgradeCost || 0));
      }
    }
    return total;
  }

  countOwnedProperties(playerId) {
    let count = 0;
    for (const own of Object.values(this.state.ownership)) {
      if (own.ownerId === playerId) count++;
    }
    return count;
  }

  countOwnedStations(playerId) {
    let count = 0;
    for (const t of BOARD_TILES) {
      if (t.type === 'station' && this.state.ownership[t.id]?.ownerId === playerId) {
        count++;
      }
    }
    return count;
  }

  hasCompleteColorSet(playerId, group) {
    if (!group || group === 'station') return false;
    const groupTiles = BOARD_TILES.filter(t => t.group === group);
    return groupTiles.every(t => this.state.ownership[t.id]?.ownerId === playerId);
  }

  calculateRent(tile) {
    const own = this.state.ownership[tile.id];
    if (!own || !own.ownerId) return 0;
    if (tile.type === 'station') {
      const count = this.countOwnedStations(own.ownerId);
      return tile.rent[Math.min(count - 1, tile.rent.length - 1)] || 60;
    }
    let baseRent = tile.rent[Math.min(own.level, tile.rent.length - 1)] || 30;
    // Monopoly bonus: +25% rent if owner owns all tiles of same subject color and level === 0
    if (own.level === 0 && this.hasCompleteColorSet(own.ownerId, tile.group)) {
      baseRent = Math.round(baseRent * 1.25);
    }
    return baseRent;
  }

  // ---- Actions ----
  handleAction(actorId, action, payload = {}) {
    if (!this.state || this.state.phase === 'gameover') return false;
    const current = this.getCurrentPlayer();
    if (!current || current.id !== actorId) return false;

    switch (action) {
      case 'ROLL_DICE':
        return this.actionRollDice();
      case 'JAIL_QUIZ':
        return this.actionJailQuiz();
      case 'PAY_BAIL':
        return this.actionPayBail();
      case 'SUBMIT_ANSWER':
        return this.actionSubmitAnswer(payload.choiceIndex);
      case 'DECIDE_PROPERTY':
        return this.actionDecideProperty(!!payload.buy);
      case 'CONTINUE':
        return this.actionContinue();
      default:
        return false;
    }
  }

  actionJailQuiz() {
    const s = this.state;
    const p = this.getCurrentPlayer();
    if (s.phase !== 'waiting_roll' || !p.inJail) return false;

    const q = this.drawMixedQuestion();
    s.phase = 'quiz';
    s.pendingQuiz = {
      context: 'jail_escape',
      tileId: 6,
      title: '📚 ตอบคำถามออกจากห้องสมุดทบทวน!',
      subtitle: 'ตอบถูก: ออกจากห้องสมุดฟรีและทอยลูกเต๋าทันที!',
      question: q,
      startedAt: Date.now()
    };
    this.emit();
    this.scheduleBotIfNeeded();
    return true;
  }

  actionPayBail() {
    const s = this.state;
    const p = this.getCurrentPlayer();
    if (s.phase !== 'waiting_roll' || !p.inJail) return false;
    const bail = 100;
    if (p.money < bail) return false;

    p.money -= bail;
    s.pot += bail;
    p.inJail = false;
    p.jailTurns = 0;
    this.addLog(`🔓 ${p.name} จ่ายค่าทบทวน ${bail} 🪙 ออกจากห้องสมุดแล้ว พร้อมทอยลูกเต๋า!`, 'info');
    this.emit();
    this.scheduleBotIfNeeded();
    return true;
  }

  actionRollDice() {
    const s = this.state;
    const p = this.getCurrentPlayer();
    if (s.phase !== 'waiting_roll') return false;

    // If in jail and player clicked roll without quiz/bail, start jail quiz automatically
    if (p.inJail) {
      return this.actionJailQuiz();
    }

    const d1 = 1 + Math.floor(Math.random() * 6);
    const d2 = 1 + Math.floor(Math.random() * 6);
    const steps = d1 + d2;
    s.dice = [d1, d2];

    const oldPos = p.position;
    const path = [];
    let passedStart = false;
    for (let i = 1; i <= steps; i++) {
      const nextPos = (oldPos + i) % BOARD_TILES.length;
      path.push(nextPos);
      if (nextPos === 0 && i < steps) {
        passedStart = true;
      }
    }

    p.position = path[path.length - 1];
    s.lastMovePath = path;

    this.addLog(`🎲 ${p.name} ทอยได้ ${d1} + ${d2} = ${steps} ช่อง เดินไปยัง "${BOARD_TILES[p.position].name}"`, 'move');

    if (passedStart) {
      p.money += 200;
      this.addLog(`🏁 ${p.name} เดินผ่านจุดเริ่มต้น รับโบนัส +200 🪙!`, 'reward');
    }

    this.resolveLanding(p, BOARD_TILES[p.position]);
    return true;
  }

  resolveLanding(player, tile) {
    const s = this.state;

    // 1. START tile
    if (tile.type === 'start') {
      player.money += 200;
      s.phase = 'card_event';
      s.pendingCard = {
        icon: '🏁',
        title: 'ตกช่องจุดเริ่มต้นพอดี!',
        desc: `${player.name} รับโบนัสพิเศษ +200 เหรียญ!`,
        color: '#10b981'
      };
      this.addLog(`🏁 ${player.name} ตกช่องจุดเริ่มต้น รับโบนัส +200 🪙`, 'reward');
      this.emit();
      this.scheduleBotIfNeeded();
      return;
    }

    // 2. JAIL (Just visiting)
    if (tile.type === 'jail') {
      s.phase = 'card_event';
      s.pendingCard = {
        icon: '📚',
        title: 'แวะเยี่ยมชมห้องสมุด',
        desc: 'มานั่งอ่านหนังสือชิลๆ ไม่มีค่าปรับ เดินทางต่อตาหน้าได้เลย!',
        color: '#64748b'
      };
      this.emit();
      this.scheduleBotIfNeeded();
      return;
    }

    // 3. FREE PARKING
    if (tile.type === 'freeparking') {
      const reward = Math.max(100, s.pot);
      player.money += reward;
      s.pot = 100; // reset base pot
      s.phase = 'card_event';
      s.pendingCard = {
        icon: '🎪',
        title: 'สวนสนุกความรู้!',
        desc: `เย้! ${player.name} ได้รับเหรียญกองกลางทั้งหมด +${reward} เหรียญ!`,
        color: '#ec4899'
      };
      this.addLog(`🎪 ${player.name} รับรางวัลสวนสนุกความรู้ +${reward} 🪙!`, 'reward');
      this.emit();
      this.scheduleBotIfNeeded();
      return;
    }

    // 4. GO TO JAIL
    if (tile.type === 'gotojail') {
      player.position = 6;
      player.inJail = true;
      player.jailTurns = 0;
      s.phase = 'card_event';
      s.pendingCard = {
        icon: '📝',
        title: 'เข้าห้องติวเข้ม!',
        desc: 'ย้ายไปห้องสมุดทบทวน ตาหน้าตอบคำถามให้ถูกเพื่อออกฟรีได้เลย!',
        color: '#ef4444'
      };
      this.addLog(`📝 ${player.name} ถูกส่งไปห้องสมุดทบทวน`, 'warn');
      this.emit();
      this.scheduleBotIfNeeded();
      return;
    }

    // 5. TREASURE (Mixed-subject quiz for reward!)
    if (tile.type === 'treasure') {
      const q = this.drawMixedQuestion();
      s.phase = 'quiz';
      s.pendingQuiz = {
        context: 'treasure',
        tileId: tile.id,
        title: '🎁 เปิดหีบสมบัติความรู้!',
        subtitle: 'ตอบถูก: รับ +150 🪙 | ตอบผิด: รับกำลังใจ +30 🪙',
        question: q,
        startedAt: Date.now()
      };
      this.emit();
      this.scheduleBotIfNeeded();
      return;
    }

    // 6. TAX (Classroom fund - answer right to halve!)
    if (tile.type === 'tax') {
      const q = this.drawMixedQuestion();
      s.phase = 'quiz';
      s.pendingQuiz = {
        context: 'tax',
        tileId: tile.id,
        title: '🏫 บริจาคกองทุนห้องเรียน',
        subtitle: 'ตอบถูก: ลดค่าบริจาคครึ่งหนึ่งเหลือ 50 🪙 (ปกติ 100 🪙)',
        question: q,
        baseAmount: tile.amount || 100,
        startedAt: Date.now()
      };
      this.emit();
      this.scheduleBotIfNeeded();
      return;
    }

    // 7. CHANCE CARD
    if (tile.type === 'chance') {
      const card = CHANCE_CARDS[Math.floor(Math.random() * CHANCE_CARDS.length)];
      this.applyChanceCard(player, card);
      return;
    }

    // 8. PROPERTY or STATION
    if (tile.type === 'property' || tile.type === 'station') {
      const own = s.ownership[tile.id];

      // 8A: Unowned -> Mixed-subject quiz for 20% discount + buy decision!
      if (!own.ownerId) {
        const q = this.drawMixedQuestion();
        const discountPrice = Math.round(tile.price * 0.8);
        s.phase = 'quiz';
        s.pendingQuiz = {
          context: 'buy',
          tileId: tile.id,
          title: `🏡 ชิงสิทธิ์ซื้อ "${tile.name}"`,
          subtitle: `ตอบถูก: ซื้อลด 20% เหลือ ${discountPrice} 🪙 + โบนัส +30 🪙! (ราคาปกติ ${tile.price} 🪙)`,
          question: q,
          fullPrice: tile.price,
          discountPrice,
          startedAt: Date.now()
        };
        this.emit();
        this.scheduleBotIfNeeded();
        return;
      }

      // 8B: Own property -> Upgrade if level < 3 and upgradeable
      if (own.ownerId === player.id) {
        if (tile.type === 'property' && own.level < 3) {
          const q = this.drawMixedQuestion();
          const halfCost = Math.round(tile.upgradeCost * 0.5);
          s.phase = 'quiz';
          s.pendingQuiz = {
            context: 'upgrade',
            tileId: tile.id,
            title: `⭐ อัปเกรด "${tile.name}" (ระดับ ${own.level + 1})`,
            subtitle: `ตอบถูก: สร้างบ้านลด 50% เหลือ ${halfCost} 🪙! (ราคาปกติ ${tile.upgradeCost} 🪙)`,
            question: q,
            fullPrice: tile.upgradeCost,
            discountPrice: halfCost,
            startedAt: Date.now()
          };
          this.emit();
          this.scheduleBotIfNeeded();
          return;
        } else {
          s.phase = 'card_event';
          s.pendingCard = {
            icon: tile.icon,
            title: `กลับบ้าน "${tile.name}"`,
            desc: 'ที่นี่คือพื้นที่ของคุณและพัฒนาเต็มระดับแล้ว พักผ่อนสบายๆ!',
            color: tile.color
          };
          this.emit();
          this.scheduleBotIfNeeded();
          return;
        }
      }

      // 8C: Someone else's property -> Knowledge Duel to halve rent!
      const owner = s.players.find(pl => pl.id === own.ownerId);
      if (owner && !owner.bankrupt) {
        const fullRent = this.calculateRent(tile);
        const halfRent = Math.round(fullRent * 0.5);
        const q = this.drawMixedQuestion();
        s.phase = 'quiz';
        s.pendingQuiz = {
          context: 'rent_duel',
          tileId: tile.id,
          ownerId: owner.id,
          ownerName: owner.name,
          title: `⚔️ ท้าดวลความรู้ที่ "${tile.name}"`,
          subtitle: `พื้นที่ของ ${owner.name} ค่าเช่า ${fullRent} 🪙 — ตอบถูกลดเหลือ ${halfRent} 🪙!`,
          question: q,
          fullRent,
          halfRent,
          startedAt: Date.now()
        };
        this.emit();
        this.scheduleBotIfNeeded();
        return;
      }
    }

    // Fallback
    this.nextTurn();
  }

  applyChanceCard(player, card) {
    const s = this.state;
    let extraNote = '';

    if (card.type === 'money') {
      player.money += card.amount;
      this.addLog(`⚡ ${player.name} ได้การ์ด "${card.title}" (+${card.amount} 🪙)`, 'reward');
    } else if (card.type === 'pay_pot') {
      this.deductMoney(player, card.amount, null, true);
      this.addLog(`⚡ ${player.name} ได้การ์ด "${card.title}" (-${card.amount} 🪙)`, 'warn');
    } else if (card.type === 'collect_all') {
      let total = 0;
      for (const other of s.players) {
        if (other.id !== player.id && !other.bankrupt) {
          const give = Math.min(card.amount, Math.max(0, other.money));
          other.money -= give;
          total += give;
        }
      }
      player.money += total;
      extraNote = ` (รับรวม +${total} 🪙)`;
      this.addLog(`⚡ ${player.name} ได้การ์ด "${card.title}" รับรวม +${total} 🪙`, 'reward');
    } else if (card.type === 'move_start') {
      player.position = 0;
      player.money += 200;
      this.addLog(`⚡ ${player.name} วาร์ปกลับจุดเริ่มต้น +200 🪙`, 'reward');
    } else if (card.type === 'move_to') {
      player.position = card.target;
      if (card.target === 12) {
        const reward = Math.max(100, s.pot);
        player.money += reward;
        s.pot = 100;
        extraNote = ` (รับ +${reward} 🪙)`;
        this.addLog(`⚡ ${player.name} วาร์ปไปสวนสนุกความรู้ +${reward} 🪙`, 'reward');
      }
    } else if (card.type === 'move_steps') {
      const oldPos = player.position;
      player.position = (player.position + card.steps) % BOARD_TILES.length;
      if (player.position < oldPos) {
        player.money += 200;
        extraNote = ' (ผ่านจุดเริ่มต้น +200 🪙!)';
      }
      this.addLog(`⚡ ${player.name} เดินหน้า ${card.steps} ช่องไป "${BOARD_TILES[player.position].name}"`, 'move');
    }

    s.phase = 'card_event';
    s.pendingCard = {
      icon: '⚡',
      title: card.title,
      desc: card.desc + extraNote,
      color: '#f59e0b'
    };

    if (this.checkGameOver()) return;
    this.emit();
    this.scheduleBotIfNeeded();
  }

  actionSubmitAnswer(choiceIndex) {
    const s = this.state;
    const p = this.getCurrentPlayer();
    if (s.phase !== 'quiz' || !s.pendingQuiz) return false;

    const quiz = s.pendingQuiz;
    const q = quiz.question;
    const isTimeout = choiceIndex === -1 || choiceIndex === null || choiceIndex === undefined;
    const isCorrect = !isTimeout && choiceIndex === q.answer;

    // Record player learning stats
    p.totalAnswers += 1;
    if (!p.subjectStats[q.subject]) {
      p.subjectStats[q.subject] = { correct: 0, total: 0 };
    }
    p.subjectStats[q.subject].total += 1;
    if (isCorrect) {
      p.correctAnswers += 1;
      p.subjectStats[q.subject].correct += 1;
    }

    const result = {
      context: quiz.context,
      tileId: quiz.tileId,
      question: q,
      chosenIndex: choiceIndex,
      isCorrect,
      isTimeout,
      headline: isCorrect ? '🎉 ตอบถูกต้อง! เก่งมาก!' : (isTimeout ? '⏰ หมดเวลาแล้ว!' : '💡 ยังไม่ถูกนะ มาดูเฉลยกัน!'),
      outcomeText: '',
      canBuyOrUpgrade: false,
      actionPrice: 0,
      actionLabel: '',
      escapedJail: false
    };

    if (quiz.context === 'buy') {
      const tile = BOARD_TILES[quiz.tileId];
      if (isCorrect) {
        p.money += 30;
        result.actionPrice = quiz.discountPrice;
        result.outcomeText = `รับโบนัสความฉลาด +30 🪙 และสิทธิ์ซื้อ "${tile.name}" ลด 20% เหลือ ${quiz.discountPrice} 🪙!`;
        this.addLog(`✅ ${p.name} ตอบ${q.subjectInfo.short}ถูก! (+30 🪙) ได้ส่วนลดซื้อ ${tile.name}`, 'correct');
      } else {
        result.actionPrice = quiz.fullPrice;
        result.outcomeText = `สามารถซื้อ "${tile.name}" ได้ในราคาปกติ ${quiz.fullPrice} 🪙 หรือเลือกผ่านก็ได้`;
        this.addLog(`❌ ${p.name} ตอบ${q.subjectInfo.short}ผิด ที่ช่อง ${tile.name}`, 'wrong');
      }
      result.canBuyOrUpgrade = p.money >= result.actionPrice;
      result.actionLabel = `ซื้อ ${tile.name} (${result.actionPrice} 🪙)`;
    } else if (quiz.context === 'upgrade') {
      const tile = BOARD_TILES[quiz.tileId];
      const nextLv = (s.ownership[tile.id]?.level || 0) + 1;
      if (isCorrect) {
        result.actionPrice = quiz.discountPrice;
        result.outcomeText = `ยอดเยี่ยม! อัปเกรด "${tile.name}" เป็นระดับ ${nextLv} ลดครึ่งราคาเหลือ ${quiz.discountPrice} 🪙!`;
        this.addLog(`✅ ${p.name} ตอบ${q.subjectInfo.short}ถูก! ได้ส่วนลดอัปเกรด ${tile.name}`, 'correct');
      } else {
        result.actionPrice = quiz.fullPrice;
        result.outcomeText = `ยังอัปเกรด "${tile.name}" ได้ในราคาปกติ ${quiz.fullPrice} 🪙`;
        this.addLog(`❌ ${p.name} ตอบ${q.subjectInfo.short}ผิด (อัปเกรด ${tile.name})`, 'wrong');
      }
      result.canBuyOrUpgrade = p.money >= result.actionPrice;
      result.actionLabel = `อัปเกรดระดับ ${nextLv} (${result.actionPrice} 🪙)`;
    } else if (quiz.context === 'rent_duel') {
      const owner = s.players.find(pl => pl.id === quiz.ownerId);
      const rentToPay = isCorrect ? quiz.halfRent : quiz.fullRent;
      this.deductMoney(p, rentToPay, owner, false);
      if (isCorrect) {
        result.outcomeText = `ดวลชนะ! ลดค่าเช่า 50% จ่ายให้ ${quiz.ownerName} เพียง ${rentToPay} 🪙!`;
        this.addLog(`⚔️ ${p.name} ตอบ${q.subjectInfo.short}ถูก! ลดค่าเช่าเหลือ ${rentToPay} 🪙 ให้ ${quiz.ownerName}`, 'correct');
      } else {
        result.outcomeText = `จ่ายค่าเช่าเต็มจำนวน ${rentToPay} 🪙 ให้ ${quiz.ownerName}`;
        this.addLog(`💸 ${p.name} จ่ายค่าเช่า ${rentToPay} 🪙 ให้ ${quiz.ownerName}`, 'warn');
      }
    } else if (quiz.context === 'treasure') {
      const reward = isCorrect ? 150 : 30;
      p.money += reward;
      if (isCorrect) {
        result.outcomeText = `เปิดหีบสมบัติสำเร็จ! รับรางวัล +${reward} 🪙!`;
        this.addLog(`🎁 ${p.name} ตอบ${q.subjectInfo.short}ถูก! เปิดหีบรับ +${reward} 🪙`, 'correct');
      } else {
        result.outcomeText = `ไม่เป็นไรนะ! รับเหรียญกำลังใจ +${reward} 🪙`;
        this.addLog(`🎁 ${p.name} เปิดหีบความรู้ รับกำลังใจ +${reward} 🪙`, 'info');
      }
    } else if (quiz.context === 'tax') {
      const amount = isCorrect ? Math.round(quiz.baseAmount * 0.5) : quiz.baseAmount;
      this.deductMoney(p, amount, null, true);
      if (isCorrect) {
        result.outcomeText = `ตอบถูก! ลดค่าบริจาคกองทุนเหลือ ${amount} 🪙 (เข้ากองกลาง)`;
        this.addLog(`🏫 ${p.name} ตอบ${q.subjectInfo.short}ถูก! บริจาคกองทุน ${amount} 🪙`, 'correct');
      } else {
        result.outcomeText = `บริจาคกองทุนห้องเรียน ${amount} 🪙 (เข้ากองกลาง)`;
        this.addLog(`🏫 ${p.name} บริจาคกองทุนห้องเรียน ${amount} 🪙`, 'warn');
      }
    } else if (quiz.context === 'jail_escape') {
      if (isCorrect) {
        p.inJail = false;
        p.jailTurns = 0;
        result.escapedJail = true;
        result.outcomeText = 'เก่งมาก! ออกจากห้องสมุดทบทวนฟรี และได้ทอยลูกเต๋าในตานี้ทันที!';
        this.addLog(`🔓 ${p.name} ตอบ${q.subjectInfo.short}ถูก! ออกจากห้องสมุดฟรี!`, 'correct');
      } else {
        p.jailTurns += 1;
        if (p.jailTurns >= 2) {
          p.inJail = false;
          p.jailTurns = 0;
          result.outcomeText = 'ทบทวนครบ 2 ตาแล้ว! ตาหน้าออกเดินทางได้ตามปกติ';
        } else {
          result.outcomeText = 'ยังต้องทบทวนต่ออีก 1 ตา (ตาหน้าตอบคำถามหรือจ่าย 100 🪙 เพื่อออกได้)';
        }
        this.addLog(`📚 ${p.name} ยังอยู่ในห้องสมุดทบทวน`, 'info');
      }
    }

    s.quizResult = result;
    s.pendingQuiz = null;
    s.phase = 'quiz_result';

    if (this.checkGameOver()) return true;
    this.emit();
    this.scheduleBotIfNeeded();
    return true;
  }

  actionDecideProperty(shouldBuy) {
    const s = this.state;
    const p = this.getCurrentPlayer();
    if (s.phase !== 'quiz_result' || !s.quizResult) return false;
    const res = s.quizResult;
    if (res.context !== 'buy' && res.context !== 'upgrade') return false;

    const tile = BOARD_TILES[res.tileId];
    if (shouldBuy && p.money >= res.actionPrice) {
      p.money -= res.actionPrice;
      if (res.context === 'buy') {
        s.ownership[tile.id] = { ownerId: p.id, level: 0 };
        this.addLog(`🏡 ${p.name} ซื้อ "${tile.name}" ในราคา ${res.actionPrice} 🪙!`, 'buy');
      } else if (res.context === 'upgrade') {
        s.ownership[tile.id].level += 1;
        this.addLog(`⭐ ${p.name} อัปเกรด "${tile.name}" เป็นระดับ ${s.ownership[tile.id].level}!`, 'buy');
      }
    } else {
      this.addLog(`➡️ ${p.name} ข้ามการซื้อ/อัปเกรด "${tile.name}"`, 'info');
    }

    s.quizResult = null;
    this.nextTurn();
    return true;
  }

  actionContinue() {
    const s = this.state;
    if (s.phase === 'card_event') {
      s.pendingCard = null;
      this.nextTurn();
      return true;
    }
    if (s.phase === 'quiz_result' && s.quizResult) {
      const escaped = s.quizResult.escapedJail;
      s.quizResult = null;
      if (escaped) {
        s.phase = 'waiting_roll';
        this.emit();
        this.scheduleBotIfNeeded();
      } else {
        this.nextTurn();
      }
      return true;
    }
    return false;
  }

  deductMoney(payer, amount, recipient = null, toPot = false) {
    const s = this.state;
    const actualPaid = Math.min(amount, Math.max(0, payer.money));
    payer.money -= amount;

    if (recipient && !recipient.bankrupt) {
      recipient.money += actualPaid;
    } else if (toPot) {
      s.pot += actualPaid;
    }

    if (payer.money < 0) {
      payer.money = 0;
      payer.bankrupt = true;
      // Release properties back to bank
      for (const [tid, own] of Object.entries(s.ownership)) {
        if (own.ownerId === payer.id) {
          s.ownership[tid] = { ownerId: null, level: 0 };
        }
      }
      this.addLog(`💥 ${payer.name} เหรียญหมดและล้มละลาย! ที่ดินทั้งหมดคืนสู่ธนาคาร`, 'warn');
    }
  }

  nextTurn() {
    const s = this.state;
    if (this.checkGameOver()) return;

    const totalPlayers = s.players.length;
    let nextIdx = s.currentPlayerIndex;
    let wrapped = false;

    for (let i = 0; i < totalPlayers; i++) {
      nextIdx = (nextIdx + 1) % totalPlayers;
      if (nextIdx === 0) wrapped = true;
      if (!s.players[nextIdx].bankrupt) break;
    }

    if (wrapped) {
      s.round += 1;
      if (s.settings.maxRounds > 0 && s.round > s.settings.maxRounds) {
        this.finishGame(`ครบกำหนด ${s.settings.maxRounds} รอบแล้ว!`);
        return;
      }
    }

    s.currentPlayerIndex = nextIdx;
    s.turnCounter += 1;
    s.phase = 'waiting_roll';
    s.pendingQuiz = null;
    s.quizResult = null;
    s.pendingCard = null;
    s.lastMovePath = [];

    this.emit();
    this.scheduleBotIfNeeded();
  }

  checkGameOver() {
    const s = this.state;
    if (!s || s.phase === 'gameover') return true;
    const activePlayers = s.players.filter(p => !p.bankrupt);
    if (activePlayers.length <= 1) {
      const champ = activePlayers[0];
      this.finishGame(champ ? `${champ.name} เป็นเศรษฐีคนสุดท้ายที่เหลืออยู่!` : 'จบการแข่งขัน!');
      return true;
    }
    return false;
  }

  forceEndGame() {
    if (!this.state || this.state.phase === 'gameover') return;
    this.finishGame('จบเกมและสรุปผลคะแนนรวม!');
  }

  finishGame(reason) {
    this.destroy();
    const s = this.state;
    const rankings = s.players
      .map(p => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        color: p.color,
        isBot: p.isBot,
        bankrupt: p.bankrupt,
        money: p.money,
        properties: this.countOwnedProperties(p.id),
        netWorth: p.bankrupt ? 0 : this.computeNetWorth(p),
        correctAnswers: p.correctAnswers,
        totalAnswers: p.totalAnswers,
        subjectStats: p.subjectStats
      }))
      .sort((a, b) => {
        if (a.bankrupt !== b.bankrupt) return a.bankrupt ? 1 : -1;
        if (b.netWorth !== a.netWorth) return b.netWorth - a.netWorth;
        return b.correctAnswers - a.correctAnswers;
      });

    s.phase = 'gameover';
    s.pendingQuiz = null;
    s.quizResult = null;
    s.pendingCard = null;
    s.winnerSummary = {
      matchId: s.matchId,
      reason,
      mode: s.settings.mode,
      gradeLevel: s.settings.gradeLevel,
      roundsPlayed: Math.min(s.round, s.settings.maxRounds || s.round),
      winnerName: rankings[0]?.name || '-',
      rankings
    };
    this.addLog(`🏆 จบเกม! ผู้ชนะคือ ${rankings[0]?.name} (ทรัพย์สินรวม ${rankings[0]?.netWorth} 🪙)`, 'reward');
    this.emit();
  }

  // ---- AI Bot Automation ----
  scheduleBotIfNeeded() {
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (!this.state || this.state.phase === 'gameover') return;
    const current = this.getCurrentPlayer();
    if (!current || !current.isBot) return;

    const phase = this.state.phase;
    const delay = phase === 'quiz' ? 1400 : 1000;

    this.botTimer = setTimeout(() => {
      if (!this.state || this.state.phase === 'gameover') return;
      const p = this.getCurrentPlayer();
      if (!p || !p.isBot) return;

      if (this.state.phase === 'waiting_roll') {
        if (p.inJail) {
          this.actionJailQuiz();
        } else {
          this.actionRollDice();
        }
      } else if (this.state.phase === 'quiz' && this.state.pendingQuiz) {
        // Bot answers with ~72% accuracy for a fun, balanced challenge
        const q = this.state.pendingQuiz.question;
        const willBeRight = Math.random() < 0.72;
        let choice = q.answer;
        if (!willBeRight) {
          const wrongs = [0, 1, 2, 3].filter(i => i !== q.answer);
          choice = wrongs[Math.floor(Math.random() * wrongs.length)];
        }
        this.actionSubmitAnswer(choice);
      } else if (this.state.phase === 'quiz_result' && this.state.quizResult) {
        const res = this.state.quizResult;
        if (res.context === 'buy' || res.context === 'upgrade') {
          // Bot buys if it keeps at least 120 coins reserve (or always if cheap)
          const shouldBuy = res.canBuyOrUpgrade && (p.money - res.actionPrice >= 80 || res.actionPrice <= 140);
          this.actionDecideProperty(shouldBuy);
        } else {
          this.actionContinue();
        }
      } else if (this.state.phase === 'card_event') {
        this.actionContinue();
      }
    }, delay);
  }
}
