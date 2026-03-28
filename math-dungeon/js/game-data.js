/**
 * 游戏静态数据
 */
const GameData = {
  // 图片资源基础路径（本地，来源：Dungeon Crawl Stone Soup 开源像素风图片，CC0许可）
  IMG_BASE: 'images/monsters/',

  // ========== 怪物数据（平衡版） ==========
  monsters: {
    // 第 1-2 层 — 新手区
    slime: { name: '史莱姆', emoji: '🟢', img: 'amorphous/slime_creature.png', hp: 15, atk: 5, def: 1, exp: 8, gold: [4, 8] },
    bat: { name: '蝙蝠', emoji: '🦇', img: 'animals/bat.png', hp: 12, atk: 8, def: 0, exp: 10, gold: [5, 10] },
    rat: { name: '巨鼠', emoji: '🐀', img: 'animals/rat.png', hp: 20, atk: 6, def: 2, exp: 9, gold: [4, 8] },
    mushroom: { name: '毒蘑菇', emoji: '🍄', img: 'fungi_plants/wandering_mushroom.png', hp: 14, atk: 6, def: 3, exp: 8, gold: [3, 7] },
    beetle: { name: '甲虫', emoji: '🪲', img: 'animals/emperor_scorpion.png', hp: 18, atk: 5, def: 4, exp: 8, gold: [4, 8] },
    // 第 3-4 层 — 中前期
    wolf: { name: '灰狼', emoji: '🐺', img: 'animals/hound.png', hp: 25, atk: 12, def: 3, exp: 16, gold: [8, 15] },
    skeleton: { name: '骷髅兵', emoji: '💀', img: 'undead/skeletal_warrior.png', hp: 30, atk: 11, def: 5, exp: 18, gold: [9, 16] },
    spider: { name: '毒蜘蛛', emoji: '🕷️', img: 'animals/jumping_spider.png', hp: 22, atk: 14, def: 2, exp: 17, gold: [8, 15] },
    snake: { name: '毒蛇', emoji: '🐍', img: 'animals/black_mamba.png', hp: 20, atk: 13, def: 1, exp: 15, gold: [7, 13] },
    scorpion: { name: '蝎子', emoji: '🦂', img: 'animals/scorpion.png', hp: 28, atk: 11, def: 6, exp: 17, gold: [8, 14] },
    goblin: { name: '哥布林', emoji: '👺', img: 'humanoids/goblin.png', hp: 24, atk: 10, def: 4, exp: 14, gold: [10, 18] },
    // 第 5-6 层 — 中后期
    orc: { name: '兽人', emoji: '👹', img: 'humanoids/orcs/orc_warrior.png', hp: 42, atk: 18, def: 7, exp: 28, gold: [14, 24] },
    ghost: { name: '幽灵', emoji: '👻', img: 'undead/ghost.png', hp: 35, atk: 20, def: 4, exp: 30, gold: [16, 26] },
    mage: { name: '暗黑法师', emoji: '🧙', img: 'humanoids/ogre_mage.png', hp: 30, atk: 22, def: 3, exp: 32, gold: [18, 28] },
    werewolf: { name: '狼人', emoji: '🐺‍', img: 'animals/hell_hound.png', hp: 48, atk: 19, def: 6, exp: 33, gold: [16, 26] },
    golem: { name: '石魔像', emoji: '🗿', img: 'nonliving/iron_golem.png', hp: 55, atk: 15, def: 12, exp: 27, gold: [14, 24] },
    vampire: { name: '吸血鬼', emoji: '🧛', img: 'undead/vampire.png', hp: 40, atk: 20, def: 5, exp: 35, gold: [18, 28] },
    // 第 7-8 层 — 终局
    knight: { name: '暗黑骑士', emoji: '🗡️', img: 'undead/vampire_knight.png', hp: 58, atk: 22, def: 10, exp: 42, gold: [22, 36] },
    dragon_mini: { name: '幼龙', emoji: '🐉', img: 'dragons/steam_dragon.png', hp: 65, atk: 24, def: 8, exp: 48, gold: [28, 42] },
    demon: { name: '恶魔', emoji: '😈', img: 'demons/red_devil.png', hp: 52, atk: 26, def: 7, exp: 45, gold: [24, 38] },
    lich: { name: '巫妖', emoji: '☠️', img: 'undead/lich.png', hp: 48, atk: 28, def: 5, exp: 50, gold: [26, 42] },
  },

  // Boss（蓄力机制：每chargeEvery回合发动蓄力攻击，伤害=ATK×2）
  bosses: {
    boss_1: { name: '骷髅王', emoji: '☠️', img: 'undead/ancient_champion.png', hp: 80, atk: 14, def: 6, exp: 65, gold: [35, 55], chargeEvery: 4 },
    boss_2: { name: '蜘蛛女皇', emoji: '🕸️', img: 'unique/arachne.png', hp: 110, atk: 18, def: 7, exp: 90, gold: [45, 70], chargeEvery: 3 },
    boss_3: { name: '魔龙', emoji: '🐲', img: 'dragons/fire_dragon.png', hp: 160, atk: 24, def: 10, exp: 130, gold: [70, 110], chargeEvery: 3 },
    boss_final: { name: '暗影魔王', emoji: '👿', img: 'demons/shadow_demon.png', hp: 220, atk: 30, def: 14, exp: 220, gold: [120, 160], chargeEvery: 3 },
  },

  // 层→可出现怪物类型映射
  floorMonsters: {
    1: ['slime', 'bat', 'mushroom'],
    2: ['slime', 'bat', 'rat', 'beetle'],
    3: ['wolf', 'skeleton', 'rat', 'goblin'],
    4: ['wolf', 'skeleton', 'spider', 'snake', 'scorpion'],
    5: ['orc', 'ghost', 'spider', 'goblin'],
    6: ['orc', 'ghost', 'mage', 'werewolf', 'vampire'],
    7: ['knight', 'dragon_mini', 'mage', 'golem'],
    8: ['knight', 'dragon_mini', 'demon', 'lich'], // Boss层也有精英怪
  },

  // 层→Boss映射
  floorBoss: {
    2: 'boss_1',
    4: 'boss_2',
    6: 'boss_3',
    8: 'boss_final',
  },

  // ========== 装备数据 ==========
  equipment: {
    // 武器
    wooden_sword: { name: '木剑', emoji: '🗡️', type: 'weapon', atk: 3, def: 0, desc: '普通的木剑', tier: 1 },
    iron_sword: { name: '铁剑', emoji: '⚔️', type: 'weapon', atk: 6, def: 0, desc: '结实的铁剑', tier: 2 },
    magic_staff: { name: '魔法杖', emoji: '🪄', type: 'weapon', atk: 10, def: 0, desc: '蕴含魔力的法杖', tier: 3 },
    flame_sword: { name: '炎之剑', emoji: '🔥', type: 'weapon', atk: 15, def: 0, desc: '燃烧的神剑', tier: 4 },
    // 防具
    leather_armor: { name: '皮甲', emoji: '🧥', type: 'armor', atk: 0, def: 3, desc: '简单的皮甲', tier: 1 },
    chain_mail: { name: '锁子甲', emoji: '🦺', type: 'armor', atk: 0, def: 6, desc: '精密的锁子甲', tier: 2 },
    plate_armor: { name: '板甲', emoji: '🛡️', type: 'armor', atk: 0, def: 10, desc: '沉重的板甲', tier: 3 },
    dragon_armor: { name: '龙鳞甲', emoji: '🐉', type: 'armor', atk: 2, def: 14, desc: '以龙鳞锻造的铠甲', tier: 4 },
    // 饰品
    ring_power: { name: '力量之戒', emoji: '💍', type: 'accessory', atk: 4, def: 1, desc: '增强攻击力', tier: 2 },
    amulet_guard: { name: '守护项链', emoji: '📿', type: 'accessory', atk: 1, def: 4, desc: '增强防御力', tier: 2 },
    crown: { name: '智慧王冠', emoji: '👑', type: 'accessory', atk: 5, def: 5, desc: '传说中的王冠', tier: 4 },
    // 视野装备
    lantern: { name: '探索灯笼', emoji: '🏮', type: 'accessory', atk: 0, def: 0, vision: 1, desc: '视野+1格', tier: 2 },
    eagle_eye: { name: '鹰眼护符', emoji: '🦅', type: 'accessory', atk: 2, def: 0, vision: 2, desc: '视野+2格', tier: 3 },
  },

  // ========== 道具数据 ==========
  items: {
    potion_hp: { name: '红药水', emoji: '🧪', desc: '恢复30HP', effect: 'heal', value: 30, price: 15 },
    potion_hp_big: { name: '大红药水', emoji: '❤️‍🔥', desc: '恢复60HP', effect: 'heal', value: 60, price: 30 },
    key: { name: '红钥匙', emoji: '<img src="images/red_key.png" class="inline-icon" alt="红钥匙">', desc: '打开宝箱', effect: 'red_key', value: 1, price: 20 },
    yellow_key: { name: '传送石', emoji: '🔮', desc: '跳到离终点更近的传送门', effect: 'yellow_key', value: 1, price: 15 },
    bomb: { name: '炸弹', emoji: '💣', desc: '对怪物造成30伤害', effect: 'damage', value: 30, price: 25 },
    shield_scroll: { name: '护盾卷轴', emoji: '📜', desc: '获得3次护盾（每次减免50%伤害）', effect: 'shield', value: 3, price: 40 },
  },

  // ========== 特殊道具数据（展示在HUD第二行，可点击使用） ==========
  specialItems: {
    eye_of_truth: { name: '真实之眼', emoji: '👁️‍🗨️', desc: '点击怪物可查看属性和预计掉血', effect: 'reveal_enemy', price: 40 },
    map_scroll: { name: '地图卷轴', emoji: '🗺️', desc: '揭示当前层全部迷雾', effect: 'reveal_map', price: 45 },
    stair_compass: { name: '楼梯罗盘', emoji: '🧭', desc: '显示楼梯位置', effect: 'reveal_stairs', price: 20 },
  },

  // ========== 宝箱掉落表 ==========
  chestDrops: {
    // tier: [{ id, weight }]
    1: [
      { id: 'potion_hp', weight: 35, type: 'item' },
      { id: 'key', weight: 15, type: 'item' },
      { id: 'yellow_key', weight: 15, type: 'item' },
      { id: 'wooden_sword', weight: 15, type: 'equip' },
      { id: 'leather_armor', weight: 15, type: 'equip' },
      { id: 'gold', weight: 5, type: 'gold', value: [10, 25] },
    ],
    2: [
      { id: 'potion_hp', weight: 20, type: 'item' },
      { id: 'potion_hp_big', weight: 10, type: 'item' },
      { id: 'key', weight: 8, type: 'item' },
      { id: 'yellow_key', weight: 8, type: 'item' },
      { id: 'iron_sword', weight: 10, type: 'equip' },
      { id: 'chain_mail', weight: 10, type: 'equip' },
      { id: 'ring_power', weight: 6, type: 'equip' },
      { id: 'lantern', weight: 8, type: 'equip' },
      { id: 'eye_of_truth', weight: 10, type: 'special' },
      { id: 'stair_compass', weight: 8, type: 'special' },
      { id: 'gold', weight: 10, type: 'gold', value: [15, 40] },
    ],
    3: [
      { id: 'potion_hp_big', weight: 18, type: 'item' },
      { id: 'shield_scroll', weight: 8, type: 'item' },
      { id: 'key', weight: 5, type: 'item' },
      { id: 'yellow_key', weight: 5, type: 'item' },
      { id: 'magic_staff', weight: 10, type: 'equip' },
      { id: 'plate_armor', weight: 10, type: 'equip' },
      { id: 'amulet_guard', weight: 6, type: 'equip' },
      { id: 'eagle_eye', weight: 6, type: 'equip' },
      { id: 'eye_of_truth', weight: 6, type: 'special' },
      { id: 'map_scroll', weight: 6, type: 'special' },
      { id: 'stair_compass', weight: 6, type: 'special' },
      { id: 'gold', weight: 10, type: 'gold', value: [30, 60] },
    ],
    4: [
      { id: 'potion_hp_big', weight: 14, type: 'item' },
      { id: 'shield_scroll', weight: 10, type: 'item' },
      { id: 'key', weight: 4, type: 'item' },
      { id: 'yellow_key', weight: 4, type: 'item' },
      { id: 'flame_sword', weight: 10, type: 'equip' },
      { id: 'dragon_armor', weight: 10, type: 'equip' },
      { id: 'crown', weight: 6, type: 'equip' },
      { id: 'eagle_eye', weight: 6, type: 'equip' },
      { id: 'eye_of_truth', weight: 6, type: 'special' },
      { id: 'map_scroll', weight: 6, type: 'special' },
      { id: 'stair_compass', weight: 6, type: 'special' },
      { id: 'gold', weight: 18, type: 'gold', value: [50, 100] },
    ],
  },

  /**
   * 根据层数获取宝箱等级
   */
  getChestTier(floor) {
    if (floor <= 2) return 1;
    if (floor <= 4) return 2;
    if (floor <= 6) return 3;
    return 4;
  },

  /**
   * 加权随机掉落
   */
  rollDrop(tier) {
    const table = this.chestDrops[tier] || this.chestDrops[1];
    const totalWeight = table.reduce((sum, d) => sum + d.weight, 0);
    let roll = Math.random() * totalWeight;

    for (const drop of table) {
      roll -= drop.weight;
      if (roll <= 0) {
        if (drop.type === 'gold') {
          return {
            type: 'gold',
            amount: Utils.randInt(drop.value[0], drop.value[1]),
            display: `💰 ${Utils.randInt(drop.value[0], drop.value[1])} 金币`
          };
        } else if (drop.type === 'equip') {
          const equip = this.equipment[drop.id];
          return {
            type: 'equip',
            id: drop.id,
            display: `${equip.emoji} ${equip.name}`
          };
        } else if (drop.type === 'special') {
          const special = this.specialItems[drop.id];
          return {
            type: 'special',
            id: drop.id,
            display: `${special.emoji} ${special.name}`
          };
        } else {
          const item = this.items[drop.id];
          return {
            type: 'item',
            id: drop.id,
            display: `${item.emoji} ${item.name}`
          };
        }
      }
    }

    return { type: 'gold', amount: 10, display: '💰 10 金币' };
  },

  // ========== 商店物品池 ==========
  getShopItems(floor) {
    const pool = [];
    // 基础道具
    pool.push({ id: 'potion_hp', type: 'item' });
    if (floor >= 3) pool.push({ id: 'potion_hp_big', type: 'item' });
    pool.push({ id: 'key', type: 'item' });
    pool.push({ id: 'yellow_key', type: 'item' });
    if (floor >= 5) pool.push({ id: 'shield_scroll', type: 'item' });

    // 装备（购买后直接吸收属性）
    if (floor <= 3) {
      pool.push({ id: 'wooden_sword', type: 'equip' });
      pool.push({ id: 'leather_armor', type: 'equip' });
    }
    if (floor >= 3 && floor <= 5) {
      pool.push({ id: 'iron_sword', type: 'equip' });
      pool.push({ id: 'chain_mail', type: 'equip' });
    }
    if (floor >= 5) {
      pool.push({ id: 'magic_staff', type: 'equip' });
      pool.push({ id: 'plate_armor', type: 'equip' });
    }

    // 特殊道具
    if (floor >= 2) pool.push({ id: 'eye_of_truth', type: 'special' });
    if (floor >= 2) pool.push({ id: 'lantern', type: 'equip' });
    if (floor >= 2) pool.push({ id: 'map_scroll', type: 'special' });
    if (floor >= 4) pool.push({ id: 'eagle_eye', type: 'equip' });
    // 楼梯罗盘：只有楼梯尚未被发现时才出售
    let stairsRevealed = false;
    if (typeof Game !== 'undefined' && Game.mapData) {
      const stairsEnt = Game.mapData.entities.find(e => e.type === 'stairs');
      if (stairsEnt && Game.mapData.fog && !Game.mapData.fog[stairsEnt.y][stairsEnt.x]) {
        stairsRevealed = true;
      }
    }
    if (!stairsRevealed) pool.push({ id: 'stair_compass', type: 'special' });

    // 随机选5-10个（不超过池子大小）
    const shuffled = Utils.shuffle(pool);
    const count = Math.min(Utils.randInt(5, 10), shuffled.length);
    return shuffled.slice(0, count);
  },

  /**
   * 获取装备价格
   */
  getEquipPrice(id) {
    const equip = this.equipment[id];
    if (!equip) return 50;
    return equip.tier * 20 + (equip.atk + equip.def) * 2;
  },

  /**
   * 获取特殊道具价格
   */
  getSpecialPrice(id) {
    const special = this.specialItems[id];
    if (!special) return 40;
    return special.price || 40;
  },

  // ========== 升级经验表 ==========
  expTable: [0, 20, 50, 100, 170, 260, 380, 530, 720, 960, 1250, 1600, 2000, 2500, 3100],

  getExpForLevel(level) {
    if (level < this.expTable.length) return this.expTable[level];
    return 3100 + (level - 14) * 700;
  },

  /**
   * 升级时属性增长
   */
  getLevelUpStats() {
    return {
      maxHp: Utils.randInt(8, 15),
      atk: Utils.randInt(1, 3),
      def: Utils.randInt(1, 2),
    };
  },

  /**
   * 获取怪物图片完整URL
   */
  getMonsterImgUrl(monsterData) {
    if (monsterData && monsterData.img) {
      return this.IMG_BASE + monsterData.img;
    }
    return null;
  },

  /**
   * 创建怪物图片元素（带fallback到emoji）
   */
  createMonsterImg(monsterData, size) {
    size = size || 32;
    if (monsterData && monsterData.img) {
      const img = document.createElement('img');
      img.src = this.IMG_BASE + monsterData.img;
      img.alt = monsterData.name || '';
      img.className = 'monster-img';
      img.style.width = size + 'px';
      img.style.height = size + 'px';
      img.draggable = false;
      // 如果图片加载失败，回退到emoji
      img.onerror = function() {
        const span = document.createElement('span');
        span.textContent = monsterData.emoji || '👾';
        span.style.fontSize = (size * 0.7) + 'px';
        span.style.lineHeight = '1';
        if (img.parentNode) {
          img.parentNode.replaceChild(span, img);
        }
      };
      return img;
    }
    // 没有图片，用emoji
    const span = document.createElement('span');
    span.textContent = monsterData ? monsterData.emoji : '👾';
    span.style.fontSize = (size * 0.7) + 'px';
    span.style.lineHeight = '1';
    return span;
  },

  /**
   * 预加载所有怪物图片
   */
  preloadImages() {
    const urls = [];
    // 收集所有怪物图片
    for (const key in this.monsters) {
      if (this.monsters[key].img) {
        urls.push(this.IMG_BASE + this.monsters[key].img);
      }
    }
    for (const key in this.bosses) {
      if (this.bosses[key].img) {
        urls.push(this.IMG_BASE + this.bosses[key].img);
      }
    }
    // 异步预加载
    urls.forEach(url => {
      const img = new Image();
      img.src = url;
    });
  }
};
