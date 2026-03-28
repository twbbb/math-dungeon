/**
 * 游戏状态管理
 */
const GameState = {
  // 游戏设置
  settings: {
    sound: true,
    music: true,
    answerMode: 'choice', // 'choice' | 'input' | 'mixed'
  },

  // 玩家状态
  player: {
    level: 1,
    exp: 0,
    hp: 100,
    baseAtk: 8,
    baseDef: 3,
    gold: 0,
    keys: 3,          // 保留兼容，实际用 yellowKeys/redKeys
    yellowKeys: 2,    // 传送石：激活传送门
    redKeys: 1,       // 红钥匙：开宝箱
    visionRange: 1,   // 视野范围（格数），默认1格
    floor: 1,
    x: 0,
    y: 0,
    shieldCount: 0, // 护盾剩余次数（每次减免50%伤害）
    hasEyeOfTruth: false, // 真实之眼（永久，点击怪物可查看属性）
    shopPurchases: {}, // 商店装备购买次数计数 { 装备id: 购买次数 }
  },

  // 统计
  stats: {
    kills: 0,
    questionsTotal: 0,
    questionsCorrect: 0,
    floorsCleared: 0,
    chestsOpened: 0,
  },

  // 当前地图
  currentMap: null,

  // 难度
  difficulty: 'easy',

  // ========== 方法 ==========

  /**
   * 初始化新游戏
   */
  newGame(difficulty) {
    this.difficulty = difficulty;
    this.player = {
      level: 1,
      exp: 0,
      hp: 100,
      baseAtk: 8,
      baseDef: 3,
      gold: 0,
      keys: 3,
      yellowKeys: 2,
      redKeys: 1,
      visionRange: 1,
      floor: 1,
      x: 0,
      y: 0,
      shieldCount: 0,
      hasEyeOfTruth: false,
      shopPurchases: {},
    };
    this.stats = {
      kills: 0,
      questionsTotal: 0,
      questionsCorrect: 0,
      floorsCleared: 0,
      chestsOpened: 0,
    };
  },

  /**
   * 计算总攻击力（装备已直接吸收到baseAtk）
   */
  getTotalAtk() {
    return this.player.baseAtk;
  },

  /**
   * 计算总防御力（装备已直接吸收到baseDef）
   */
  getTotalDef() {
    return this.player.baseDef;
  },

  /**
   * 吸收装备属性（直接加到基础属性上）
   * 返回吸收信息用于提示
   */
  absorbEquip(id) {
    const equip = GameData.equipment[id];
    if (!equip) return null;

    const result = { name: equip.name, emoji: equip.emoji, hp: 0, atk: 0, def: 0, vision: 0 };

    if (equip.atk > 0) {
      this.player.baseAtk += equip.atk;
      result.atk = equip.atk;
    }
    if (equip.def > 0) {
      this.player.baseDef += equip.def;
      result.def = equip.def;
    }
    // 如果装备有hp属性，也直接加
    if (equip.hp > 0) {
      this.player.hp += equip.hp;
      result.hp = equip.hp;
    }
    // 视野属性
    if (equip.vision > 0) {
      this.player.visionRange += equip.vision;
      result.vision = equip.vision;
    }

    return result;
  },

  /**
   * 增加经验值，检查升级
   */
  addExp(amount) {
    this.player.exp += amount;
    const results = [];
    let leveledUp = false;

    while (this.player.exp >= GameData.getExpForLevel(this.player.level)) {
      this.player.exp -= GameData.getExpForLevel(this.player.level);
      this.player.level++;
      const stats = GameData.getLevelUpStats();
      this.player.hp += stats.maxHp;  // 直接加血，无上限
      this.player.baseAtk += stats.atk;
      this.player.baseDef += stats.def;
      leveledUp = true;
      results.push({
        level: this.player.level,
        hpUp: stats.maxHp,
        atkUp: stats.atk,
        defUp: stats.def,
      });
    }

    return { leveledUp, results };
  },

  /**
   * 治疗（直接加血，无上限）
   */
  heal(amount) {
    this.player.hp += amount;
  },

  /**
   * 受伤
   */
  takeDamage(amount) {
    const damage = Math.max(0, amount - this.getTotalDef());
    this.player.hp = Math.max(0, this.player.hp - damage);
    return damage;
  },

  /**
   * 是否死亡
   */
  isDead() {
    return this.player.hp <= 0;
  },

  /**
   * 保存存档
   */
  save() {
    try {
      const data = {
        settings: this.settings,
        player: this.player,
        stats: this.stats,
        difficulty: this.difficulty,
        currentMap: this.currentMap,
        version: 1,
      };
      localStorage.setItem('mathDungeon_save', JSON.stringify(data));
      return true;
    } catch (e) {
      console.error('Save failed:', e);
      return false;
    }
  },

  /**
   * 加载存档
   */
  load() {
    try {
      const raw = localStorage.getItem('mathDungeon_save');
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (data.version !== 1) return false;
      this.settings = { ...this.settings, ...data.settings };
      this.player = data.player;
      this.stats = data.stats;
      this.difficulty = data.difficulty;
      this.currentMap = data.currentMap;
      return true;
    } catch (e) {
      console.error('Load failed:', e);
      return false;
    }
  },

  /**
   * 检查是否有存档
   */
  hasSave() {
    return !!localStorage.getItem('mathDungeon_save');
  },

  /**
   * 删除存档
   */
  deleteSave() {
    localStorage.removeItem('mathDungeon_save');
  }
};
