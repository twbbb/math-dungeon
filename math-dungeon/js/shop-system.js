/**
 * 商店系统
 */
const ShopSystem = {
  currentItems: [],
  discounts: {}, // 记录已砍价成功的物品
  bargainTarget: null, // 当前砍价的物品

  /**
   * 打开商店
   */
  open() {
    this.discounts = {};
    this.currentItems = GameData.getShopItems(GameState.player.floor);

    Utils.switchScreen('screen-shop');
    this._renderItems();
    this._updateGold();

    document.getElementById('shop-greeting').textContent =
      Utils.randPick([
        '"欢迎光临，勇者！"',
        '"来看看我的好货！"',
        '"今天有特价哦~"',
        '"需要什么尽管挑！"',
      ]);
  },

  /**
   * 渲染商品列表
   */
  _renderItems() {
    const container = document.getElementById('shop-items');
    container.innerHTML = '';

    for (let i = 0; i < this.currentItems.length; i++) {
      const shopItem = this.currentItems[i];
      let itemData, price;

      if (shopItem.type === 'item') {
        itemData = GameData.items[shopItem.id];
        price = itemData.price;
      } else if (shopItem.type === 'special') {
        itemData = GameData.specialItems[shopItem.id];
        price = GameData.getSpecialPrice(shopItem.id);
      } else {
        // equip — 递增价格
        itemData = GameData.equipment[shopItem.id];
        const basePrice = GameData.getEquipPrice(shopItem.id);
        const timesBought = (GameState.player.shopPurchases && GameState.player.shopPurchases[shopItem.id]) || 0;
        price = Math.floor(basePrice * (1 + timesBought * 0.5));
      }

      const discounted = this.discounts[i];
      const finalPrice = discounted ? Math.floor(price * 0.8) : price;

      const card = document.createElement('div');
      card.className = 'shop-item-card';

      let descText = itemData.desc;
      if (shopItem.type === 'equip') {
        let stats = [];
        if (itemData.atk > 0) stats.push(`⚔️+${itemData.atk}`);
        if (itemData.def > 0) stats.push(`🛡️+${itemData.def}`);
        if (itemData.vision > 0) stats.push(`🔭+${itemData.vision}`);
        if (stats.length > 0) descText += ` (${stats.join(' ')})`;
        // 显示已购买次数
        const timesBought = (GameState.player.shopPurchases && GameState.player.shopPurchases[shopItem.id]) || 0;
        if (timesBought > 0) {
          descText += ` [已买${timesBought}次]`;
        }
      }

      card.innerHTML = `
        <div class="shop-item-icon">${itemData.emoji}</div>
        <div class="shop-item-info">
          <div class="shop-item-name">${itemData.name}</div>
          <div class="shop-item-desc">${descText}</div>
        </div>
        <div class="shop-item-actions">
          <div class="shop-item-price ${discounted ? 'discounted' : ''}">
            ${discounted ? `<span class="original-price">${price}💰</span>` : ''}
            ${finalPrice}💰
          </div>
          <button class="btn-buy" data-index="${i}" data-price="${finalPrice}"
            ${GameState.player.gold < finalPrice ? 'disabled' : ''}>
            购买
          </button>
          ${!discounted ? `<button class="btn-bargain" data-index="${i}">🧮 砍价</button>` : ''}
        </div>
      `;
      container.appendChild(card);
    }

    // 绑定事件
    container.querySelectorAll('.btn-buy').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.index);
        const price = parseInt(btn.dataset.price);
        this._buyItem(idx, price);
      });
    });

    container.querySelectorAll('.btn-bargain').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.index);
        this._startBargain(idx);
      });
    });
  },

  /**
   * 购买物品
   * 装备和消耗品（药水/钥匙/护盾卷轴等）可以无限购买
   * 特殊道具（真实之眼/地图卷轴/楼梯罗盘）买完即消失
   */
  _buyItem(index, price) {
    if (GameState.player.gold < price) {
      SoundManager.playBlocked();
      Utils.toast('💰 金币不够！');
      return;
    }

    const shopItem = this.currentItems[index];
    GameState.player.gold -= price;
    SoundManager.playBuySuccess();

    // 标记是否需要从商品列表中移除（默认不移除 = 可无限买）
    let shouldRemove = false;

    if (shopItem.type === 'item') {
      const itemData = GameData.items[shopItem.id];
      if (itemData && itemData.effect === 'heal') {
        // 药水直接恢复HP
        GameState.heal(itemData.value);
        Utils.toast(`✅ ${itemData.emoji} ${itemData.name} → ❤️+${itemData.value} (当前 ${GameState.player.hp})`);
      } else if (itemData && itemData.effect === 'key') {
        // 旧版兼容：随机给传送石/红钥匙
        if (Math.random() < 0.5) {
          GameState.player.yellowKeys += itemData.value;
          Utils.toast(`✅ 🔮 传送石+${itemData.value} (共 ${GameState.player.yellowKeys} 个)`);
        } else {
          GameState.player.redKeys += itemData.value;
          Utils.toast(`✅ <img src="images/red_key.png" class="inline-icon"> 红钥匙+${itemData.value} (共 ${GameState.player.redKeys} 把)`);
        }
        GameState.player.keys = GameState.player.yellowKeys + GameState.player.redKeys;
      } else if (itemData && itemData.effect === 'yellow_key') {
        GameState.player.yellowKeys += itemData.value;
        GameState.player.keys = GameState.player.yellowKeys + GameState.player.redKeys;
        Utils.toast(`✅ 🔮 传送石+${itemData.value} (共 ${GameState.player.yellowKeys} 个)`);
      } else if (itemData && itemData.effect === 'red_key') {
        GameState.player.redKeys += itemData.value;
        GameState.player.keys = GameState.player.yellowKeys + GameState.player.redKeys;
        Utils.toast(`✅ <img src="images/red_key.png" class="inline-icon"> 红钥匙+${itemData.value} (共 ${GameState.player.redKeys} 把)`);
      } else if (itemData && itemData.effect === 'shield') {
        // 护盾：+3次减免50%伤害
        GameState.player.shieldCount = (GameState.player.shieldCount || 0) + 3;
        Utils.toast(`✅ ${itemData.emoji} ${itemData.name} → 🛡️ 护盾+3次 (共${GameState.player.shieldCount}次)！`);
      }
      // 消耗品不移除，可无限买
    } else if (shopItem.type === 'special') {
      const itemData = GameData.specialItems[shopItem.id];
      // 特殊道具直接生效
      this._applySpecialEffect(shopItem.id, itemData);
      Utils.toast(`✅ ${itemData.emoji} ${itemData.name} 已使用！`);
      // 特殊道具买完消失
      shouldRemove = true;
    } else {
      // equip → 直接吸收属性（可无限买，每次都加属性，但价格递增）
      const result = GameState.absorbEquip(shopItem.id);
      const itemData = GameData.equipment[shopItem.id];
      // 记录购买次数
      if (!GameState.player.shopPurchases) GameState.player.shopPurchases = {};
      GameState.player.shopPurchases[shopItem.id] = (GameState.player.shopPurchases[shopItem.id] || 0) + 1;
      let boostText = [];
      if (result && result.atk > 0) boostText.push(`⚔️+${result.atk}`);
      if (result && result.def > 0) boostText.push(`🛡️+${result.def}`);
      if (result && result.hp > 0) boostText.push(`❤️+${result.hp}`);
      if (result && result.vision > 0) boostText.push(`🔭+${result.vision}`);
      Utils.toast(`✅ ${itemData.emoji} ${itemData.name} → ${boostText.join(' ')} 已吸收！`);
      // 装备不移除，可无限买（但价格递增）
    }

    // 只有需要移除的才从列表中删除
    if (shouldRemove) {
      this.currentItems.splice(index, 1);
      // 调整折扣映射
      const newDiscounts = {};
      for (const [k, v] of Object.entries(this.discounts)) {
        const ki = parseInt(k);
        if (ki < index) newDiscounts[ki] = v;
        else if (ki > index) newDiscounts[ki - 1] = v;
      }
      this.discounts = newDiscounts;
    }

    this._renderItems();
    this._updateGold();
  },

  /**
   * 开始砍价
   */
  _startBargain(index) {
    this.bargainTarget = index;

    // 生成砍价题目
    const q = MathEngine.generate(GameState.difficulty, GameState.player.floor, 'shop');
    this._bargainQuestion = q;

    document.getElementById('bargain-question').textContent = q.question;
    document.getElementById('bargain-input').value = '';
    Utils.showModal('modal-bargain');

    GameState.stats.questionsTotal++;

    setTimeout(() => {
      document.getElementById('bargain-input').focus();
    }, 200);
  },

  /**
   * 提交砍价答案
   */
  submitBargain() {
    const inp = document.getElementById('bargain-input');
    const val = parseInt(inp.value, 10);
    if (isNaN(val)) return;

    const correct = val === this._bargainQuestion.answer;
    Utils.hideModal('modal-bargain');

    if (correct) {
      GameState.stats.questionsCorrect++;
      this.discounts[this.bargainTarget] = true;
      SoundManager.playBargainSuccess();
      Utils.toast('🎉 砍价成功！享受8折优惠！');
    } else {
      SoundManager.playWrong();
      Utils.toast('😅 砍价失败，正确答案是 ' + this._bargainQuestion.answer);
    }

    this._renderItems();
  },

  /**
   * 特殊道具直接生效
   */
  _applySpecialEffect(id, item) {
    switch (item.effect) {
      case 'reveal_enemy':
        if (GameState.player.hasEyeOfTruth) {
          // 已拥有，转化为金币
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
            // 揭开楼梯及周围3×3区域的迷雾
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

  /**
   * 离开商店
   */
  leave() {
    Utils.switchScreen('screen-map');
    if (typeof Game !== 'undefined') {
      Game.updateHUD();
    }
  },

  /**
   * 更新金币显示
   */
  _updateGold() {
    document.getElementById('shop-gold').textContent = GameState.player.gold;
  }
};
