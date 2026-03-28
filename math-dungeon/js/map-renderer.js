/**
 * 迷宫地图渲染器
 * 地图比视口大，通过 position:absolute + left/top 偏移让玩家始终居中
 */
const MapRenderer = {
  CELL_SIZE: 40,  // 默认格子大小，会根据地图尺寸动态调整
  _snapshot: null,  // 格子状态快照，用于增量更新

  /**
   * 根据地图渲染尺寸动态计算格子大小
   * 小地图(13×13)用40px，大地图(51×51)用28px
   */
  _calcCellSize(mapData) {
    const maxDim = Math.max(mapData.width, mapData.height);
    if (maxDim <= 13) return 40;
    if (maxDim <= 21) return 36;
    if (maxDim <= 31) return 32;
    if (maxDim <= 41) return 28;
    return 24;
  },

  /**
   * 渲染整个地图
   */
  render(mapData) {
    // 动态计算格子大小
    this.CELL_SIZE = this._calcCellSize(mapData);

    const gridEl = document.getElementById('map-grid');
    gridEl.innerHTML = '';
    this._snapshot = [];  // 重置快照
    gridEl.style.gridTemplateColumns = `repeat(${mapData.width}, ${this.CELL_SIZE}px)`;
    gridEl.style.gridTemplateRows = `repeat(${mapData.height}, ${this.CELL_SIZE}px)`;

    for (let y = 0; y < mapData.height; y++) {
      for (let x = 0; x < mapData.width; x++) {
        const cell = document.createElement('div');
        cell.className = 'map-cell';
        cell.dataset.x = x;
        cell.dataset.y = y;

        const cellType = mapData.grid[y][x];
        const isFog = mapData.fog[y][x];

        if (isFog) {
          cell.classList.add('fog');
        } else {
          this._applyCellType(cell, cellType, x, y, mapData);
        }

        if (!isFog && (cellType === MapGenerator.WALL || cellType === MapGenerator.SHOP)) {
          this._applyWallConnections(cell, x, y, mapData);
        }

        // 构建初始快照
        const idx = y * mapData.width + x;
        const snapType = isFog ? -1 : cellType;
        let entityState = '';
        if (!isFog) {
          const entity = mapData.entities.find(e => e.x === x && e.y === y);
          if (entity) entityState = `${entity.alive}${entity.opened}${entity.solved}${entity.locked}`;
        }
        this._snapshot[idx] = `${snapType}:${entityState}`;

        cell.addEventListener('click', () => this._onCellClick(x, y, mapData));
        gridEl.appendChild(cell);
      }
    }

    this._renderMinimap(mapData);
    this._centerOnPlayerInstant(mapData);
    // 延迟一帧再次居中，确保DOM布局已完全计算（从隐藏切换到可见时clientWidth/Height可能延迟更新）
    requestAnimationFrame(() => this._centerOnPlayerInstant(mapData));
  },

  /**
   * 更新单个格子
   */
  updateCell(x, y, mapData) {
    const gridEl = document.getElementById('map-grid');
    const idx = y * mapData.width + x;
    const cell = gridEl.children[idx];
    if (!cell) return;

    cell.className = 'map-cell';
    cell.innerHTML = '';

    const isFog = mapData.fog[y][x];
    if (isFog) {
      cell.classList.add('fog');
    } else {
      this._applyCellType(cell, mapData.grid[y][x], x, y, mapData);
      if (mapData.grid[y][x] === MapGenerator.WALL || mapData.grid[y][x] === MapGenerator.SHOP) {
        this._applyWallConnections(cell, x, y, mapData);
      }
    }
  },

  /**
   * 刷新整个可见地图
   */
  refresh(mapData) {
    const gridEl = document.getElementById('map-grid');
    const snapshot = this._snapshot;
    const newSnap = [];

    for (let y = 0; y < mapData.height; y++) {
      for (let x = 0; x < mapData.width; x++) {
        const idx = y * mapData.width + x;
        const cell = gridEl.children[idx];
        if (!cell) continue;

        // 构建当前状态的快照key
        const isFog = mapData.fog[y][x];
        const cellType = isFog ? -1 : mapData.grid[y][x];
        // 对于有实体的格子，还要考虑实体状态
        let entityState = '';
        if (!isFog) {
          const entity = mapData.entities.find(e => e.x === x && e.y === y);
          if (entity) {
            entityState = `${entity.alive}${entity.opened}${entity.solved}${entity.locked}${entity.collected}`;
          }
        }
        const key = `${cellType}:${entityState}`;
        newSnap[idx] = key;

        // 只更新发生变化的格子
        if (snapshot && snapshot[idx] === key) continue;

        cell.className = 'map-cell';
        cell.innerHTML = '';

        if (isFog) {
          cell.classList.add('fog');
        } else {
          this._applyCellType(cell, mapData.grid[y][x], x, y, mapData);
          if (mapData.grid[y][x] === MapGenerator.WALL || mapData.grid[y][x] === MapGenerator.SHOP) {
            this._applyWallConnections(cell, x, y, mapData);
          }
        }
      }
    }

    this._snapshot = newSnap;
    this._renderMinimap(mapData);
    this._centerOnPlayer(mapData);
  },

  /**
   * 为墙壁添加连接样式
   */
  _applyWallConnections(cell, x, y, mapData) {
    const W = mapData.width;
    const H = mapData.height;
    const grid = mapData.grid;

    const isWall = (cx, cy) => {
      if (cx < 0 || cx >= W || cy < 0 || cy >= H) return true;
      return grid[cy][cx] === MapGenerator.WALL || grid[cy][cx] === MapGenerator.HIDDEN || grid[cy][cx] === MapGenerator.SHOP;
    };

    const top = isWall(x, y - 1);
    const bottom = isWall(x, y + 1);
    const left = isWall(x - 1, y);
    const right = isWall(x + 1, y);

    if (top) cell.classList.add('wall-t');
    if (bottom) cell.classList.add('wall-b');
    if (left) cell.classList.add('wall-l');
    if (right) cell.classList.add('wall-r');

    if (!top && !bottom && !left && !right) {
      cell.classList.add('wall-pillar');
    }
  },

  /**
   * 应用格子类型
   */
  _applyCellType(cell, type, x, y, mapData) {
    const content = document.createElement('span');
    content.className = 'cell-content';

    switch (type) {
      case MapGenerator.WALL:
        cell.classList.add('wall');
        break;
      case MapGenerator.FLOOR:
        cell.classList.add('floor', 'visible');
        break;
      case MapGenerator.PLAYER:
        cell.classList.add('player');
        // 用像素风英雄图片替代CSS绘制
        const heroImg = document.createElement('img');
        heroImg.src = 'images/monsters/hero/angel.png';
        heroImg.alt = '勇者';
        heroImg.className = 'hero-sprite-img';
        heroImg.draggable = false;
        cell.appendChild(heroImg);
        break;
      case MapGenerator.ENEMY: {
        cell.classList.add('floor', 'enemy');
        const entity = mapData.entities.find(e => e.x === x && e.y === y && e.type === 'enemy');
        if (entity && entity.alive) {
          const monsterData = GameData.monsters[entity.monsterId];
          if (monsterData) {
            const imgEl = GameData.createMonsterImg(monsterData, 32);
            content.innerHTML = '';
            content.appendChild(imgEl);
          } else {
            content.textContent = '👾';
          }
          cell.appendChild(content);
        } else {
          cell.classList.remove('enemy');
          cell.classList.add('visible');
        }
        break;
      }
      case MapGenerator.BOSS: {
        cell.classList.add('floor', 'enemy');
        const bossEntity = mapData.entities.find(e => e.x === x && e.y === y && e.type === 'boss');
        if (bossEntity && bossEntity.alive) {
          const bossData = GameData.bosses[bossEntity.monsterId];
          if (bossData) {
            const imgEl = GameData.createMonsterImg(bossData, 36);
            imgEl.classList.add('boss-img');
            content.innerHTML = '';
            content.appendChild(imgEl);
          } else {
            content.textContent = '👿';
          }
          cell.appendChild(content);
        } else {
          cell.classList.remove('enemy');
          cell.classList.add('visible');
        }
        break;
      }
      case MapGenerator.CHEST: {
        cell.classList.add('floor', 'chest');
        const chestEntity = mapData.entities.find(e => e.x === x && e.y === y && e.type === 'chest');
        content.textContent = (chestEntity && chestEntity.opened) ? '📦' : '🧰';
        cell.appendChild(content);
        break;
      }
      case MapGenerator.SHOP:
        // 商店嵌在墙壁中，显示为特殊墙壁
        cell.classList.add('wall', 'shop-wall');
        content.textContent = '🏪';
        content.style.fontSize = '18px';
        cell.appendChild(content);
        break;
      case MapGenerator.STAIRS:
        cell.classList.add('floor', 'stairs');
        content.textContent = '🪜';
        cell.appendChild(content);
        break;
      case MapGenerator.HIDDEN: {
        // 未解谜的隐藏墙壁（已解谜的会变成WALL，不会走到这里）
        cell.classList.add('wall', 'hidden-wall');
        content.textContent = '❓';
        content.style.opacity = '0.4';
        content.style.fontSize = '16px';
        cell.appendChild(content);
        break;
      }
      case MapGenerator.DOOR: {
        const doorEntity = mapData.entities.find(e => e.x === x && e.y === y && e.type === 'door');
        if (doorEntity && doorEntity.locked) {
          if (doorEntity.isEndPortal) {
            // 终点最近传送门：特殊图标和样式
            cell.classList.add('floor', 'portal', 'portal-end');
            content.textContent = '🌟';
            cell.appendChild(content);
          } else {
            // 所有传送门统一外观（主路径和分支门一样）
            cell.classList.add('floor', 'portal', 'portal-active');
            content.textContent = '🌀';
            cell.appendChild(content);
          }
        } else {
          // 传送门已使用，变成地板
          cell.classList.add('floor', 'visible');
        }
        break;
      }
      case MapGenerator.PICKUP: {
        const pickupEntity = mapData.entities.find(e => e.x === x && e.y === y && e.type === 'pickup');
        if (pickupEntity && !pickupEntity.collected) {
          cell.classList.add('floor', 'pickup');
          const itemData = GameData.items[pickupEntity.pickupId];
          if (itemData) {
            content.innerHTML = itemData.emoji;
          } else {
            content.textContent = '✨';
          }
          cell.appendChild(content);
        } else {
          cell.classList.add('floor', 'visible');
        }
        break;
      }
      default:
        cell.classList.add('wall');
    }
  },

  /**
   * 点击格子事件
   */
  _onCellClick(x, y, mapData) {
    if (typeof Game !== 'undefined' && Game.onMapCellClick) {
      Game.onMapCellClick(x, y);
    }
  },

  /**
   * 让玩家始终保持在视口中心（通过设置 grid 的 left/top）
   */
  _centerOnPlayer(mapData) {
    const viewport = document.getElementById('map-viewport');
    const gridEl = document.getElementById('map-grid');
    if (!viewport || !gridEl) return;

    const px = typeof GameState !== 'undefined' ? GameState.player.x : mapData.playerStart.x;
    const py = typeof GameState !== 'undefined' ? GameState.player.y : mapData.playerStart.y;

    // 玩家在 grid 中的像素中心
    const playerCenterX = px * this.CELL_SIZE + this.CELL_SIZE / 2;
    const playerCenterY = py * this.CELL_SIZE + this.CELL_SIZE / 2;

    // 视口尺寸
    const vw = viewport.clientWidth;
    const vh = viewport.clientHeight;

    // 使用transform进行GPU加速的平滑偏移
    const tx = vw / 2 - playerCenterX;
    const ty = vh / 2 - playerCenterY;

    gridEl.style.transform = `translate(${tx}px, ${ty}px)`;
  },

  /**
   * 立即居中（无动画），用于初次渲染
   */
  _centerOnPlayerInstant(mapData) {
    const viewport = document.getElementById('map-viewport');
    const gridEl = document.getElementById('map-grid');
    if (!viewport || !gridEl) return;

    const px = typeof GameState !== 'undefined' ? GameState.player.x : mapData.playerStart.x;
    const py = typeof GameState !== 'undefined' ? GameState.player.y : mapData.playerStart.y;

    const playerCenterX = px * this.CELL_SIZE + this.CELL_SIZE / 2;
    const playerCenterY = py * this.CELL_SIZE + this.CELL_SIZE / 2;

    const vw = viewport.clientWidth;
    const vh = viewport.clientHeight;

    const tx = vw / 2 - playerCenterX;
    const ty = vh / 2 - playerCenterY;

    // 临时禁用transition，立即到位
    gridEl.style.transition = 'none';
    gridEl.style.transform = `translate(${tx}px, ${ty}px)`;
    // 强制回流后恢复transition
    gridEl.offsetHeight;
    gridEl.style.transition = '';
  },

  /**
   * 渲染小地图（缩小版 64px）
   */
  _renderMinimap(mapData) {
    const minimap = document.getElementById('minimap');
    if (!minimap) return;
    minimap.innerHTML = '';

    const minimapSize = 60;
    const scale = minimapSize / Math.max(mapData.width, mapData.height);

    for (let y = 0; y < mapData.height; y++) {
      for (let x = 0; x < mapData.width; x++) {
        if (mapData.fog[y][x]) continue;

        const dot = document.createElement('div');
        dot.className = 'minimap-dot';
        dot.style.left = (x * scale + 2) + 'px';
        dot.style.top = (y * scale + 2) + 'px';
        dot.style.width = Math.max(2, scale) + 'px';
        dot.style.height = Math.max(2, scale) + 'px';

        const type = mapData.grid[y][x];
        switch (type) {
          case MapGenerator.WALL: dot.classList.add('mm-wall'); break;
          case MapGenerator.PLAYER: dot.classList.add('mm-player'); break;
          case MapGenerator.ENEMY:
          case MapGenerator.BOSS: {
            const ent = mapData.entities.find(e => e.x === x && e.y === y && (e.type === 'enemy' || e.type === 'boss'));
            if (ent && ent.alive) dot.classList.add('mm-enemy');
            else dot.classList.add('mm-floor');
            break;
          }
          case MapGenerator.CHEST: dot.classList.add('mm-chest'); break;
          case MapGenerator.SHOP: dot.classList.add('mm-shop'); break;
          case MapGenerator.STAIRS: dot.classList.add('mm-stairs'); break;
          case MapGenerator.DOOR: {
            const doorEnt = mapData.entities.find(e => e.x === x && e.y === y && e.type === 'door');
            if (doorEnt && doorEnt.locked) {
              if (doorEnt.isEndPortal) {
                dot.classList.add('mm-portal-end');
              } else {
                dot.classList.add('mm-portal');
              }
            } else {
              dot.classList.add('mm-floor');
            }
            break;
          }
          case MapGenerator.PICKUP: {
            const pickupEnt = mapData.entities.find(e => e.x === x && e.y === y && e.type === 'pickup');
            if (pickupEnt && !pickupEnt.collected) dot.classList.add('mm-pickup');
            else dot.classList.add('mm-floor');
            break;
          }
          default: dot.classList.add('mm-floor');
        }

        minimap.appendChild(dot);
      }
    }
  }
};
