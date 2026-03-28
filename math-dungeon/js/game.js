/**
 * 游戏主控制器
 */
const Game = {
  mapData: null,
  hiddenPuzzleQuestion: null,
  _currentBossEntity: null,  // 当前正在打的Boss entity引用

  /**
   * 初始化
   */
  init() {
    UIManager.initTitleScreen();
    UIManager.initSettings();
    UIManager.initHudClicks();
    // 同步音效设置
    SoundManager.setEnabled(GameState.settings.sound);
    SoundManager.setBgmEnabled(GameState.settings.music);
    this._bindEvents();
    // 初始化虚拟摇杆（手机触摸控制）
    Joystick.init();
    Utils.switchScreen('screen-title');
    // 预加载怪物图片
    GameData.preloadImages();
  },

  /**
   * 绑定所有事件
   */
  _bindEvents() {
    // ---- 标题界面 ----
    document.getElementById('btn-new-game').addEventListener('click', () => {
      Utils.switchScreen('screen-difficulty');
    });

    document.getElementById('btn-continue').addEventListener('click', () => {
      if (GameState.load()) {
        this.mapData = GameState.currentMap;
        // 先切换屏幕让视口可见，再渲染地图确保居中计算正确
        Utils.switchScreen('screen-map');
        if (this.mapData) {
          MapRenderer.render(this.mapData);
        }
        this.updateHUD();
        SoundManager.startMapBgm();
        Utils.toast('📜 继续冒险！');
      } else {
        Utils.toast('❌ 存档读取失败');
      }
    });

    document.getElementById('btn-settings').addEventListener('click', () => {
      Utils.switchScreen('screen-settings');
    });

    document.getElementById('btn-settings-back').addEventListener('click', () => {
      Utils.switchScreen('screen-title');
    });

    document.getElementById('btn-back-title').addEventListener('click', () => {
      Utils.switchScreen('screen-title');
    });

    // ---- 难度选择 ----
    document.querySelectorAll('.diff-card').forEach(card => {
      card.addEventListener('click', () => {
        const diff = card.dataset.difficulty;
        this.startNewGame(diff);
      });
    });

    // ---- 战斗胜利 → 双倍奖励入口 ----
    document.getElementById('btn-dr-gold').addEventListener('click', () => {
      BattleSystem.startDoubleReward('gold');
    });

    document.getElementById('btn-dr-exp').addEventListener('click', () => {
      BattleSystem.startDoubleReward('exp');
    });

    document.getElementById('btn-dr-skip').addEventListener('click', () => {
      BattleSystem.skipDoubleReward();
      Utils.hideModal('modal-battle-win');

      if (BattleSystem._isFinalBossVictory) {
        BattleSystem._isFinalBossVictory = false;
        this._onGameComplete();
        return;
      }

      Utils.switchScreen('screen-map');
      this.updateHUD();
      this.refreshMap();
      this._autoSave();
    });

    // ---- 胜利弹窗继续按钮（最终Boss通关时显示） ----
    document.getElementById('btn-victory-continue').addEventListener('click', () => {
      Utils.hideModal('modal-battle-win');

      if (BattleSystem._isFinalBossVictory) {
        BattleSystem._isFinalBossVictory = false;
        this._onGameComplete();
        return;
      }

      Utils.switchScreen('screen-map');
      this.updateHUD();
      this.refreshMap();
      this._autoSave();
    });

    // ---- 双倍奖励做题面板：选择答案 ----
    document.querySelectorAll('.dr-choice-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.index);
        BattleSystem.onDRChoiceClick(idx);
      });
    });

    // ---- 双倍奖励结算后继续 ----
    document.getElementById('btn-dr-continue').addEventListener('click', () => {
      BattleSystem.closeDR();

      if (BattleSystem._isFinalBossVictory) {
        BattleSystem._isFinalBossVictory = false;
        this._onGameComplete();
        return;
      }

      Utils.switchScreen('screen-map');
      this.updateHUD();
      this.refreshMap();
      this._autoSave();
    });

    // ---- 宝箱界面 ----
    document.getElementById('btn-chest-submit').addEventListener('click', () => {
      ChestSystem.submit();
    });

    document.getElementById('chest-input-answer').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') ChestSystem.submit();
    });

    // ---- 商店界面 ----
    document.getElementById('btn-shop-leave').addEventListener('click', () => {
      ShopSystem.leave();
    });

    // ---- 砍价 ----
    document.getElementById('btn-bargain-submit').addEventListener('click', () => {
      ShopSystem.submitBargain();
    });

    document.getElementById('bargain-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') ShopSystem.submitBargain();
    });

    // ---- 游戏结束 ----
    document.getElementById('btn-restart').addEventListener('click', () => {
      Utils.hideModal('modal-gameover');
      Utils.switchScreen('screen-difficulty');
    });

    document.getElementById('btn-go-title').addEventListener('click', () => {
      Utils.hideModal('modal-gameover');
      Utils.switchScreen('screen-title');
      UIManager.initTitleScreen();
    });

    // ---- 过关 ----
    document.getElementById('btn-next-floor').addEventListener('click', () => {
      Utils.hideModal('modal-floor-clear');
      this._goToNextFloor();
    });

    document.getElementById('btn-stay-floor').addEventListener('click', () => {
      Utils.hideModal('modal-floor-clear');
      // 恢复楼梯格子：玩家站在楼梯上选择留在本层，需要把格子类型还原为楼梯
      this.mapData.grid[GameState.player.y][GameState.player.x] = MapGenerator.STAIRS;
      MapRenderer.refresh(this.mapData);
      Utils.toast('🔄 继续探索本层！');
    });

    // ---- 传送门选择 ----
    document.getElementById('btn-portal-use').addEventListener('click', () => {
      Utils.hideModal('modal-portal');
      if (this._pendingPortal) {
        this._doPortalTeleport(this._pendingPortal.doorEntity, this._pendingPortal.nextDoor, this._pendingPortal.doorX, this._pendingPortal.doorY);
        this._pendingPortal = null;
      }
    });

    document.getElementById('btn-portal-walk').addEventListener('click', () => {
      Utils.hideModal('modal-portal');
      if (this._pendingPortal) {
        this._doPortalWalkThrough(this._pendingPortal.doorEntity, this._pendingPortal.doorX, this._pendingPortal.doorY);
        this._pendingPortal = null;
      }
    });

    // ---- 隐藏墙壁答题弹窗 ----
    document.querySelectorAll('.hidden-choice-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.index);
        this._onHiddenChoiceClick(idx);
      });
    });

    document.getElementById('btn-hidden-submit').addEventListener('click', () => {
      this._onHiddenInputSubmit();
    });

    document.getElementById('hidden-input-answer').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this._onHiddenInputSubmit();
    });

    document.getElementById('btn-hidden-cancel').addEventListener('click', () => {
      this._onHiddenCancel();
    });

    // ---- 键盘移动 ----
    document.addEventListener('keydown', (e) => {
      if (!this.mapData) return;
      const screen = document.querySelector('.screen.active');
      if (!screen || screen.id !== 'screen-map') return;

      let dx = 0, dy = 0;
      switch (e.key) {
        case 'ArrowUp': case 'w': case 'W': dy = -1; break;
        case 'ArrowDown': case 's': case 'S': dy = 1; break;
        case 'ArrowLeft': case 'a': case 'A': dx = -1; break;
        case 'ArrowRight': case 'd': case 'D': dx = 1; break;
        default: return;
      }
      e.preventDefault();
      this._movePlayer(dx, dy);
    });
  },

  /**
   * 开始新游戏
   */
  startNewGame(difficulty) {
    SoundManager.playClick();
    GameState.newGame(difficulty);
    MapGenerator.resetSizeCache();
    // 播放开场剧情，结束后进入地图
    StorySystem.play('opening', () => {
      Utils.switchScreen('screen-map');
      this._generateFloor();
      this.updateHUD();
      SoundManager.startMapBgm();
      Utils.toast('⚔️ 冒险开始！');
      this._autoSave();
    });
  },

  /**
   * 生成当前层
   */
  _generateFloor() {
    this.mapData = MapGenerator.generate(GameState.player.floor);
    GameState.player.x = this.mapData.playerStart.x;
    GameState.player.y = this.mapData.playerStart.y;
    GameState.currentMap = this.mapData;
    MapRenderer.render(this.mapData);
  },

  /**
   * 移动玩家
   */
  _movePlayer(dx, dy) {
    if (!this.mapData) return;

    const newX = GameState.player.x + dx;
    const newY = GameState.player.y + dy;

    // 边界检查
    if (newX < 0 || newX >= this.mapData.width || newY < 0 || newY >= this.mapData.height) return;

    const targetCell = this.mapData.grid[newY][newX];

    // 墙壁不能走
    if (targetCell === MapGenerator.WALL) return;

    // 传送门 - 弹出选择框让用户决定是否使用钥匙传送
    if (targetCell === MapGenerator.DOOR) {
      const doorEntity = this.mapData.entities.find(e => e.x === newX && e.y === newY && e.type === 'door');
      if (doorEntity && doorEntity.locked) {
        // 终点最近传送门 — 不消失，直接提示已到达
        if (doorEntity.isEndPortal) {
          SoundManager.playPortalAppear();
          Utils.toast('🌟 已到达离终点最近的传送门！继续前进吧！');
          // 终点门不消失，玩家直接走过
          // 清除旧位置（考虑楼梯和终点门）
          const stairsEnt0 = this.mapData.entities.find(
            e => e.type === 'stairs' && e.x === GameState.player.x && e.y === GameState.player.y
          );
          const endPortalEnt0 = this.mapData.entities.find(
            e => e.type === 'door' && e.x === GameState.player.x && e.y === GameState.player.y && e.isEndPortal && e.locked
          );
          if (stairsEnt0) {
            this.mapData.grid[GameState.player.y][GameState.player.x] = MapGenerator.STAIRS;
          } else if (endPortalEnt0) {
            this.mapData.grid[GameState.player.y][GameState.player.x] = MapGenerator.DOOR;
          } else {
            this.mapData.grid[GameState.player.y][GameState.player.x] = MapGenerator.FLOOR;
          }
          // 玩家移动到门的位置（门格保持为DOOR，玩家覆盖显示）
          GameState.player.x = newX;
          GameState.player.y = newY;
          this.mapData.grid[newY][newX] = MapGenerator.PLAYER;
          MapGenerator.revealFog(this.mapData, newX, newY);
          MapRenderer.refresh(this.mapData);
          this.updateHUD();
          this._autoSave();
          return;
        }

        // 分支传送门 — 传送到最近的主路径传送门
        if (!doorEntity.onMainPath && doorEntity.teleportToMainIdx !== undefined) {
          const mainDoors = this.mapData.entities
            .filter(e => e.type === 'door' && e.locked && e.onMainPath)
            .sort((a, b) => a.portalOrder - b.portalOrder);
          const targetDoor = mainDoors[doorEntity.teleportToMainIdx] || mainDoors[mainDoors.length - 1];

          if (targetDoor) {
            SoundManager.playPortalAppear();
            this._showPortalChoice(doorEntity, targetDoor, newX, newY);
            return;
          } else {
            // 没有可用的主路径门，直接走过
            doorEntity.locked = false;
            this.mapData.grid[newY][newX] = MapGenerator.FLOOR;
            SoundManager.playDoorOpen();
          }
        }

        // 主路径传送门 — 传送到下一个离终点更近的主路径门
        if (doorEntity.onMainPath) {
          const mainDoors = this.mapData.entities
            .filter(e => e.type === 'door' && e.locked && e.onMainPath)
            .sort((a, b) => a.portalOrder - b.portalOrder);

          // 找比当前门 portalOrder 更大的（离终点更近的）下一个主路径门
          const nextDoor = mainDoors.find(d => d.portalOrder > doorEntity.portalOrder);

          if (!nextDoor) {
            // 没有更近的门了，门消失，玩家正常走过
            doorEntity.locked = false;
            this.mapData.grid[newY][newX] = MapGenerator.FLOOR;
            SoundManager.playDoorOpen();
            // 不return，让玩家正常移动到这个位置
          } else {
            // 弹出选择框：是否使用钥匙传送
            SoundManager.playPortalAppear();
            this._showPortalChoice(doorEntity, nextDoor, newX, newY);
            return;
          }
        }
      }
    }

    // 隐藏墙壁 - 点击触发解谜
    if (targetCell === MapGenerator.HIDDEN) {
      SoundManager.playHiddenWall();
      this._interactHidden(newX, newY);
      return;
    }

    // 移动前清除旧位置（如果脚下是楼梯则恢复为楼梯，如果是终点传送门则恢复为传送门）
    const stairsEntity = this.mapData.entities.find(
      e => e.type === 'stairs' && e.x === GameState.player.x && e.y === GameState.player.y
    );
    const endPortalEntity = this.mapData.entities.find(
      e => e.type === 'door' && e.x === GameState.player.x && e.y === GameState.player.y && e.isEndPortal && e.locked
    );
    if (stairsEntity) {
      this.mapData.grid[GameState.player.y][GameState.player.x] = MapGenerator.STAIRS;
    } else if (endPortalEntity) {
      this.mapData.grid[GameState.player.y][GameState.player.x] = MapGenerator.DOOR;
    } else {
      this.mapData.grid[GameState.player.y][GameState.player.x] = MapGenerator.FLOOR;
    }

    // 交互检查
    const entity = this.mapData.entities.find(e => e.x === newX && e.y === newY);

    if (targetCell === MapGenerator.ENEMY && entity && entity.alive) {
      const monsterData = GameData.monsters[entity.monsterId];
      if (!monsterData) {
        // 防御性：找不到怪物数据时跳过战斗
        entity.alive = false;
        this.mapData.grid[newY][newX] = MapGenerator.FLOOR;
        Utils.toast('❓ 怪物消失了...');
        this.updateHUD();
        return;
      }

      // 检查攻击力：玩家攻击力 ≤ 怪物防御力时无法造成伤害，阻止战斗
      const mDef = monsterData.def || 0;
      if (GameState.getTotalAtk() <= mDef) {
        SoundManager.playBlocked();
        Utils.toast(`💪 怪物太强了！你的攻击力(${GameState.getTotalAtk()})无法突破它的防御(${mDef})，先提升实力再来吧！`);
        return;
      }

      // 进入战斗
      GameState.player.x = newX;
      GameState.player.y = newY;
      this.mapData.grid[newY][newX] = MapGenerator.PLAYER;
      MapGenerator.revealFog(this.mapData, newX, newY);
      MapRenderer.refresh(this.mapData);

      entity.alive = false;
      BattleSystem.start({ ...monsterData }, false);
      return;
    }

    if (targetCell === MapGenerator.BOSS && entity && entity.alive) {
      const bossData = GameData.bosses[entity.monsterId];

      // 检查攻击力：玩家攻击力 ≤ Boss防御力时无法造成伤害，阻止战斗
      const bossDef = bossData ? (bossData.def || 0) : 0;
      if (bossData && GameState.getTotalAtk() <= bossDef) {
        SoundManager.playBlocked();
        Utils.toast(`💪 Boss太强了！你的攻击力(${GameState.getTotalAtk()})无法突破它的防御(${bossDef})，先提升实力再来吧！`);
        return;
      }

      // Boss战
      GameState.player.x = newX;
      GameState.player.y = newY;
      this.mapData.grid[newY][newX] = MapGenerator.PLAYER;
      MapGenerator.revealFog(this.mapData, newX, newY);
      MapRenderer.refresh(this.mapData);

      // 记录当前Boss entity，战斗胜利后再标记死亡
      this._currentBossEntity = entity;

      // Boss战前对话
      const storyKey = entity.monsterId; // boss_1, boss_2, boss_3, boss_final
      if (StorySystem.stories[storyKey]) {
        SoundManager.playBossAppear();
        StorySystem.play(storyKey, () => {
          BattleSystem.start({ ...bossData }, true);
        });
      } else {
        BattleSystem.start({ ...bossData }, true);
      }
      return;
    }

    if (targetCell === MapGenerator.CHEST && entity && !entity.opened) {
      SoundManager.playChestFind();
      GameState.player.x = newX;
      GameState.player.y = newY;
      this.mapData.grid[newY][newX] = MapGenerator.PLAYER;
      MapGenerator.revealFog(this.mapData, newX, newY);
      MapRenderer.refresh(this.mapData);

      ChestSystem.open(entity);
      return;
    }

    if (targetCell === MapGenerator.SHOP) {
      // 商店嵌在墙壁中，不能走进去，而是在旁边触发进入商店
      SoundManager.playShopEnter();
      ShopSystem.open();
      return;
    }

    if (targetCell === MapGenerator.STAIRS) {
      // Boss层：Boss还活着不能进楼梯
      if (this.mapData.bossAlive) {
        const bossEntity = this.mapData.entities.find(e => e.type === 'boss' && e.alive);
        if (bossEntity) {
          SoundManager.playBlocked();
          Utils.toast('⚠️ 必须先击败Boss才能进入下一层！');
          return;
        }
      }

      GameState.player.x = newX;
      GameState.player.y = newY;
      this.mapData.grid[newY][newX] = MapGenerator.PLAYER;
      MapGenerator.revealFog(this.mapData, newX, newY);
      MapRenderer.refresh(this.mapData);

      this._showFloorClear();
      return;
    }

    // 地面拾取物（钥匙、血瓶等）
    if (targetCell === MapGenerator.PICKUP) {
      const pickupEntity = this.mapData.entities.find(e => e.x === newX && e.y === newY && e.type === 'pickup' && !e.collected);
      if (pickupEntity) {
        SoundManager.playPickup();
        pickupEntity.collected = true;
        // 获取物品数据并应用效果
        const itemData = GameData.items[pickupEntity.pickupId];
        if (itemData) {
          if (itemData.effect === 'heal') {
            GameState.heal(itemData.value);
          } else if (itemData.effect === 'yellow_key') {
            GameState.player.yellowKeys += itemData.value;
            GameState.player.keys = GameState.player.yellowKeys + GameState.player.redKeys;
          } else if (itemData.effect === 'red_key') {
            GameState.player.redKeys += itemData.value;
            GameState.player.keys = GameState.player.yellowKeys + GameState.player.redKeys;
          } else if (itemData.effect === 'shield') {
            GameState.player.shieldCount = (GameState.player.shieldCount || 0) + 3;
          }
          Utils.toast(`${itemData.emoji} 拾取了 ${itemData.name}！`);
        }
      }
      // 拾取后继续移动到该位置（当作地板）
    }

    // 普通移动
    SoundManager.playStep();
    GameState.player.x = newX;
    GameState.player.y = newY;
    this.mapData.grid[newY][newX] = MapGenerator.PLAYER;

    MapGenerator.revealFog(this.mapData, newX, newY);
    MapRenderer.refresh(this.mapData);
    this.updateHUD();
  },

  /**
   * 地图格子点击
   */
  onMapCellClick(x, y) {
    if (!this.mapData) return;

    // 只能点击相邻格子
    const px = GameState.player.x;
    const py = GameState.player.y;
    const dx = x - px;
    const dy = y - py;

    if (Math.abs(dx) + Math.abs(dy) === 1) {
      this._movePlayer(dx, dy);
    } else {
      // 非相邻格子 — 如果有真实之眼，点击怪物/Boss可以查看属性
      if (GameState.player.hasEyeOfTruth) {
        this._showMonsterInfo(x, y);
      }
    }
  },

  /**
   * 显示怪物信息面板（真实之眼功能）
   * 包括怪物属性和预计战斗掉血
   */
  _showMonsterInfo(x, y) {
    if (!this.mapData) return;

    const cell = this.mapData.grid[y] && this.mapData.grid[y][x];
    if (cell !== MapGenerator.ENEMY && cell !== MapGenerator.BOSS) return;

    // 检查迷雾（看不到的怪物不显示）
    if (this.mapData.fog && this.mapData.fog[y] && this.mapData.fog[y][x]) return;

    const entity = this.mapData.entities.find(e => e.x === x && e.y === y && (e.type === 'enemy' || e.type === 'boss') && e.alive);
    if (!entity) return;

    const isBoss = cell === MapGenerator.BOSS;
    const monsterData = isBoss ? GameData.bosses[entity.monsterId] : GameData.monsters[entity.monsterId];
    if (!monsterData) return;

    // 计算战斗伤害预测
    const playerAtk = GameState.getTotalAtk();
    const playerDef = GameState.getTotalDef();
    const playerHp = GameState.player.hp;

    const mHp = monsterData.hp;
    const mAtk = monsterData.atk;
    const mDef = monsterData.def || 0;
    const chargeEvery = monsterData.chargeEvery || 0; // Boss蓄力间隔

    // 玩家每回合对怪伤害（防御≥攻击时为0）
    const playerDmgPerHit = Math.max(0, playerAtk - mDef);
    // 怪物普通攻击每回合对玩家伤害（防御≥攻击时为0）
    const monsterDmgPerHit = Math.max(0, mAtk - playerDef);
    // Boss蓄力攻击伤害
    const chargeDmgPerHit = chargeEvery > 0 ? Math.max(0, mAtk * 2 - playerDef) : 0;

    // 攻击力不足：无法造成伤害
    const cantDamage = playerDmgPerHit <= 0;

    // 需要几回合打死怪物
    const roundsToKill = cantDamage ? Infinity : Math.ceil(mHp / playerDmgPerHit);

    // 计算怪物总伤害（考虑蓄力回合）
    let totalPlayerDmg = 0;
    if (!cantDamage) {
      const monsterAttacks = Math.max(0, roundsToKill - 1); // 玩家先手
      if (chargeEvery > 0) {
        // Boss：分别计算蓄力回合和普通回合的伤害
        let chargeHits = 0;
        let normalHits = 0;
        for (let r = 1; r <= monsterAttacks; r++) {
          if (r % chargeEvery === 0) chargeHits++;
          else normalHits++;
        }
        totalPlayerDmg = normalHits * monsterDmgPerHit + chargeHits * chargeDmgPerHit;
      } else {
        totalPlayerDmg = monsterAttacks * monsterDmgPerHit;
      }
    } else {
      totalPlayerDmg = Infinity;
    }

    // 战斗后剩余HP
    const hpAfter = cantDamage ? 0 : Math.max(0, playerHp - totalPlayerDmg);
    const canWin = !cantDamage && hpAfter > 0;

    // 构建弹窗内容
    const modal = document.getElementById('modal-monster-info');
    if (!modal) return;

    document.getElementById('mi-name').textContent = `${monsterData.emoji} ${monsterData.name}${isBoss ? ' 👑' : ''}`;

    // 怪物图片
    const imgContainer = document.getElementById('mi-img');
    imgContainer.innerHTML = '';
    if (monsterData.img) {
      const img = GameData.createMonsterImg(monsterData, isBoss ? 64 : 56);
      if (isBoss) img.classList.add('boss-img');
      imgContainer.appendChild(img);
    } else {
      imgContainer.innerHTML = `<span style="font-size:56px">${monsterData.emoji}</span>`;
    }

    document.getElementById('mi-hp').textContent = mHp;
    document.getElementById('mi-atk').textContent = mAtk;
    document.getElementById('mi-def').textContent = mDef;

    // 战斗预测
    const predEl = document.getElementById('mi-prediction');
    if (cantDamage) {
      predEl.innerHTML = `
        <div class="mi-pred-row">
          <span>你的伤害</span><span>每回合 <b>0</b></span>
        </div>
        <div class="mi-pred-row">
          <span>怪物伤害</span><span>每回合 <b>${monsterDmgPerHit}</b></span>
        </div>
        ${chargeEvery > 0 ? `<div class="mi-pred-row"><span>⚡ 蓄力攻击</span><span>每${chargeEvery}回合 <b>${chargeDmgPerHit}</b></span></div>` : ''}
        <div class="mi-pred-row mi-pred-result mi-pred-lose">
          <span>💪 无法击杀</span>
          <span><b>攻击力(${playerAtk}) ≤ 防御(${mDef})</b></span>
        </div>
        <div class="mi-pred-row mi-pred-result mi-pred-lose">
          <span>⚠️ 需要提升攻击力才能挑战</span>
        </div>
      `;
    } else {
      predEl.innerHTML = `
        <div class="mi-pred-row">
          <span>你的伤害</span><span>每回合 <b>${playerDmgPerHit}</b></span>
        </div>
        <div class="mi-pred-row">
          <span>怪物伤害</span><span>每回合 <b>${monsterDmgPerHit}</b></span>
        </div>
        ${chargeEvery > 0 ? `<div class="mi-pred-row"><span>⚡ 蓄力攻击</span><span>每${chargeEvery}回合 <b>${chargeDmgPerHit}</b></span></div>` : ''}
        <div class="mi-pred-row">
          <span>击杀回合</span><span><b>${roundsToKill}</b> 回合</span>
        </div>
        <div class="mi-pred-row mi-pred-result ${canWin ? 'mi-pred-win' : 'mi-pred-lose'}">
          <span>${canWin ? '✅ 预计掉血' : '💀 预计阵亡'}</span>
          <span><b>${canWin ? `-${totalPlayerDmg} HP` : `血量不足 (差${totalPlayerDmg - playerHp + 1})`}</b></span>
        </div>
        ${canWin ? `<div class="mi-pred-row mi-pred-after"><span>战后剩余</span><span>❤️ <b>${hpAfter}</b></span></div>` : ''}
      `;
    }

    Utils.showModal('modal-monster-info');
  },

  /**
   * 显示传送门选择弹窗 — 让用户决定是否使用钥匙传送
   */
  _showPortalChoice(doorEntity, nextDoor, doorX, doorY) {
    const hasKey = GameState.player.yellowKeys > 0;
    const keyCount = GameState.player.yellowKeys;

    // 保存待定的传送信息
    this._pendingPortal = { doorEntity, nextDoor, doorX, doorY };

    // 更新弹窗内容
    const descEl = document.getElementById('portal-modal-desc');
    const infoEl = document.getElementById('portal-modal-info');
    const useBtn = document.getElementById('btn-portal-use');

    // 所有传送门统一提示
    descEl.innerHTML = `消耗 <b>1 个传送石</b> 可瞬移到离终点更近的传送门`;
    infoEl.innerHTML = `🔮 当前传送石：<b>${keyCount}</b> 个`;

    if (hasKey) {
      useBtn.disabled = false;
      useBtn.textContent = '🔮 使用传送石';
      useBtn.className = 'btn btn-portal';
    } else {
      useBtn.disabled = true;
      useBtn.textContent = '🔒 没有传送石';
      useBtn.className = 'btn btn-portal btn-disabled';
    }

    Utils.showModal('modal-portal');
  },

  /**
   * 执行传送门传送（用传送石）
   */
  _doPortalTeleport(doorEntity, nextDoor, doorX, doorY) {
    if (GameState.player.yellowKeys <= 0) {
      Utils.toast('🔒 传送石不足！');
      return;
    }

    GameState.player.yellowKeys--;
    GameState.player.keys = GameState.player.yellowKeys + GameState.player.redKeys;

    // 清除旧位置（考虑楼梯和终点门）
    const stairsEnt = this.mapData.entities.find(
      e => e.type === 'stairs' && e.x === GameState.player.x && e.y === GameState.player.y
    );
    const endPortalEntOld = this.mapData.entities.find(
      e => e.type === 'door' && e.x === GameState.player.x && e.y === GameState.player.y && e.isEndPortal && e.locked
    );
    if (stairsEnt) {
      this.mapData.grid[GameState.player.y][GameState.player.x] = MapGenerator.STAIRS;
    } else if (endPortalEntOld) {
      this.mapData.grid[GameState.player.y][GameState.player.x] = MapGenerator.DOOR;
    } else {
      this.mapData.grid[GameState.player.y][GameState.player.x] = MapGenerator.FLOOR;
    }

    // 当前门消失，变成地板
    doorEntity.locked = false;
    this.mapData.grid[doorY][doorX] = MapGenerator.FLOOR;

    // 目标门：如果是终点门则不消失，否则消失
    if (nextDoor.isEndPortal) {
      // 终点门不消失，玩家站上去显示为玩家，离开后恢复为门
      Utils.toast(`🌟 传送成功！已到达离终点最近的传送门！(剩余传送石 ${GameState.player.yellowKeys} 个)`);
    } else {
      nextDoor.locked = false;
      this.mapData.grid[nextDoor.y][nextDoor.x] = MapGenerator.FLOOR;
      Utils.toast(`🌀 传送成功！瞬移到更近的位置！(剩余传送石 ${GameState.player.yellowKeys} 个)`);
    }

    // 传送玩家到目标门位置
    GameState.player.x = nextDoor.x;
    GameState.player.y = nextDoor.y;
    this.mapData.grid[nextDoor.y][nextDoor.x] = MapGenerator.PLAYER;

    SoundManager.playPortalTeleport();
    MapGenerator.revealFog(this.mapData, nextDoor.x, nextDoor.y);
    MapRenderer.refresh(this.mapData);
    this.updateHUD();
    this._autoSave();
  },

  /**
   * 不传送，直接走过传送门（非终点门消失变地板，终点门保留）
   */
  _doPortalWalkThrough(doorEntity, doorX, doorY) {
    // 清除旧位置（考虑终点门恢复）
    const stairsEnt = this.mapData.entities.find(
      e => e.type === 'stairs' && e.x === GameState.player.x && e.y === GameState.player.y
    );
    const endPortalEnt = this.mapData.entities.find(
      e => e.type === 'door' && e.x === GameState.player.x && e.y === GameState.player.y && e.isEndPortal && e.locked
    );
    if (stairsEnt) {
      this.mapData.grid[GameState.player.y][GameState.player.x] = MapGenerator.STAIRS;
    } else if (endPortalEnt) {
      this.mapData.grid[GameState.player.y][GameState.player.x] = MapGenerator.DOOR;
    } else {
      this.mapData.grid[GameState.player.y][GameState.player.x] = MapGenerator.FLOOR;
    }

    // 非终点门消失变成地板
    if (!doorEntity.isEndPortal) {
      doorEntity.locked = false;
      this.mapData.grid[doorY][doorX] = MapGenerator.FLOOR;
    }

    // 玩家移动到门的位置
    GameState.player.x = doorX;
    GameState.player.y = doorY;
    this.mapData.grid[doorY][doorX] = MapGenerator.PLAYER;

    Utils.toast('🚶 跳过传送，继续步行探索');
    MapGenerator.revealFog(this.mapData, doorX, doorY);
    MapRenderer.refresh(this.mapData);
    this.updateHUD();
    this._autoSave();
  },

  /**
   * 隐藏墙壁交互 — 弹出自定义答题弹窗
   */
  _interactHidden(x, y) {
    const entity = this.mapData.entities.find(e => e.x === x && e.y === y && e.type === 'hidden');
    if (!entity || entity.solved) return;

    // 生成解谜题目
    const q = MathEngine.generate(GameState.difficulty, GameState.player.floor, 'puzzle');
    this.hiddenPuzzleQuestion = { q, entity, x, y };

    GameState.stats.questionsTotal++;

    // 显示自定义答题弹窗
    this._showHiddenPuzzleModal(q);
  },

  /**
   * 显示隐藏墙壁答题弹窗
   */
  _showHiddenPuzzleModal(q) {
    document.getElementById('hidden-puzzle-question').textContent = q.question;

    // 判断答题模式
    const mode = document.getElementById('select-mode').value;
    const useChoice = (mode === 'choice') || (mode === 'mixed' && Math.random() < 0.5);

    const choicesEl = document.getElementById('hidden-puzzle-choices');
    const inputEl = document.getElementById('hidden-puzzle-input');

    if (useChoice) {
      choicesEl.style.display = 'grid';
      inputEl.style.display = 'none';

      // 填入选项
      const btns = choicesEl.querySelectorAll('.hidden-choice-btn');
      btns.forEach((btn, i) => {
        btn.textContent = q.choices[i];
        btn.className = 'hidden-choice-btn'; // 重置样式
        btn.disabled = false;
      });
    } else {
      choicesEl.style.display = 'none';
      inputEl.style.display = 'flex';
      const inputField = document.getElementById('hidden-input-answer');
      inputField.value = '';
      setTimeout(() => inputField.focus(), 100);
    }

    Utils.showModal('modal-hidden-puzzle');
  },

  /**
   * 隐藏墙壁答题 — 选择题点击
   */
  _onHiddenChoiceClick(index) {
    if (!this.hiddenPuzzleQuestion) return;
    const { q } = this.hiddenPuzzleQuestion;
    const selected = q.choices[index];

    // 禁用所有按钮
    const btns = document.querySelectorAll('.hidden-choice-btn');
    btns.forEach(btn => { btn.disabled = true; });

    // 标记正确/错误
    btns.forEach((btn, i) => {
      if (q.choices[i] === q.answer) btn.classList.add('correct');
    });

    if (selected === q.answer) {
      // 答对
      SoundManager.playCorrect();
      setTimeout(() => {
        Utils.hideModal('modal-hidden-puzzle');
        this._onHiddenPuzzleCorrect();
      }, 600);
    } else {
      SoundManager.playWrong();
      btns[index].classList.add('wrong');
      setTimeout(() => {
        Utils.hideModal('modal-hidden-puzzle');
        this._onHiddenPuzzleWrong();
      }, 800);
    }
  },

  /**
   * 隐藏墙壁答题 — 输入模式提交
   */
  _onHiddenInputSubmit() {
    if (!this.hiddenPuzzleQuestion) return;
    const { q } = this.hiddenPuzzleQuestion;
    const inputField = document.getElementById('hidden-input-answer');
    const val = parseInt(inputField.value, 10);

    if (isNaN(val)) return; // 空输入忽略

    if (val === q.answer) {
      SoundManager.playCorrect();
      Utils.hideModal('modal-hidden-puzzle');
      this._onHiddenPuzzleCorrect();
    } else {
      SoundManager.playWrong();
      Utils.hideModal('modal-hidden-puzzle');
      this._onHiddenPuzzleWrong();
    }
  },

  /**
   * 隐藏墙壁答题 — 放弃
   */
  _onHiddenCancel() {
    Utils.hideModal('modal-hidden-puzzle');
    this.hiddenPuzzleQuestion = null;
  },

  /**
   * 隐藏墙壁答对 — 发放奖励
   */
  _onHiddenPuzzleCorrect() {
    if (!this.hiddenPuzzleQuestion) return;
    const { entity, x, y } = this.hiddenPuzzleQuestion;
    this.hiddenPuzzleQuestion = null;

    GameState.stats.questionsCorrect++;
    entity.solved = true;
    // 答对后恢复成普通墙壁（不再是隐藏墙壁，奖励已领取）
    this.mapData.grid[y][x] = MapGenerator.WALL;
    MapRenderer.refresh(this.mapData);
    Utils.toast('✨ 解开了墙壁的秘密！获得了隐藏宝物！');

    // 奖励：固定掉落2个物品
    const tier = Math.min(4, GameData.getChestTier(GameState.player.floor) + 1);
    const dropDisplays = [];
    for (let di = 0; di < 2; di++) {
      const drop = GameData.rollDrop(tier);
      if (drop.type === 'gold') {
        GameState.player.gold += drop.amount;
      } else if (drop.type === 'equip') {
        const result = GameState.absorbEquip(drop.id);
        let boostText = [];
        if (result && result.atk > 0) boostText.push(`⚔️+${result.atk}`);
        if (result && result.def > 0) boostText.push(`🛡️+${result.def}`);
        if (result && result.hp > 0) boostText.push(`❤️+${result.hp}`);
        if (result && result.vision > 0) boostText.push(`🔭+${result.vision}`);
        drop.display += ` → ${boostText.join(' ')}`;
      } else if (drop.type === 'special') {
        // 特殊道具直接生效
        const specialItem = GameData.specialItems[drop.id];
        if (specialItem) {
          if (specialItem.effect === 'reveal_enemy') {
            if (GameState.player.hasEyeOfTruth) {
              GameState.player.gold += 20;
              Utils.toast('👁️‍🗨️ 已拥有真实之眼，转化为 💰+20 金币');
            } else {
              GameState.player.hasEyeOfTruth = true;
              Utils.toast('👁️‍🗨️ 获得真实之眼！点击怪物可查看属性！');
            }
          } else if (specialItem.effect === 'reveal_map') {
            for (let ry = 0; ry < this.mapData.height; ry++) {
              for (let rx = 0; rx < this.mapData.width; rx++) {
                this.mapData.fog[ry][rx] = false;
                if (this.mapData.visited) this.mapData.visited[ry][rx] = true;
              }
            }
            this.refreshMap();
          } else if (specialItem.effect === 'reveal_stairs') {
            const stairsEnt = this.mapData.entities.find(e => e.type === 'stairs');
            if (stairsEnt) {
              for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                  const rx = stairsEnt.x + dx, ry = stairsEnt.y + dy;
                  if (rx >= 0 && rx < this.mapData.width && ry >= 0 && ry < this.mapData.height) {
                    this.mapData.fog[ry][rx] = false;
                    if (this.mapData.visited) this.mapData.visited[ry][rx] = true;
                  }
                }
              }
              this.refreshMap();
              Utils.toast('🧭 楼梯罗盘生效！楼梯位置已显示在地图上！');
            }
          }
        }
      } else {
        // 消耗品直接生效
        const itemData = GameData.items[drop.id];
        if (itemData) {
          if (itemData.effect === 'heal') {
            GameState.heal(itemData.value);
          } else if (itemData.effect === 'yellow_key') {
            GameState.player.yellowKeys += itemData.value;
            GameState.player.keys = GameState.player.yellowKeys + GameState.player.redKeys;
          } else if (itemData.effect === 'red_key') {
            GameState.player.redKeys += itemData.value;
            GameState.player.keys = GameState.player.yellowKeys + GameState.player.redKeys;
          } else if (itemData.effect === 'key') {
            // 兼容旧数据
            if (Math.random() < 0.5) {
              GameState.player.yellowKeys += itemData.value;
            } else {
              GameState.player.redKeys += itemData.value;
            }
            GameState.player.keys = GameState.player.yellowKeys + GameState.player.redKeys;
          } else if (itemData.effect === 'shield') {
            GameState.player.shieldCount = (GameState.player.shieldCount || 0) + 3;
          } else if (itemData.effect === 'damage') {
            GameState.player.baseAtk += 3;
          }
        }
      }
      dropDisplays.push(drop.display);
    }
    Utils.toast(`🎁 获得: ${dropDisplays.join('、')}`);
    this.updateHUD();
    this._autoSave();
  },

  /**
   * 隐藏墙壁答错
   */
  _onHiddenPuzzleWrong() {
    if (!this.hiddenPuzzleQuestion) return;
    const { q } = this.hiddenPuzzleQuestion;
    this.hiddenPuzzleQuestion = null;
    Utils.toast(`❌ 答错了！正确答案是 ${q.answer}`);
  },

  /**
   * 显示过关界面
   */
  _showFloorClear() {
    SoundManager.playFloorClear();
    GameState.stats.floorsCleared++;
    const floor = GameState.player.floor;

    // 每层不同的过关提示语
    const floorHints = {
      1: '🌱 你迈出了勇者的第一步！',
      2: '💀 骷髅王已被击败，地牢更深处传来了奇怪的声响……',
      3: '⚔️ 怪物越来越强了，但你也在成长！',
      4: '🕸️ 蜘蛛女皇的蛛网已散，空气中弥漫着灼热的气息……',
      5: '🔥 前方的空气开始变得灼热，似乎有什么巨大的生物在沉睡。',
      6: '🐲 魔龙已被击败！暗影魔王的气息越来越近了！',
      7: '⚡ 最深处就在前方，黑暗中传来魔王的低语……',
    };
    const hint = floorHints[floor] || '继续前进吧！';

    const content = document.getElementById('floor-clear-content');
    content.innerHTML = `
      <p>🏰 第 ${floor} 层已通过！</p>
      <p style="font-size:14px;color:var(--text-dim);margin:8px 0;">${hint}</p>
      <p>击败怪物: ${GameState.stats.kills} | 答对题目: ${GameState.stats.questionsCorrect}</p>
      <p style="margin-top:10px;">是否进入第 ${floor + 1} 层？</p>
    `;

    Utils.showModal('modal-floor-clear');
  },

  /**
   * 进入下一层
   */
  _goToNextFloor() {
    SoundManager.playNextFloor();
    GameState.player.floor++;

    if (GameState.player.floor > 8) {
      // 通关！
      this._onGameComplete();
      return;
    }

    // 每层回一点血（固定回20HP，无上限）
    const healAmount = 20;
    GameState.heal(healAmount);
    Utils.toast(`❤️ 休息恢复了 ${healAmount} HP`);

    // 确保视口可见后再生成地图
    Utils.switchScreen('screen-map');
    this._generateFloor();
    this.updateHUD();
    Utils.toast(`🏰 进入第 ${GameState.player.floor} 层！`);
    this._autoSave();
  },

  /**
   * 游戏通关
   */
  _onGameComplete() {
    SoundManager.playGameComplete();
    SoundManager.stopBgm();
    // 播放通关剧情
    StorySystem.play('ending', () => {
      const accuracy = GameState.stats.questionsTotal > 0
        ? Math.round((GameState.stats.questionsCorrect / GameState.stats.questionsTotal) * 100)
        : 0;

      document.getElementById('go-floor').textContent = '全部通关！🎉';
      document.getElementById('go-kills').textContent = GameState.stats.kills;
      document.getElementById('go-correct').textContent = GameState.stats.questionsCorrect;
      document.getElementById('go-accuracy').textContent = accuracy + '%';

      const title = document.querySelector('.gameover-title');
      title.textContent = '🎉 恭喜通关！';
      title.style.color = 'var(--gold)';

      Utils.showModal('modal-gameover');
      GameState.deleteSave();
    });
  },

  /**
   * 游戏结束
   */
  gameOver() {
    SoundManager.playGameOver();
    SoundManager.stopBgm();
    // 播放失败剧情
    StorySystem.play('defeat', () => {
      const accuracy = GameState.stats.questionsTotal > 0
        ? Math.round((GameState.stats.questionsCorrect / GameState.stats.questionsTotal) * 100)
        : 0;

      document.getElementById('go-floor').textContent = GameState.player.floor;
      document.getElementById('go-kills').textContent = GameState.stats.kills;
      document.getElementById('go-correct').textContent = GameState.stats.questionsCorrect;
      document.getElementById('go-accuracy').textContent = accuracy + '%';

      const title = document.querySelector('.gameover-title');
      title.textContent = '💀 冒险结束...';
      title.style.color = 'var(--danger)';

      Utils.showModal('modal-gameover');
      GameState.deleteSave();
    });
  },

  /**
   * 更新HUD
   */
  updateHUD() {
    UIManager.updateHUD();
  },

  /**
   * 刷新地图
   */
  refreshMap() {
    if (this.mapData) {
      MapRenderer.refresh(this.mapData);
    }
  },

  /**
   * 自动存档
   */
  _autoSave() {
    GameState.currentMap = this.mapData;
    GameState.save();
  }
};

// ========== 启动游戏 ==========
document.addEventListener('DOMContentLoaded', () => {
  Game.init();
});
