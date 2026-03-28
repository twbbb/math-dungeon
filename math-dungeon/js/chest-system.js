/**
 * 宝箱系统
 * - 有钥匙：消耗钥匙直接开宝箱
 * - 没钥匙：做3道题全对才能开
 * - 非特殊奖励：每个宝箱只有一次做题加倍机会，选一个奖励做3题，答错即失败
 */
const ChestSystem = {
  currentChest: null,
  _currentQuestion: null,

  // 做题开锁相关
  _quizQuestions: [],
  _quizIndex: 0,
  _quizCorrect: 0,
  _quizTimerInterval: null,

  // 宝箱奖励相关
  _chestDrops: null,       // 暂存掉落物品（含展示信息）
  _chestDropInfos: null,   // 每个奖励的展示html和再次获取回调

  // 做题加倍获取相关
  _drActive: false,
  _drDropIndex: -1,        // 当前做题对应的奖励索引
  _drQuestions: [],
  _drIndex: 0,
  _drCorrect: 0,
  _drTimerInterval: null,
  _drUsed: false,          // 本次宝箱是否已用过做题机会

  /**
   * 打开宝箱界面
   */
  open(entity) {
    if (entity.opened) {
      Utils.toast('📦 这个宝箱已经打开过了');
      return;
    }

    this.currentChest = entity;
    this._drActive = false;
    this._drUsed = false;

    // 切换到宝箱界面
    Utils.switchScreen('screen-chest');

    // 重置UI
    document.getElementById('chest-emoji').textContent = '🧰';
    document.getElementById('chest-emoji').className = 'chest-emoji';
    document.getElementById('chest-result').style.display = 'none';

    // 隐藏做题区和结果区
    document.querySelector('.chest-lock').style.display = 'none';

    if (GameState.player.redKeys > 0) {
      // === 有红钥匙：直接消耗红钥匙开宝箱 ===
      this._openWithKey();
    } else {
      // === 没钥匙：先让用户选择要不要做题 ===
      this._showNoKeyChoice();
    }
  },

  // ========== 有钥匙：直接开 ==========

  _openWithKey() {
    GameState.player.redKeys--;
    GameState.player.keys = GameState.player.yellowKeys + GameState.player.redKeys;

    // 显示开锁提示
    Utils.toast(`<img src="images/red_key.png" class="inline-icon"> 消耗红钥匙开启！(剩余 ${GameState.player.redKeys} 把)`);

    // 宝箱打开动画
    const chestEmoji = document.getElementById('chest-emoji');
    chestEmoji.classList.add('opening');

    setTimeout(() => {
      chestEmoji.textContent = '✨';
      chestEmoji.classList.remove('opening');
      chestEmoji.classList.add('shine');
      SoundManager.playChestOpen();

      this._showRewards();
    }, 800);
  },

  // ========== 没钥匙：显示选择界面 ==========

  _showNoKeyChoice() {
    const resultEl = document.getElementById('chest-result');
    let html = '<div style="text-align:center;">';
    html += '<div style="font-size:1.5em;margin-bottom:8px;">🔒</div>';
    html += '<div style="font-size:1.1em;font-weight:bold;color:var(--gold);margin-bottom:8px;">没有红钥匙！</div>';
    html += '<div style="color:var(--text-dim);margin-bottom:16px;">答对 <b>3道题</b> 可以开锁，答错即失败</div>';
    html += '<div style="display:flex;gap:12px;justify-content:center;">';
    html += '<button class="btn btn-gold" onclick="ChestSystem.confirmQuizUnlock()">📝 做题开锁</button>';
    html += '<button class="btn btn-secondary" onclick="ChestSystem.backToMap()">离开 →</button>';
    html += '</div>';
    html += '</div>';

    resultEl.innerHTML = html;
    resultEl.style.display = 'block';
  },

  /**
   * 确认做题开锁
   */
  confirmQuizUnlock() {
    document.getElementById('chest-result').style.display = 'none';
    this._startQuizUnlock();
  },

  // ========== 做题开锁（3题全对） ==========

  _startQuizUnlock() {
    this._quizQuestions = [];
    this._quizIndex = 0;
    this._quizCorrect = 0;

    // 生成3道题
    for (let i = 0; i < 3; i++) {
      this._quizQuestions.push(
        MathEngine.generate(GameState.difficulty, GameState.player.floor, 'chest')
      );
    }

    // 显示做题区
    const lockEl = document.querySelector('.chest-lock');
    lockEl.style.display = 'block';

    // 更新提示
    const hintEl = document.querySelector('.chest-hint');
    if (hintEl) {
      hintEl.innerHTML = '🔒 答对 <b>全部3题</b> 开锁，答错即失败！';
    }

    // 显示进度
    this._updateQuizProgress();

    // 出第一题
    this._showQuizQuestion();
  },

  _showQuizQuestion() {
    const q = this._quizQuestions[this._quizIndex];
    this._currentQuestion = q;

    document.getElementById('chest-question').textContent = q.question;
    document.getElementById('chest-input-answer').value = '';

    GameState.stats.questionsTotal++;

    // 聚焦输入框
    setTimeout(() => {
      document.getElementById('chest-input-answer').focus();
    }, 200);
  },

  _updateQuizProgress() {
    const lockLabel = document.querySelector('.lock-label');
    if (lockLabel) {
      lockLabel.textContent = `第 ${this._quizIndex + 1}/3 题`;
    }
  },

  /**
   * 提交宝箱答案（做题开锁模式）
   */
  submit() {
    const inp = document.getElementById('chest-input-answer');
    const val = parseInt(inp.value, 10);
    if (isNaN(val)) return;

    const correct = val === this._currentQuestion.answer;

    if (correct) {
      GameState.stats.questionsCorrect++;
      this._quizCorrect++;
      SoundManager.playCorrect();
      Utils.toast('✅ 答对了！');

      this._quizIndex++;

      if (this._quizIndex >= 3) {
        if (this._quizCorrect === 3) {
          this._openSuccess();
        } else {
          this._quizFail();
        }
      } else {
        this._updateQuizProgress();
        this._showQuizQuestion();
      }
    } else {
      SoundManager.playWrong();
      Utils.toast('❌ 答错了！正确答案是 ' + this._currentQuestion.answer);
      this._quizFail();
    }
  },

  _openSuccess() {
    SoundManager.playChestOpen();
    const lockIcon = document.querySelector('.lock-icon');
    if (lockIcon) lockIcon.classList.add('breaking');
    document.querySelector('.chest-lock').style.display = 'none';

    const chestEmoji = document.getElementById('chest-emoji');
    chestEmoji.classList.add('opening');

    Utils.toast('🎉 3题全对！宝箱打开了！');

    setTimeout(() => {
      chestEmoji.textContent = '✨';
      chestEmoji.classList.remove('opening');
      chestEmoji.classList.add('shine');

      this._showRewards();
    }, 800);
  },

  _quizFail() {
    Utils.toast('🔒 做题开锁失败，需要全对才能打开...');
    setTimeout(() => {
      this._backToMap();
    }, 1500);
  },

  // ========== 奖励展示（新逻辑：每个奖励可单独做题加倍获取） ==========

  _showRewards() {
    this.currentChest.opened = true;
    GameState.stats.chestsOpened++;

    const tier = GameData.getChestTier(GameState.player.floor);
    const dropCount = Utils.randInt(1, 2);
    const drops = [];

    for (let i = 0; i < dropCount; i++) {
      drops.push(GameData.rollDrop(tier));
    }

    // 保存掉落信息
    this._chestDrops = drops;
    this._chestDropInfos = [];

    let hasSpecial = false;

    // 发放奖励并记录每个奖励的展示信息
    for (let i = 0; i < drops.length; i++) {
      const drop = drops[i];
      let displayHtml = '';
      let isSpecial = false;

      if (drop.type === 'gold') {
        GameState.player.gold += drop.amount;
        displayHtml = `💰 ${drop.amount} 金币`;
      } else if (drop.type === 'equip') {
        const result = GameState.absorbEquip(drop.id);
        let boostText = [];
        if (result && result.atk > 0) boostText.push(`⚔️+${result.atk}`);
        if (result && result.def > 0) boostText.push(`🛡️+${result.def}`);
        if (result && result.hp > 0) boostText.push(`❤️+${result.hp}`);
        if (result && result.vision > 0) boostText.push(`🔭+${result.vision}`);
        displayHtml = `${drop.display} → ${boostText.join(' ')}`;
      } else if (drop.type === 'special') {
        isSpecial = true;
        hasSpecial = true;
        const specialItem = GameData.specialItems[drop.id];
        if (specialItem) {
          displayHtml = `${drop.display} <span style="color:var(--primary)">(立即生效)</span>`;
          this._applySpecialEffect(drop.id, specialItem);
        }
      } else {
        const itemData = GameData.items[drop.id];
        if (itemData && itemData.effect === 'heal') {
          GameState.heal(itemData.value);
          displayHtml = `${drop.display} → ❤️+${itemData.value} (当前 ${GameState.player.hp})`;
        } else if (itemData && itemData.effect === 'key') {
          // 随机给传送石或红钥匙
          const isYellow = Math.random() < 0.5;
          if (isYellow) {
            GameState.player.yellowKeys += itemData.value;
            displayHtml = `🔮 传送石+${itemData.value} (共 ${GameState.player.yellowKeys} 个)`;
          } else {
            GameState.player.redKeys += itemData.value;
            displayHtml = `<img src="images/red_key.png" class="inline-icon"> 红钥匙+${itemData.value} (共 ${GameState.player.redKeys} 把)`;
          }
          GameState.player.keys = GameState.player.yellowKeys + GameState.player.redKeys;
        } else if (itemData && itemData.effect === 'red_key') {
          GameState.player.redKeys += itemData.value;
          GameState.player.keys = GameState.player.yellowKeys + GameState.player.redKeys;
          displayHtml = `<img src="images/red_key.png" class="inline-icon"> 红钥匙+${itemData.value} (共 ${GameState.player.redKeys} 把)`;
        } else if (itemData && itemData.effect === 'yellow_key') {
          GameState.player.yellowKeys += itemData.value;
          GameState.player.keys = GameState.player.yellowKeys + GameState.player.redKeys;
          displayHtml = `🔮 传送石+${itemData.value} (共 ${GameState.player.yellowKeys} 个)`;
        } else if (itemData && itemData.effect === 'shield') {
          GameState.player.shieldCount = (GameState.player.shieldCount || 0) + 3;
          displayHtml = `${drop.display} → 🛡️ 护盾+3次 (共${GameState.player.shieldCount}次)！`;
        } else if (itemData && itemData.effect === 'damage') {
          GameState.player.baseAtk += 3;
          displayHtml = `${drop.display} → ⚔️+3 攻击力`;
        }
      }

      this._chestDropInfos.push({
        drop: drop,
        displayHtml: displayHtml,
        isSpecial: isSpecial,
        claimed: false  // 是否已做题加倍获取
      });
    }

    // 渲染奖励列表界面
    this._renderRewardList();

    // 隐藏做题区
    document.querySelector('.chest-lock').style.display = 'none';
  },

  /**
   * 渲染奖励列表（整个宝箱只有一次做题机会，选一个奖励加倍）
   */
  _renderRewardList() {
    const resultEl = document.getElementById('chest-result');
    let html = '<h3 style="color: var(--gold); margin-bottom: 12px;">🎁 获得奖励！</h3>';
    html += '<div class="chest-reward-list">';

    for (let i = 0; i < this._chestDropInfos.length; i++) {
      const info = this._chestDropInfos[i];
      html += '<div class="chest-reward-row">';
      html += `<div class="chest-reward-item">${info.displayHtml}</div>`;

      if (!info.isSpecial) {
        if (info.claimed) {
          // 已做题加倍获取成功
          html += `<div class="chest-dr-done">✅ 已加倍获取</div>`;
        } else if (!this._drUsed) {
          // 本宝箱还没用过做题机会，显示按钮
          html += `<button class="btn btn-gold btn-sm chest-dr-btn" onclick="ChestSystem.startDRForDrop(${i})">📝 做题加倍获取</button>`;
        }
        // _drUsed=true 且未claimed：机会已用完，不显示按钮
      }

      html += '</div>';
    }

    html += '</div>';

    // 跳过/返回按钮
    html += '<div style="text-align:center; margin-top:16px;">';
    html += '<button class="btn btn-secondary" onclick="ChestSystem.backToMap()">返回地图 →</button>';
    html += '</div>';

    resultEl.innerHTML = html;
    resultEl.style.display = 'block';
  },

  // ========== 做题加倍获取某个奖励 ==========

  startDRForDrop(dropIndex) {
    if (this._drUsed) {
      Utils.toast('⚠️ 本宝箱做题机会已用完');
      return;
    }

    this._drUsed = true;  // 标记本宝箱做题机会已用
    this._drActive = true;
    this._drDropIndex = dropIndex;
    this._drQuestions = [];
    this._drIndex = 0;
    this._drCorrect = 0;

    // 生成3道选择题
    for (let i = 0; i < 3; i++) {
      this._drQuestions.push(
        MathEngine.generate(GameState.difficulty, GameState.player.floor, 'chest')
      );
    }

    const info = this._chestDropInfos[dropIndex];

    // 替换结果区为做题界面
    const resultEl = document.getElementById('chest-result');
    resultEl.innerHTML = `
      <div class="chest-dr-quiz">
        <div class="chest-dr-header">
          <span class="chest-dr-title">📝 做题加倍获取</span>
          <span class="chest-dr-progress" id="chest-dr-progress">第 1/3 题</span>
        </div>
        <div style="color:var(--gold);margin-bottom:12px;font-size:0.95em;">
          🎯 目标：${info.displayHtml}
        </div>
        <div style="color:var(--text-dim);margin-bottom:12px;font-size:0.85em;">
          3题全对即可加倍获得此奖励！
        </div>
        <div class="chest-dr-question" id="chest-dr-question"></div>
        <div class="chest-dr-choices" id="chest-dr-choices">
          <button class="dr-choice-btn" onclick="ChestSystem.onDRChoice(0)"></button>
          <button class="dr-choice-btn" onclick="ChestSystem.onDRChoice(1)"></button>
          <button class="dr-choice-btn" onclick="ChestSystem.onDRChoice(2)"></button>
          <button class="dr-choice-btn" onclick="ChestSystem.onDRChoice(3)"></button>
        </div>
        <div class="timer-bar-wrap" style="max-width:280px;margin-top:10px;">
          <div class="timer-bar" id="chest-dr-timer-bar"></div>
        </div>
        <div class="chest-dr-dots" id="chest-dr-dots">
          <span class="dr-dot"></span>
          <span class="dr-dot"></span>
          <span class="dr-dot"></span>
        </div>
      </div>
    `;

    this._showDRQuestion();
  },

  _showDRQuestion() {
    const q = this._drQuestions[this._drIndex];

    // 更新进度
    const progressEl = document.getElementById('chest-dr-progress');
    if (progressEl) progressEl.textContent = `第 ${this._drIndex + 1}/3 题`;

    // 更新题目
    document.getElementById('chest-dr-question').textContent = q.question;

    // 更新选项
    const choicesEl = document.getElementById('chest-dr-choices');
    const btns = choicesEl.querySelectorAll('.dr-choice-btn');
    btns.forEach((btn, i) => {
      btn.textContent = q.choices[i];
      btn.className = 'dr-choice-btn';
      btn.disabled = false;
    });

    // 更新圆点
    this._updateDRDots();

    // 启动15秒计时
    this._startDRTimer(15);

    GameState.stats.questionsTotal++;
  },

  onDRChoice(index) {
    if (!this._drActive) return;

    clearInterval(this._drTimerInterval);

    const q = this._drQuestions[this._drIndex];
    const chosen = q.choices[index];
    const correct = chosen === q.answer;

    // 高亮按钮
    const btns = document.querySelectorAll('#chest-dr-choices .dr-choice-btn');
    btns.forEach((btn, i) => {
      btn.disabled = true;
      if (q.choices[i] === q.answer) btn.classList.add('correct');
    });
    if (!correct) {
      SoundManager.playWrong();
      btns[index].classList.add('wrong');
    } else {
      SoundManager.playCorrect();
    }
    // 记录结果到圆点
    const dots = document.querySelectorAll('#chest-dr-dots .dr-dot');
    if (dots[this._drIndex]) {
      dots[this._drIndex].classList.add(correct ? 'correct' : 'wrong');
    }

    if (!correct) {
      // 答错立即失败
      this._drIndex++;
      setTimeout(() => this._settleDR(), 600);
      return;
    }

    // 答对
    this._drCorrect++;
    GameState.stats.questionsCorrect++;
    this._drIndex++;

    setTimeout(() => {
      if (this._drIndex >= 3) {
        this._settleDR();
      } else {
        this._showDRQuestion();
      }
    }, 600);
  },

  _onDRTimeout() {
    if (!this._drActive) return;

    // 超时算错，立即失败
    const btns = document.querySelectorAll('#chest-dr-choices .dr-choice-btn');
    const q = this._drQuestions[this._drIndex];
    btns.forEach((btn, i) => {
      btn.disabled = true;
      if (q.choices[i] === q.answer) btn.classList.add('correct');
    });

    const dots = document.querySelectorAll('#chest-dr-dots .dr-dot');
    if (dots[this._drIndex]) {
      dots[this._drIndex].classList.add('wrong');
    }

    this._drIndex++;
    setTimeout(() => this._settleDR(), 600);
  },

  _startDRTimer(seconds) {
    const timerBar = document.getElementById('chest-dr-timer-bar');
    if (!timerBar) return;
    timerBar.style.width = '100%';
    timerBar.classList.remove('urgent');

    let remaining = seconds;
    clearInterval(this._drTimerInterval);
    this._drTimerInterval = setInterval(() => {
      remaining -= 0.1;
      const pct = Math.max(0, (remaining / seconds) * 100);
      timerBar.style.width = pct + '%';
      if (remaining < 3) timerBar.classList.add('urgent');
      if (remaining <= 0) {
        clearInterval(this._drTimerInterval);
        this._onDRTimeout();
      }
    }, 100);
  },

  _updateDRDots() {
    const dots = document.querySelectorAll('#chest-dr-dots .dr-dot');
    dots.forEach((dot, i) => {
      if (i === this._drIndex) {
        dot.classList.add('active');
      }
    });
  },

  /**
   * 做题结算：3题全对加倍获得该奖励，答错一次即失败
   */
  _settleDR() {
    clearInterval(this._drTimerInterval);
    this._drActive = false;

    const correct = this._drCorrect;
    const dropIdx = this._drDropIndex;
    const info = this._chestDropInfos[dropIdx];
    const drop = info.drop;

    const allCorrect = (correct === 3);

    if (allCorrect) {
      this._grantDrop(drop);
      info.claimed = true;
      Utils.toast('🎉 3题全对！加倍获得奖励！');
    } else {
      Utils.toast('😅 答错了，加倍获取失败');
    }

    // 短暂显示结果后回到奖励列表
    const resultEl = document.getElementById('chest-result');
    let html = '<div style="text-align:center;">';

    if (allCorrect) {
      html += '<div style="font-size:2.5em;margin-bottom:8px;">🎉</div>';
      html += '<div style="font-size:1.1em;font-weight:bold;color:var(--gold);margin-bottom:8px;">完美！加倍获得奖励！</div>';
      html += `<div style="color:var(--primary);margin-bottom:12px;">✅ ${info.displayHtml}</div>`;
    } else {
      html += '<div style="font-size:2.5em;margin-bottom:8px;">😅</div>';
      html += '<div style="font-size:1.1em;font-weight:bold;color:var(--text-dim);margin-bottom:8px;">答错了，加倍失败！</div>';
      html += '<div style="color:var(--text-dim);margin-bottom:12px;">每个宝箱只有一次做题机会</div>';
    }

    html += '</div>';
    resultEl.innerHTML = html;

    // 1.5秒后回到奖励列表
    setTimeout(() => {
      this._renderRewardList();
    }, 1500);
  },

  /**
   * 再次发放某个奖励
   */
  _grantDrop(drop) {
    if (drop.type === 'gold') {
      GameState.player.gold += drop.amount;
    } else if (drop.type === 'equip') {
      GameState.absorbEquip(drop.id);
    } else {
      const itemData = GameData.items[drop.id];
      if (itemData && itemData.effect === 'heal') {
        GameState.heal(itemData.value);
      } else if (itemData && itemData.effect === 'key') {
        // 加倍时随机给传送石/红钥匙
        if (Math.random() < 0.5) {
          GameState.player.yellowKeys += itemData.value;
        } else {
          GameState.player.redKeys += itemData.value;
        }
        GameState.player.keys = GameState.player.yellowKeys + GameState.player.redKeys;
      } else if (itemData && itemData.effect === 'yellow_key') {
        GameState.player.yellowKeys += itemData.value;
        GameState.player.keys = GameState.player.yellowKeys + GameState.player.redKeys;
      } else if (itemData && itemData.effect === 'red_key') {
        GameState.player.redKeys += itemData.value;
        GameState.player.keys = GameState.player.yellowKeys + GameState.player.redKeys;
      } else if (itemData && itemData.effect === 'shield') {
        GameState.player.shieldCount = (GameState.player.shieldCount || 0) + 3;
      } else if (itemData && itemData.effect === 'damage') {
        GameState.player.baseAtk += 3;
      }
    }
  },

  // ========== 特殊道具直接生效 ==========

  _applySpecialEffect(id, item) {
    switch (item.effect) {
      case 'reveal_enemy':
        if (GameState.player.hasEyeOfTruth) {
          GameState.player.gold += 20;
          Utils.toast('👁️‍🗨️ 已拥有真实之眼，转化为 💰+20 金币');
        } else {
          GameState.player.hasEyeOfTruth = true;
          Utils.toast('👁️‍🗨️ 获得真实之眼！点击怪物可查看属性！');
        }
        break;
      case 'reveal_map':
        if (Game.mapData) {
          for (let y = 0; y < Game.mapData.height; y++) {
            for (let x = 0; x < Game.mapData.width; x++) {
              Game.mapData.fog[y][x] = false;
              if (Game.mapData.visited) Game.mapData.visited[y][x] = true;
            }
          }
          Utils.toast('🗺️ 迷雾全部消散了！');
        }
        break;
      case 'reveal_stairs':
        if (Game.mapData) {
          const stairsEnt = Game.mapData.entities.find(e => e.type === 'stairs');
          if (stairsEnt) {
            for (let dy = -1; dy <= 1; dy++) {
              for (let dx = -1; dx <= 1; dx++) {
                const rx = stairsEnt.x + dx, ry = stairsEnt.y + dy;
                if (rx >= 0 && rx < Game.mapData.width && ry >= 0 && ry < Game.mapData.height) {
                  Game.mapData.fog[ry][rx] = false;
                  if (Game.mapData.visited) Game.mapData.visited[ry][rx] = true;
                }
              }
            }
            Utils.toast('🧭 楼梯罗盘生效！楼梯位置已显示在地图上！');
          } else {
            Utils.toast('🧭 本层没有楼梯（最终层）');
          }
        }
        break;
    }
  },

  // ========== 返回地图 ==========

  backToMap() {
    clearInterval(this._drTimerInterval);
    this._drActive = false;
    this._backToMap();
  },

  _backToMap() {
    Utils.switchScreen('screen-map');
    if (typeof Game !== 'undefined') {
      Game.updateHUD();
      Game.refreshMap();
    }
  }
};
