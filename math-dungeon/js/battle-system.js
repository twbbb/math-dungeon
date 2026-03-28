/**
 * 自动战斗系统
 * - 普通战斗：全自动回合制，双方互扣血
 * - Boss 战：纯自动回合（无格挡做题）
 * - 战斗加速：每超过2回合加速2倍，最多加速10倍
 * - 战后：双倍奖励知识挑战（可选）
 */
const BattleSystem = {
  // 当前战斗状态
  current: null,
  autoInterval: null,
  timerInterval: null,
  questionStartTime: 0,
  isProcessing: false,
  _bossChargeActive: false,
  _isFinalBossVictory: false,
  _speedMultiplier: 1, // 当前战斗速度倍率

  // 战后奖励相关
  _postBattle: null, // { baseGold, baseExp, rewardType, correctCount, totalQuestions, currentQuestion }

  /**
   * 开始战斗
   * @param {object} monsterData - 怪物数据
   * @param {boolean} isBoss - 是否Boss
   */
  start(monsterData, isBoss = false) {
    this.current = {
      monster: { ...monsterData },
      monsterHp: monsterData.hp,
      monsterMaxHp: monsterData.hp,
      isBoss,
      bossId: null,
      turnCount: 0,
      bossCharging: false,
      questionData: null,
      hpBeforeBattle: GameState.player.hp, // 记录战前HP
    };

    // 记录bossId以便胜利后播放对应剧情
    if (isBoss) {
      for (const key in GameData.bosses) {
        if (GameData.bosses[key].name === monsterData.name) {
          this.current.bossId = key;
          break;
        }
      }
    }
    this.isProcessing = false;
    this._bossChargeActive = false;
    this._speedMultiplier = 1; // 重置速度倍率

    // 切换到战斗界面
    SoundManager.playBattleStart();
    // 切换BGM为战斗音乐
    if (isBoss) {
      SoundManager.startBossBgm();
    } else {
      SoundManager.startBattleBgm();
    }
    Utils.switchScreen('screen-battle');

    // 隐藏口算题区（自动战斗不需要）
    document.getElementById('battle-question').style.display = 'none';

    // 更新怪物和玩家信息
    this._updateEnemyUI();
    this._updatePlayerUI();

    // 开始自动战斗
    this._startAutoBattle();
  },

  /**
   * 开始自动战斗循环
   */
  _startAutoBattle() {
    // 延迟 0.2s 开始第一回合
    setTimeout(() => {
      this._doAutoTurn();
    }, 200);
  },

  /**
   * 执行一个自动回合
   */
  _doAutoTurn() {
    if (!this.current) return;

    this.current.turnCount++;

    // 每超过3回合加速2倍，最多加速10倍
    if (this.current.turnCount > 3) {
      const extraRounds = this.current.turnCount - 3;
      // 每3回合翻一倍：回合4-6 → 2x，回合7-9 → 4x，回合10-12 → 8x，回合13+ → 10x
      const doublings = Math.floor(extraRounds / 3) + 1;
      this._speedMultiplier = Math.min(10, Math.pow(2, doublings));
    }

    // 显示加速提示
    if (this._speedMultiplier > 1) {
      const speedHint = document.getElementById('speed-hint');
      if (speedHint) {
        speedHint.style.display = 'block';
        speedHint.textContent = `⚡ ${this._speedMultiplier}倍速战斗！`;
        speedHint.className = 'speed-hint speed-fast';
      }
    }

    // 自动回合：玩家先手攻击 → 怪物反击
    this._autoPlayerAttack();
  },

  /**
   * 获取经过加速的延迟值
   */
  _getDelay(baseMs) {
    return Math.max(30, Math.round(baseMs / this._speedMultiplier));
  },

  /**
   * 自动：玩家攻击
   */
  _autoPlayerAttack() {
    const playerSprite = document.getElementById('player-sprite');
    const enemySprite = document.getElementById('enemy-sprite');

    playerSprite.classList.add('attacking');
    SoundManager.playPlayerAttack();
    Utils.showSlashEffect('⚔️');

    setTimeout(() => {
      playerSprite.classList.remove('attacking');
      enemySprite.classList.add('hurt');

      // 计算伤害：玩家ATK - 怪物DEF（防御≥攻击时伤害为0）
      const playerAtk = GameState.getTotalAtk();
      const monsterDef = this.current.monster.def || 0;
      const damage = Math.max(0, playerAtk - monsterDef);

      this.current.monsterHp = Math.max(0, this.current.monsterHp - damage);
      const isCrit = damage >= playerAtk * 1.3;
      Utils.showDamageNumber('enemy-damage-container', `-${damage}`, isCrit ? 'critical' : 'damage');
      this._updateEnemyUI();

      setTimeout(() => {
        enemySprite.classList.remove('hurt');

        // 检查怪物是否死亡
        if (this.current.monsterHp <= 0) {
          this._onVictory();
          return;
        }

        // 怪物反击
        setTimeout(() => this._autoEnemyAttack(), this._getDelay(150));
      }, this._getDelay(200));
    }, this._getDelay(180));
  },

  /**
   * 自动：怪物攻击
   */
  _autoEnemyAttack() {
    if (!this.current) return;

    const enemySprite = document.getElementById('enemy-sprite');
    const playerSprite = document.getElementById('player-sprite');

    // 检查是否Boss蓄力回合
    const isBoss = this.current.isBoss;
    const chargeEvery = this.current.monster.chargeEvery || 0;
    const isChargeRound = isBoss && chargeEvery > 0 && (this.current.turnCount % chargeEvery === 0);

    // 计算本回合怪物攻击力（蓄力回合翻倍）
    let effectiveAtk = this.current.monster.atk;
    if (isChargeRound) {
      effectiveAtk = this.current.monster.atk * 2;
    }

    // 检查护盾（护盾可挡多次，每次减免50%伤害）
    const hasShield = GameState.player.shieldCount > 0;
    if (hasShield) {
      GameState.player.shieldCount--;
      // 护盾减免50%伤害（对原始攻击力减半后再计算）
      effectiveAtk = Math.floor(effectiveAtk * 0.5);
      SoundManager.playShieldBlock();
      const shieldLeft = GameState.player.shieldCount;
      Utils.showDamageNumber('player-damage-container',
        `🛡️ 护盾减免! (剩${shieldLeft}次)`, 'block');

      // 如果减免后攻击力为0，跳过这次伤害
      if (effectiveAtk <= 0) {
        setTimeout(() => {
          if (!this.current) return;
          setTimeout(() => this._doAutoTurn(), this._getDelay(150));
        }, this._getDelay(200));
        return;
      }
    }

    enemySprite.classList.add('attacking');

    // 蓄力回合显示特效
    if (isChargeRound) {
      Utils.showSlashEffect('⚡');
    }

    setTimeout(() => {
      enemySprite.classList.remove('attacking');
      playerSprite.classList.add('hurt');
      SoundManager.playEnemyAttack();

      // 使用effectiveAtk计算伤害（绕过takeDamage的DEF计算，因为已在这里处理）
      const playerDef = GameState.getTotalDef();
      const actualDmg = Math.max(0, effectiveAtk - playerDef);
      GameState.player.hp = Math.max(0, GameState.player.hp - actualDmg);

      const dmgLabel = isChargeRound ? `⚡-${actualDmg}` : `-${actualDmg}`;
      const dmgType = isChargeRound ? 'critical' : 'damage';
      Utils.showDamageNumber('player-damage-container', dmgLabel, dmgType);

      if (isChargeRound) {
        Utils.toast(`⚡ ${this.current.monster.name} 发动了蓄力攻击！`);
      }

      this._updatePlayerUI();

      setTimeout(() => {
        playerSprite.classList.remove('hurt');

        // 检查玩家是否死亡
        if (GameState.isDead()) {
          this._onDefeat();
          return;
        }

        // 下一回合
        setTimeout(() => this._doAutoTurn(), this._getDelay(150));
      }, this._getDelay(200));
    }, this._getDelay(180));
  },

  // ========== 选择题UI（战后双倍奖励用） ==========

  _showChoiceMode(choices) {
    const choicesEl = document.getElementById('answer-choices');
    const inputEl = document.getElementById('answer-input');
    choicesEl.style.display = 'grid';
    inputEl.style.display = 'none';

    const btns = choicesEl.querySelectorAll('.choice-btn');
    btns.forEach((btn, i) => {
      btn.textContent = choices[i];
      btn.className = 'choice-btn';
      btn.disabled = false;
    });
  },

  _disableAnswerUI() {
    document.querySelectorAll('.choice-btn').forEach(b => b.disabled = true);
  },

  // ========== 战斗结束 ==========

  /**
   * 战斗胜利
   */
  _onVictory() {
    clearInterval(this.timerInterval);
    clearInterval(this.autoInterval);
    SoundManager.playBattleVictory();
    // 战斗结束后恢复地图BGM
    SoundManager.startMapBgm();
    GameState.stats.kills++;

    const monster = this.current.monster;
    const isBoss = this.current.isBoss;

    // Boss战胜利：标记Boss死亡，解锁楼梯
    if (isBoss && typeof Game !== 'undefined') {
      if (Game._currentBossEntity) {
        Game._currentBossEntity.alive = false;
        Game._currentBossEntity = null;
      }
      if (Game.mapData) {
        Game.mapData.bossAlive = false;
      }
    }

    // 计算基础奖励
    const goldReward = Utils.randInt(monster.gold[0], monster.gold[1]);
    const expReward = monster.exp;

    // 先发基础奖励
    GameState.player.gold += goldReward;
    const expResult = GameState.addExp(expReward);

    // 构建胜利界面 HTML
    const rewardsEl = document.getElementById('victory-rewards');
    let html = `<div class="reward-item">💰 +${goldReward} 金币</div>`;
    html += `<div class="reward-item">⭐ +${expReward} 经验</div>`;

    if (expResult.leveledUp) {
      SoundManager.playLevelUp();
      for (const r of expResult.results) {
        html += `<div class="reward-item">🎉 升级！Lv.${r.level}（❤️+${r.hpUp} ⚔️+${r.atkUp} 🛡️+${r.defUp}）</div>`;
      }
    }

    // 检查是否最终 Boss
    if (isBoss && GameState.player.floor >= 8) {
      html += `<div class="reward-item" style="font-size:1.2em;margin-top:8px;">🏆 击败了最终Boss！</div>`;
      this._isFinalBossVictory = true;
    } else {
      this._isFinalBossVictory = false;
    }

    rewardsEl.innerHTML = html;

    // 保存战后奖励数据，用于双倍奖励
    this._postBattle = {
      baseGold: goldReward,
      baseExp: expReward,
      rewardType: null,     // 'gold' or 'exp'，玩家选择后赋值
      correctCount: 0,
      totalQuestions: 3,
      currentQuestion: 0,
      isFinalBoss: this._isFinalBossVictory,
    };

    // 显示双倍奖励按钮（只要不是最终Boss通关，都可以做题）
    const doubleRewardSection = document.getElementById('double-reward-section');
    const victContinueBtn = document.getElementById('btn-victory-continue');
    if (doubleRewardSection && victContinueBtn) {
      if (this._isFinalBossVictory) {
        doubleRewardSection.style.display = 'none';
        victContinueBtn.style.display = 'block';
      } else {
        doubleRewardSection.style.display = 'block';
        victContinueBtn.style.display = 'none';
      }
    }

    // 显示胜利弹窗（Boss战先播剧情）
    const bossId = isBoss ? (this.current ? this.current.bossId : null) : null;
    const bossWinStory = bossId ? bossId + '_win' : null;

    this.current = null;

    if (bossWinStory && !this._isFinalBossVictory && StorySystem.stories[bossWinStory]) {
      StorySystem.play(bossWinStory, () => {
        Utils.showModal('modal-battle-win');
      });
    } else {
      Utils.showModal('modal-battle-win');
    }
  },

  /**
   * 战斗失败
   */
  _onDefeat() {
    clearInterval(this.timerInterval);
    clearInterval(this.autoInterval);
    SoundManager.playBattleDefeat();
    // 战斗失败，停止BGM
    SoundManager.stopBgm();
    this.current = null;

    if (typeof Game !== 'undefined') {
      Game.gameOver();
    }
  },

  // ========== 战后双倍奖励：知识挑战 ==========

  /**
   * 玩家选择奖励类型（金币/经验），开始做题
   */
  startDoubleReward(type) {
    if (!this._postBattle) return;
    this._postBattle.rewardType = type; // 'gold' or 'exp'
    this._postBattle.correctCount = 0;
    this._postBattle.currentQuestion = 0;
    this._postBattle.results = []; // 每题结果: 'correct' | 'wrong' | 'timeout'

    // 隐藏胜利弹窗
    Utils.hideModal('modal-battle-win');

    // 显示做题面板
    const panel = document.getElementById('double-reward-panel');
    if (panel) {
      panel.style.display = 'flex';
    }

    // 更新选择的奖励类型标题
    const typeLabel = document.getElementById('dr-reward-type');
    if (typeLabel) {
      typeLabel.textContent = type === 'gold' ? '💰 双倍金币挑战' : '⭐ 双倍经验挑战';
    }

    // 初始化状态栏
    this._updateDRStatusBar();

    // 出第一题
    this._nextDRQuestion();
  },

  /**
   * 出下一道双倍奖励题
   */
  _nextDRQuestion() {
    if (!this._postBattle) return;
    this._postBattle.currentQuestion++;

    const q = MathEngine.generate(GameState.difficulty, GameState.player.floor, 'battle');
    this._postBattle.questionData = q;

    // 更新题目UI
    document.getElementById('dr-question-text').textContent = q.question;

    // 更新状态栏
    this._updateDRStatusBar();

    // 显示选项
    const choicesEl = document.getElementById('dr-choices');
    const btns = choicesEl.querySelectorAll('.dr-choice-btn');
    btns.forEach((btn, i) => {
      btn.textContent = q.choices[i];
      btn.className = 'dr-choice-btn';
      btn.disabled = false;
    });

    // 启动15秒计时
    this._startDRTimer(15);

    GameState.stats.questionsTotal++;
  },

  /**
   * 双倍奖励：选择答案
   */
  onDRChoiceClick(index) {
    if (!this._postBattle || !this._postBattle.questionData) return;

    clearInterval(this._drTimerInterval);

    const chosen = this._postBattle.questionData.choices[index];
    const correct = chosen === this._postBattle.questionData.answer;

    // 高亮
    const btns = document.querySelectorAll('.dr-choice-btn');
    btns.forEach((btn, i) => {
      btn.disabled = true;
      if (this._postBattle.questionData.choices[i] === this._postBattle.questionData.answer) {
        btn.classList.add('correct');
      }
    });
    if (!correct) {
      btns[index].classList.add('wrong');
    }

    if (correct) {
      this._postBattle.correctCount++;
      this._postBattle.results.push('correct');
      GameState.stats.questionsCorrect++;
      SoundManager.playCorrect();
    } else {
      this._postBattle.results.push('wrong');
      SoundManager.playWrong();
    }

    // 更新状态栏
    this._updateDRStatusBar();

    // 延迟后出下一题或结算
    setTimeout(() => {
      if (this._postBattle.currentQuestion >= this._postBattle.totalQuestions) {
        this._settleDR();
      } else {
        this._nextDRQuestion();
      }
    }, 800);
  },

  /**
   * 双倍奖励：超时
   */
  _onDRTimeout() {
    if (!this._postBattle) return;

    // 记录超时
    this._postBattle.results.push('timeout');

    // 禁用按钮
    document.querySelectorAll('.dr-choice-btn').forEach(b => b.disabled = true);

    // 高亮正确答案
    const btns = document.querySelectorAll('.dr-choice-btn');
    btns.forEach((btn, i) => {
      if (this._postBattle.questionData.choices[i] === this._postBattle.questionData.answer) {
        btn.classList.add('correct');
      }
    });

    // 更新状态栏
    this._updateDRStatusBar();

    setTimeout(() => {
      if (this._postBattle.currentQuestion >= this._postBattle.totalQuestions) {
        this._settleDR();
      } else {
        this._nextDRQuestion();
      }
    }, 800);
  },

  /**
   * 双倍奖励计时器
   */
  _drTimerInterval: null,
  _startDRTimer(seconds) {
    const timerBar = document.getElementById('dr-timer-bar');
    if (!timerBar) return;
    timerBar.style.width = '100%';
    timerBar.classList.remove('urgent');

    let remaining = seconds;
    const interval = 100;

    clearInterval(this._drTimerInterval);
    this._drTimerInterval = setInterval(() => {
      remaining -= interval / 1000;
      const pct = Math.max(0, (remaining / seconds) * 100);
      timerBar.style.width = pct + '%';

      if (remaining < 3) {
        timerBar.classList.add('urgent');
      }

      if (remaining <= 0) {
        clearInterval(this._drTimerInterval);
        this._onDRTimeout();
      }
    }, interval);
  },

  /**
   * 更新双倍奖励状态栏（收益、答题进度圆点、剩余题数）
   */
  _updateDRStatusBar() {
    if (!this._postBattle) return;
    const pb = this._postBattle;

    // 更新收益显示
    const earningsEl = document.getElementById('dr-earnings');
    if (earningsEl) {
      const isGold = pb.rewardType === 'gold';
      const base = isGold ? pb.baseGold : pb.baseExp;
      // 根据当前答对数计算预期额外收益
      let pct = 0;
      if (pb.correctCount === 1) pct = 0.2;
      else if (pb.correctCount === 2) pct = 0.5;
      else if (pb.correctCount >= 3) pct = 1.0;
      const earned = Math.ceil(base * pct);
      const icon = isGold ? '💰' : '⭐';

      if (earned > 0) {
        earningsEl.textContent = `${icon} +${earned} ${isGold ? '金币' : '经验'}`;
        earningsEl.classList.add('has-earnings');
      } else {
        earningsEl.textContent = `${icon} +0`;
        earningsEl.classList.remove('has-earnings');
      }
    }

    // 更新圆点进度
    const dots = document.querySelectorAll('#dr-dots .dr-dot');
    dots.forEach((dot, i) => {
      dot.className = 'dr-dot';
      if (i < pb.results.length) {
        // 已完成的题
        dot.classList.add(pb.results[i]);
      } else if (i === pb.currentQuestion - 1) {
        // 当前题
        dot.classList.add('active');
      }
    });

    // 更新剩余题数
    const remainingEl = document.getElementById('dr-remaining');
    if (remainingEl) {
      const remaining = pb.totalQuestions - pb.currentQuestion;
      if (remaining > 0) {
        remainingEl.textContent = `还剩 ${remaining} 题`;
      } else {
        const done = pb.results.length;
        if (done >= pb.totalQuestions) {
          remainingEl.textContent = `答对 ${pb.correctCount}/${pb.totalQuestions} 题 ✨`;
        } else {
          remainingEl.textContent = `最后一题！`;
        }
      }
    }
  },

  /**
   * 双倍奖励结算
   */
  _settleDR() {
    clearInterval(this._drTimerInterval);
    if (!this._postBattle) return;

    const pb = this._postBattle;
    const correct = pb.correctCount;
    const isGold = pb.rewardType === 'gold';

    // 根据答对数计算百分比
    let pct = 0;
    let emoji = '😅';
    let msg = '再接再厉！';
    if (correct === 1) {
      pct = 0.2;
      emoji = '👍';
      msg = '不错！额外 +20%';
    } else if (correct === 2) {
      pct = 0.5;
      emoji = '🔥';
      msg = '厉害！额外 +50%';
    } else if (correct === 3) {
      pct = 1.0;
      emoji = '🎉';
      msg = '完美！奖励翻倍！+100%';
    }

    // 计算额外奖励
    let extraAmount = 0;
    if (isGold) {
      extraAmount = Math.ceil(pb.baseGold * pct);
      GameState.player.gold += extraAmount;
    } else {
      extraAmount = Math.ceil(pb.baseExp * pct);
      const expResult = GameState.addExp(extraAmount);
      // 如果又升级了
      if (expResult.leveledUp) {
        for (const r of expResult.results) {
          Utils.toast(`🎉 升级！Lv.${r.level}`);
        }
      }
    }

    // 显示结算
    const panel = document.getElementById('double-reward-panel');
    const questionArea = document.getElementById('dr-question-area');
    const resultArea = document.getElementById('dr-result');

    if (questionArea) questionArea.style.display = 'none';
    if (resultArea) {
      resultArea.style.display = 'flex';

      const resultEmoji = document.getElementById('dr-result-emoji');
      const resultMsg = document.getElementById('dr-result-msg');
      const resultDetail = document.getElementById('dr-result-detail');

      if (resultEmoji) resultEmoji.textContent = emoji;
      if (resultMsg) resultMsg.textContent = msg;
      if (resultDetail) {
        if (correct === 0) {
          resultDetail.textContent = '答对 0/3 题，没有额外奖励';
        } else {
          const typeText = isGold ? `💰 +${extraAmount} 金币` : `⭐ +${extraAmount} 经验`;
          resultDetail.textContent = `答对 ${correct}/3 题！${typeText}`;
        }
      }
    }

    this._postBattle = null;
  },

  /**
   * 关闭双倍奖励面板，回到地图
   */
  closeDR() {
    clearInterval(this._drTimerInterval);
    const panel = document.getElementById('double-reward-panel');
    if (panel) panel.style.display = 'none';

    // 重置面板状态
    const questionArea = document.getElementById('dr-question-area');
    const resultArea = document.getElementById('dr-result');
    if (questionArea) questionArea.style.display = 'flex';
    if (resultArea) resultArea.style.display = 'none';

    // 重置状态栏圆点
    const dots = document.querySelectorAll('#dr-dots .dr-dot');
    dots.forEach(dot => dot.className = 'dr-dot');

    // 重置收益显示
    const earningsEl = document.getElementById('dr-earnings');
    if (earningsEl) {
      earningsEl.textContent = '+0';
      earningsEl.classList.remove('has-earnings');
    }

    this._postBattle = null;
  },

  /**
   * 跳过双倍奖励
   */
  skipDoubleReward() {
    this._postBattle = null;
  },

  // ========== UI更新 ==========

  _updateEnemyUI() {
    if (!this.current) return;
    const m = this.current;

    // 名字显示（保留emoji在名字前面做文字标识）
    document.getElementById('enemy-name').textContent =
      `${m.monster.emoji} ${m.monster.name}`;

    // 战斗界面的大图标使用图片
    const emojiEl = document.getElementById('enemy-emoji');
    if (emojiEl) {
      emojiEl.innerHTML = '';
      const imgEl = GameData.createMonsterImg(m.monster, 80);
      imgEl.classList.add('battle-monster-img');
      emojiEl.appendChild(imgEl);
    }

    const pct = Math.max(0, (m.monsterHp / m.monsterMaxHp) * 100);
    document.getElementById('enemy-hp-bar').style.width = pct + '%';
    document.getElementById('enemy-hp-text').textContent =
      `${m.monsterHp}/${m.monsterMaxHp}`;

    document.getElementById('enemy-battle-atk').textContent = m.monster.atk;
    document.getElementById('enemy-battle-def').textContent = m.monster.def || 0;
  },

  _updatePlayerUI() {
    const p = GameState.player;
    const maxHp = this.current ? this.current.hpBeforeBattle : p.hp;
    const pct = Math.max(0, Math.min(100, (p.hp / maxHp) * 100));

    const bar = document.getElementById('player-hp-bar');
    bar.style.width = pct + '%';
    document.getElementById('player-hp-text').textContent = `❤️ ${p.hp}/${maxHp}`;
    document.getElementById('battle-atk').textContent = GameState.getTotalAtk();
    document.getElementById('battle-def').textContent = GameState.getTotalDef();

    if (pct > 50) {
      bar.style.background = 'linear-gradient(90deg, var(--hp-green), #66ff66)';
    } else if (pct > 20) {
      bar.style.background = 'linear-gradient(90deg, var(--hp-yellow), #ffcc00)';
    } else {
      bar.style.background = 'linear-gradient(90deg, var(--hp-red), #ff6666)';
    }
  },

  /**
   * 清理
   */
  cleanup() {
    clearInterval(this.timerInterval);
    clearInterval(this.autoInterval);
    clearInterval(this._drTimerInterval);
    this.current = null;
    this._postBattle = null;
    this.isProcessing = false;
  }
};
