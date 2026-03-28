/**
 * 地牢迷宫生成器
 * 使用 Wilson 算法（Loop-Erased Random Walk）生成均匀无偏的完美迷宫
 * 地图尺寸随层数递增
 */
const MapGenerator = {
  // 基础迷宫逻辑尺寸（会在generate中根据层数动态覆盖）
  MAZE_COLS: 5,
  MAZE_ROWS: 5,

  // 实际渲染地图尺寸 = 逻辑尺寸 * 2 + 1（墙壁占一格）
  get WIDTH() { return this.MAZE_COLS * 2 + 1; },
  get HEIGHT() { return this.MAZE_ROWS * 2 + 1; },

  /**
   * 根据层数计算迷宫逻辑尺寸
   * 第1层: 6×6, 第2层: 10×10, 第3层: 15×15
   * 第4层: 15×15, 第5层: 20×20, 第6层: 20×20
   * 第7层: 25×25, 第8层: 25×25
   */
  getMazeSize(floor) {
    const sizeMap = {
      1: 6,
      2: 10,
      3: 15,
      4: 15,
      5: 20,
      6: 20,
      7: 25,
      8: 25,
    };
    return sizeMap[floor] || 25;
  },
  resetSizeCache() {
    // 保留接口兼容，不再需要缓存
  },

  // 格子类型
  WALL: 0,
  FLOOR: 1,
  PLAYER: 2,
  ENEMY: 3,
  CHEST: 4,
  SHOP: 5,
  STAIRS: 6,
  HIDDEN: 7,
  BOSS: 8,
  DOOR: 9,

  /**
   * 生成一层迷宫地图
   * @param {number} floor 层数
   * @returns {{ grid: number[][], entities: object[], playerStart: {x,y}, fog: boolean[][], width: number, height: number }}
   */
  // 地图拾取物类型
  PICKUP: 10,

  generate(floor) {
    // 动态设置迷宫尺寸（随层数递增，每层+3~5圈）
    const mazeSize = this.getMazeSize(floor);
    this.MAZE_COLS = mazeSize;
    this.MAZE_ROWS = mazeSize;

    const W = this.WIDTH;
    const H = this.HEIGHT;

    // 初始化全是墙
    const grid = Array.from({ length: H }, () => Array(W).fill(this.WALL));

    // 用Wilson算法（Loop-Erased Random Walk）生成均匀无偏迷宫
    this._generateMazeWilson(grid);

    // 随机打开一些死胡同的墙壁，增加多条路径
    this._addExtraPassages(grid, W, H, floor);

    // 随机生成小房间
    const roomCount = Math.max(2, Math.floor(mazeSize / 4));
    this._carveSmallRooms(grid, W, H, roomCount);

    const entities = [];

    // ========= 基于最长路径放置玩家和楼梯 =========
    // 使用两次BFS找迷宫最长路径，两端分别作为入口和出口
    const longestPath = this._findLongestPath(grid, W, H);
    const playerStart = longestPath.start;  // 路径一端 → 玩家起点
    const exitPos = longestPath.end;        // 路径另一端 → 楼梯

    grid[playerStart.y][playerStart.x] = this.PLAYER;

    // ========= 放置楼梯（最长路径的另一端） =========
    if (floor < 8 && exitPos) {
      grid[exitPos.y][exitPos.x] = this.STAIRS;
      entities.push({ type: 'stairs', x: exitPos.x, y: exitPos.y });
    }

    // ========= Boss层放置Boss（紧贴楼梯前面） =========
    let bossEntity = null;
    if (GameData.floorBoss[floor]) {
      // 优先把Boss放在楼梯的相邻格子（上下左右），挡住楼梯入口
      let bossPos = null;
      if (exitPos) {
        const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]]; // 上下左右
        // 找楼梯旁边的空地板格，优先选离玩家更近的（玩家必经之路）
        const candidates = [];
        for (const [dx, dy] of dirs) {
          const nx = exitPos.x + dx;
          const ny = exitPos.y + dy;
          if (nx > 0 && nx < W - 1 && ny > 0 && ny < H - 1
              && grid[ny][nx] === this.FLOOR) {
            const distToPlayer = Math.abs(nx - playerStart.x) + Math.abs(ny - playerStart.y);
            candidates.push({ x: nx, y: ny, dist: distToPlayer });
          }
        }
        if (candidates.length > 0) {
          // 选离玩家最近的那个（玩家走向楼梯时必然先遇到Boss）
          candidates.sort((a, b) => a.dist - b.dist);
          bossPos = candidates[0];
        }
      }
      // 兜底：如果楼梯旁没有空位（极少见），放在离玩家最远处
      if (!bossPos) {
        bossPos = this._placeFarFromPlayer(grid, W, H, playerStart);
      }
      if (bossPos && grid[bossPos.y][bossPos.x] === this.FLOOR) {
        grid[bossPos.y][bossPos.x] = this.BOSS;
        bossEntity = {
          type: 'boss',
          x: bossPos.x,
          y: bossPos.y,
          monsterId: GameData.floorBoss[floor],
          alive: true,
        };
        entities.push(bossEntity);
      }
    }

    // ========= 放置传送门（在去终点的路径上） =========
    // 地图越大门越多：基于地图面积计算
    const stairsEntity = entities.find(e => e.type === 'stairs');
    if (stairsEntity) {
      const mapArea = W * H;
      const portalCount = Math.min(Math.max(2, Math.floor(mapArea / 120)), 12);
      this._placePortalDoors(grid, W, H, entities, portalCount, playerStart, stairsEntity);
    }

    // ========= 分析迷宫结构：找死胡同和计算距离 =========
    const { deadEnds, distMap } = this._analyzeMazeStructure(grid, W, H, playerStart);
    // 按离玩家距离从远到近排序（最远的死胡同放最好的东西）
    deadEnds.sort((a, b) => b.dist - a.dist);

    // 已占用位置集合
    const occupied = new Set();
    occupied.add(`${playerStart.x},${playerStart.y}`);
    if (exitPos) occupied.add(`${exitPos.x},${exitPos.y}`);
    entities.forEach(e => occupied.add(`${e.x},${e.y}`));

    // 可用的死胡同列表（排除已占用的）
    const availableDeadEnds = deadEnds.filter(d => !occupied.has(`${d.x},${d.y}`));

    // ========= 放置怪物 =========
    // 怪物数量随地图面积缩放：基础4 + 每层+2，上限为迷宫面积/30（大地图有更多怪）
    const monsterCount = Math.min(4 + Math.floor(floor * 2), Math.max(8, Math.floor(mazeSize * mazeSize / 30)));
    const monsterTypes = GameData.floorMonsters[floor] || GameData.floorMonsters[1];
    const monsterPositions = [];
    for (let i = 0; i < monsterCount; i++) {
      const pos = this._placeAwayFrom(grid, W, H, playerStart, monsterPositions, 3);
      if (pos) {
        const monsterId = Utils.randPick(monsterTypes);
        grid[pos.y][pos.x] = this.ENEMY;
        monsterPositions.push(pos);
        occupied.add(`${pos.x},${pos.y}`);
        entities.push({
          type: 'enemy',
          x: pos.x,
          y: pos.y,
          monsterId,
          alive: true,
        });
      }
    }

    // ========= 放置宝箱（优先死胡同/尽头） =========
    const chestCount = Utils.randInt(2, Math.min(8, 2 + Math.floor(mazeSize / 4)));
    let deadEndIdx = 0;
    for (let i = 0; i < chestCount; i++) {
      let pos = null;
      // 优先取死胡同位置
      while (deadEndIdx < availableDeadEnds.length) {
        const candidate = availableDeadEnds[deadEndIdx++];
        if (!occupied.has(`${candidate.x},${candidate.y}`) && grid[candidate.y][candidate.x] === this.FLOOR) {
          pos = candidate;
          break;
        }
      }
      // 死胡同用完了，随机放
      if (!pos) pos = this._placeOnFloor(grid, W, H);
      if (pos && grid[pos.y][pos.x] === this.FLOOR) {
        grid[pos.y][pos.x] = this.CHEST;
        occupied.add(`${pos.x},${pos.y}`);
        entities.push({ type: 'chest', x: pos.x, y: pos.y, opened: false });
      }
    }

    // ========= 放置商店（每层必有，固定在起点附近10格内的墙壁中） =========
    {
      const shopPos = this._findShopWallSpot(grid, W, H, playerStart, occupied);
      if (shopPos) {
        grid[shopPos.y][shopPos.x] = this.SHOP;
        occupied.add(`${shopPos.x},${shopPos.y}`);
        entities.push({ type: 'shop', x: shopPos.x, y: shopPos.y });
      }
    }

    // ========= 隐藏墙壁：层数越高越多 =========
    // 第1层: 1~3个, 第2层: 2~4个, 第3层: 3~5个 ...
    const hiddenMin = Math.min(floor, 5);          // 下限: 1,2,3,4,5(封顶5)
    const hiddenMax = Math.min(floor + 2, 8);      // 上限: 3,4,5,6,7,8(封顶8)
    const hiddenCount = hiddenMin + Math.floor(Math.random() * (hiddenMax - hiddenMin + 1));
    for (let i = 0; i < hiddenCount; i++) {
      const hiddenPos = this._findHiddenWallSpot(grid, W, H, playerStart, exitPos);
      if (hiddenPos) {
        grid[hiddenPos.y][hiddenPos.x] = this.HIDDEN;
        occupied.add(`${hiddenPos.x},${hiddenPos.y}`);
        entities.push({ type: 'hidden', x: hiddenPos.x, y: hiddenPos.y, solved: false });
      }
    }

    // ========= 放置地面拾取物（钥匙、血瓶、灯笼） =========
    this._placePickups(grid, W, H, entities, playerStart, floor, availableDeadEnds, deadEndIdx, occupied);

    // ========= 生成迷雾 =========
    const fog = Array.from({ length: H }, () => Array(W).fill(true));
    const visited = Array.from({ length: H }, () => Array(W).fill(false));
    const visionRange = (typeof GameState !== 'undefined') ? GameState.player.visionRange : 1;
    this._revealWithLOS(fog, visited, grid, playerStart.x, playerStart.y, W, H, visionRange);

    return { grid, entities, playerStart, fog, visited, width: W, height: H, bossAlive: !!bossEntity };
  },

  /**
   * 使用 Wilson 算法生成迷宫（Loop-Erased Random Walk）
   * 1. 随机选一个格子加入迷宫
   * 2. 从任意不在迷宫中的格子出发，执行随机游走
   * 3. 如果走到已在迷宫中的格子，将路径（消除环路后）加入迷宫
   * 4. 重复直到所有格子都在迷宫中
   * 优点：生成均匀分布的生成树，迷宫无偏，通道分布更自然
   */
  _generateMazeWilson(grid) {
    const cols = this.MAZE_COLS;
    const rows = this.MAZE_ROWS;

    // 方向: 上、下、左、右
    const dirs = [
      { dr: -1, dc: 0 },  // 上
      { dr: 1, dc: 0 },   // 下
      { dr: 0, dc: -1 },  // 左
      { dr: 0, dc: 1 },   // 右
    ];

    // 先把所有迷宫格（奇数坐标）标记为通道
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        grid[r * 2 + 1][c * 2 + 1] = this.FLOOR;
      }
    }

    // inMaze[r][c] 标记该逻辑格是否已加入迷宫树
    const inMaze = Array.from({ length: rows }, () => Array(cols).fill(false));

    // 收集所有逻辑格坐标，并打乱顺序
    const allCells = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        allCells.push({ r, c });
      }
    }
    // 打乱以获得随机起始点
    for (let i = allCells.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [allCells[i], allCells[j]] = [allCells[j], allCells[i]];
    }

    // Step 1: 随机选第一个格子加入迷宫
    const first = allCells[0];
    inMaze[first.r][first.c] = true;

    // Step 2-4: 对每个不在迷宫中的格子执行 loop-erased random walk
    for (let idx = 1; idx < allCells.length; idx++) {
      const start = allCells[idx];
      if (inMaze[start.r][start.c]) continue; // 已在迷宫中，跳过

      // 记录游走路径中每个格子的"下一步方向"
      // direction[r][c] 记录从 (r,c) 走出时选择的方向索引
      const direction = Array.from({ length: rows }, () => Array(cols).fill(-1));

      // 从 start 开始随机游走，直到碰到已在迷宫中的格子
      let cr = start.r, cc = start.c;
      while (!inMaze[cr][cc]) {
        // 收集有效邻居方向
        const validDirs = [];
        for (let d = 0; d < dirs.length; d++) {
          const nr = cr + dirs[d].dr;
          const nc = cc + dirs[d].dc;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
            validDirs.push(d);
          }
        }
        // 随机选一个方向
        const chosen = validDirs[Math.floor(Math.random() * validDirs.length)];
        direction[cr][cc] = chosen;

        // 移动到下一格
        cr = cr + dirs[chosen].dr;
        cc = cc + dirs[chosen].dc;
      }

      // 现在从 start 沿着 direction 走一遍（loop-erased path），加入迷宫
      cr = start.r;
      cc = start.c;
      while (!inMaze[cr][cc]) {
        inMaze[cr][cc] = true;

        const d = direction[cr][cc];
        const nr = cr + dirs[d].dr;
        const nc = cc + dirs[d].dc;

        // 打通两个逻辑格之间的墙壁
        const wallY = cr * 2 + 1 + dirs[d].dr;
        const wallX = cc * 2 + 1 + dirs[d].dc;
        grid[wallY][wallX] = this.FLOOR;

        cr = nr;
        cc = nc;
      }
    }
  },

  /**
   * 随机额外打通一些墙壁，让迷宫有多条路径（不是"完美迷宫"）
   * 越高层打通越少，增加难度
   */
  _addExtraPassages(grid, W, H, floor) {
    // 打通比例: 低层多一些，高层少一些
    const ratio = Math.max(0.05, 0.20 - floor * 0.02);
    const candidates = [];

    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        if (grid[y][x] !== this.WALL) continue;

        // 检查是否是两个通道之间的墙壁（水平或垂直方向）
        // 水平方向：左右都是通道
        if (x > 0 && x < W - 1 &&
          grid[y][x - 1] === this.FLOOR && grid[y][x + 1] === this.FLOOR &&
          grid[y - 1] && grid[y - 1][x] === this.WALL &&
          grid[y + 1] && grid[y + 1][x] === this.WALL) {
          candidates.push({ x, y });
        }
        // 垂直方向：上下都是通道
        else if (y > 0 && y < H - 1 &&
          grid[y - 1][x] === this.FLOOR && grid[y + 1][x] === this.FLOOR &&
          grid[y][x - 1] === this.WALL && grid[y][x + 1] === this.WALL) {
          candidates.push({ x, y });
        }
      }
    }

    // 随机打通一部分
    const count = Math.floor(candidates.length * ratio);
    for (let i = 0; i < count; i++) {
      const idx = Utils.randInt(0, candidates.length - 1);
      const pos = candidates.splice(idx, 1)[0];
      grid[pos.y][pos.x] = this.FLOOR;
    }
  },

  /**
   * 随机挖小房间（3×3的空间），增加趣味性
   * @param {number} count 房间数量
   */
  _carveSmallRooms(grid, W, H, count) {
    const roomCount = count || Utils.randInt(1, 2);
    for (let i = 0; i < roomCount; i++) {
      // 在奇数坐标上找一个中心点
      const cx = Utils.randInt(2, W - 3);
      const cy = Utils.randInt(2, H - 3);

      // 挖一个3×3的房间
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx > 0 && nx < W - 1 && ny > 0 && ny < H - 1) {
            grid[ny][nx] = this.FLOOR;
          }
        }
      }
    }
  },

  /**
   * 确保所有地板连通（清理孤岛）
   */
  _ensureConnected(grid, W, H) {
    const visited = Array.from({ length: H }, () => Array(W).fill(false));
    let maxGroup = [];
    let tempGroup = [];

    const bfs = (sx, sy) => {
      const queue = [{ x: sx, y: sy }];
      visited[sy][sx] = true;
      tempGroup = [{ x: sx, y: sy }];

      while (queue.length > 0) {
        const { x, y } = queue.shift();
        for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && nx < W && ny >= 0 && ny < H &&
            !visited[ny][nx] && grid[ny][nx] !== this.WALL) {
            visited[ny][nx] = true;
            queue.push({ x: nx, y: ny });
            tempGroup.push({ x: nx, y: ny });
          }
        }
      }
    };

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (grid[y][x] === this.FLOOR && !visited[y][x]) {
          bfs(x, y);
          if (tempGroup.length > maxGroup.length) {
            maxGroup = tempGroup;
          }
        }
      }
    }

    const maxSet = new Set(maxGroup.map(p => `${p.x},${p.y}`));
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (grid[y][x] === this.FLOOR && !maxSet.has(`${x},${y}`)) {
          grid[y][x] = this.WALL;
        }
      }
    }
  },

  /**
   * 在指定区域内放置
   */
  _placeInRegion(grid, W, H, x1, y1, x2, y2) {
    let attempts = 0;
    while (attempts < 100) {
      const x = Utils.randInt(x1, x2);
      const y = Utils.randInt(y1, y2);
      if (x >= 0 && x < W && y >= 0 && y < H && grid[y][x] === this.FLOOR) {
        return { x, y };
      }
      attempts++;
    }
    // 降级：在全图找
    return this._placeOnFloor(grid, W, H);
  },

  /**
   * 在空地板上放置
   */
  _placeOnFloor(grid, W, H) {
    let attempts = 0;
    while (attempts < 200) {
      const x = Utils.randInt(1, W - 2);
      const y = Utils.randInt(1, H - 2);
      if (grid[y][x] === this.FLOOR) {
        return { x, y };
      }
      attempts++;
    }
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        if (grid[y][x] === this.FLOOR) return { x, y };
      }
    }
    return null;
  },

  /**
   * 分析迷宫结构：找出死胡同（只有1个可通行邻居的地板）和BFS距离
   * @returns {{ deadEnds: Array<{x,y,dist}>, distMap: number[][] }}
   */
  _analyzeMazeStructure(grid, W, H, playerStart) {
    // BFS计算从玩家到每个地板的距离
    const distMap = Array.from({ length: H }, () => Array(W).fill(-1));
    const queue = [playerStart];
    distMap[playerStart.y][playerStart.x] = 0;
    while (queue.length > 0) {
      const { x, y } = queue.shift();
      const d = distMap[y][x];
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
        if (distMap[ny][nx] !== -1) continue;
        if (grid[ny][nx] === this.WALL || grid[ny][nx] === this.HIDDEN) continue;
        distMap[ny][nx] = d + 1;
        queue.push({ x: nx, y: ny });
      }
    }

    // 找死胡同：只有1个可通行邻居的地板格子
    const deadEnds = [];
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        if (grid[y][x] !== this.FLOOR) continue;
        let passableNeighbors = 0;
        for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && nx < W && ny >= 0 && ny < H) {
            const cell = grid[ny][nx];
            if (cell !== this.WALL && cell !== this.HIDDEN) {
              passableNeighbors++;
            }
          }
        }
        if (passableNeighbors === 1) {
          deadEnds.push({ x, y, dist: distMap[y][x] >= 0 ? distMap[y][x] : 0 });
        }
      }
    }

    return { deadEnds, distMap };
  },

  /**
   * 放置在离玩家较远的位置
   */
  _placeFarFromPlayer(grid, W, H, playerPos) {
    let best = null;
    let bestDist = 0;

    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        if (grid[y][x] === this.FLOOR) {
          const dist = Math.abs(x - playerPos.x) + Math.abs(y - playerPos.y);
          if (dist > bestDist) {
            bestDist = dist;
            best = { x, y };
          }
        }
      }
    }

    return best || this._placeOnFloor(grid, W, H);
  },

  /**
   * 放置在远离指定位置列表和玩家的位置
   * @param {number} minDist 最小曼哈顿距离
   */
  _placeAwayFrom(grid, W, H, playerPos, existingPositions, minDist) {
    let attempts = 0;
    while (attempts < 300) {
      const x = Utils.randInt(1, W - 2);
      const y = Utils.randInt(1, H - 2);
      if (grid[y][x] !== this.FLOOR) { attempts++; continue; }

      const distToPlayer = Math.abs(x - playerPos.x) + Math.abs(y - playerPos.y);
      if (distToPlayer < minDist) { attempts++; continue; }

      let tooClose = false;
      for (const pos of existingPositions) {
        if (Math.abs(x - pos.x) + Math.abs(y - pos.y) < minDist) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) { attempts++; continue; }

      return { x, y };
    }
    return this._placeOnFloor(grid, W, H);
  },

  /**
   * 找商店墙壁位置 — 在玩家起点附近8~12格的墙壁中找一个位置
   * 要求：是墙壁，且至少有1面紧邻可通行地板（玩家可以走到旁边触发）
   * @param {object} playerStart 玩家起始位置
   * @param {Set} occupied 已占用位置集合
   */
  _findShopWallSpot(grid, W, H, playerStart, occupied) {
    // 先用BFS算出玩家可达的所有FLOOR格子及距离
    const distMap = Array.from({ length: H }, () => Array(W).fill(-1));
    const queue = [{ x: playerStart.x, y: playerStart.y }];
    distMap[playerStart.y][playerStart.x] = 0;
    while (queue.length > 0) {
      const { x, y } = queue.shift();
      const d = distMap[y][x];
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
        if (distMap[ny][nx] !== -1) continue;
        if (grid[ny][nx] === this.WALL || grid[ny][nx] === this.HIDDEN) continue;
        distMap[ny][nx] = d + 1;
        queue.push({ x: nx, y: ny });
      }
    }

    // 寻找起点附近8~12步的墙壁，要求至少有1面邻接可达地板
    const candidates = [];
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        if (grid[y][x] !== this.WALL) continue;
        if (occupied.has(`${x},${y}`)) continue;

        // 检查是否有邻接的可达地板格，且该地板离起点8~12步
        let hasAdjacentFloor = false;
        let minFloorDist = Infinity;
        for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
          if (grid[ny][nx] !== this.WALL && grid[ny][nx] !== this.HIDDEN && distMap[ny][nx] >= 0) {
            hasAdjacentFloor = true;
            if (distMap[ny][nx] < minFloorDist) minFloorDist = distMap[ny][nx];
          }
        }

        if (hasAdjacentFloor && minFloorDist >= 6 && minFloorDist <= 14) {
          candidates.push({ x, y, dist: minFloorDist });
        }
      }
    }

    // 优先选离起点~10步的位置
    candidates.sort((a, b) => Math.abs(a.dist - 10) - Math.abs(b.dist - 10));

    if (candidates.length > 0) {
      // 从距离最优的前几个中随机选一个
      const topN = Math.min(5, candidates.length);
      return candidates[Math.floor(Math.random() * topN)];
    }

    // 降级：找任意墙壁邻接地板的位置
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        if (grid[y][x] !== this.WALL) continue;
        if (occupied.has(`${x},${y}`)) continue;
        for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && nx < W && ny >= 0 && ny < H && distMap[ny][nx] >= 0) {
            return { x, y };
          }
        }
      }
    }

    return null;
  },

  /**
   * 找一个隐藏墙壁的位置
   * 必须是墙壁，且至少有1面紧邻FLOOR通道（玩家可以走到旁边触发）
   * 优先选择只有1面邻接通道的墙壁（更隐蔽）
   * 同时优先选择离终点路线远的墙壁
   * @param {object} playerStart 玩家起始位置，用于BFS可达性检查
   * @param {object} exitPos 楼梯出口位置，用于计算终点路线
   */
  _findHiddenWallSpot(grid, W, H, playerStart, exitPos) {
    // 先用BFS算出玩家可达的所有FLOOR格子
    const reachable = Array.from({ length: H }, () => Array(W).fill(false));
    if (playerStart) {
      const queue = [{ x: playerStart.x, y: playerStart.y }];
      reachable[playerStart.y][playerStart.x] = true;
      while (queue.length > 0) {
        const { x: cx, y: cy } = queue.shift();
        for (const [ddx, ddy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          const nx = cx + ddx, ny = cy + ddy;
          if (nx >= 0 && nx < W && ny >= 0 && ny < H && !reachable[ny][nx]) {
            const cell = grid[ny][nx];
            if (cell !== this.WALL && cell !== this.HIDDEN) {
              reachable[ny][nx] = true;
              queue.push({ x: nx, y: ny });
            }
          }
        }
      }
    }

    // 计算终点路线的格子集合（BFS最短路径上的所有格子）
    const mainPathSet = new Set();
    if (exitPos && playerStart) {
      const path = this._bfsPath(grid, W, H, playerStart, exitPos, true);
      if (path) {
        for (const p of path) {
          mainPathSet.add(`${p.x},${p.y}`);
        }
      }
    }

    const candidates1 = []; // 只有1面邻接（更隐蔽，优先）
    const candidates2 = []; // 2面邻接

    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        if (grid[y][x] !== this.WALL) continue;

        // 检查四面邻接的可达通道数量
        let adjReachable = 0;
        for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && nx < W && ny >= 0 && ny < H &&
            grid[ny][nx] !== this.WALL && reachable[ny][nx]) {
            adjReachable++;
          }
        }

        // 计算到终点路线的最短曼哈顿距离
        let minDistToPath = 9999;
        if (mainPathSet.size > 0) {
          for (const key of mainPathSet) {
            const [px, py] = key.split(',').map(Number);
            const d = Math.abs(x - px) + Math.abs(y - py);
            if (d < minDistToPath) minDistToPath = d;
          }
        }

        if (adjReachable === 1) {
          candidates1.push({ x, y, pathDist: minDistToPath });
        } else if (adjReachable === 2) {
          candidates2.push({ x, y, pathDist: minDistToPath });
        }
      }
    }

    // 按离终点路线距离从远到近排序，优先选远离终点路线的隐蔽位置
    candidates1.sort((a, b) => b.pathDist - a.pathDist);
    candidates2.sort((a, b) => b.pathDist - a.pathDist);

    // 优先选只有1面邻接的（更隐蔽），从中挑最远离终点路线的（前1/3随机选）
    if (candidates1.length > 0) {
      const topN = Math.max(1, Math.ceil(candidates1.length / 3));
      return candidates1[Math.floor(Math.random() * topN)];
    }
    if (candidates2.length > 0) {
      const topN = Math.max(1, Math.ceil(candidates2.length / 3));
      return candidates2[Math.floor(Math.random() * topN)];
    }
    return null;
  },

  /**
   * BFS寻路（忽略门的阻挡，只看可通行地板）
   * 返回从start到end的路径（坐标数组），如果不可达返回null
   */
  _bfsPath(grid, W, H, start, end, ignoreDoors) {
    const visited = Array.from({ length: H }, () => Array(W).fill(false));
    const parent = Array.from({ length: H }, () => Array(W).fill(null));
    const queue = [start];
    visited[start.y][start.x] = true;

    while (queue.length > 0) {
      const { x, y } = queue.shift();
      if (x === end.x && y === end.y) {
        // 回溯路径
        const path = [];
        let cur = end;
        while (cur) {
          path.unshift(cur);
          cur = parent[cur.y][cur.x];
        }
        return path;
      }
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
        if (visited[ny][nx]) continue;
        const cell = grid[ny][nx];
        if (cell === this.WALL || cell === this.HIDDEN || cell === this.SHOP) continue;
        if (!ignoreDoors && cell === this.DOOR) continue;
        visited[ny][nx] = true;
        parent[ny][nx] = { x, y };
        queue.push({ x: nx, y: ny });
      }
    }
    return null;
  },

  /**
   * 在玩家到楼梯的路径上放置传送门
   * 规则：
   * - 第一个传送门距起点 10~20 步
   * - 最后一个传送门（终点门）距终点 8~10 步，不会消失，有特殊标识
   * - 主路径上每 20~40 步放一个传送门
   * - 主路径之外的区域也每 20~40 步放传送门，打开后传送到最近的主路径传送门
   * - 所有门打开后都传送到离终点更近的下一个主路径传送门
   */
  _placePortalDoors(grid, W, H, entities, count, playerStart, stairsEntity) {
    // BFS找到玩家到楼梯的最短路径（忽略门，因为此时还没有门）
    const path = this._bfsPath(grid, W, H, playerStart, stairsEntity, true);
    if (!path || path.length < 15) return; // 路径太短不放门

    const pathLen = path.length;
    const entitySet = new Set(entities.map(e => `${e.x},${e.y}`));

    // 路径上的候选位置（排除已有实体的位置）
    const candidates = [];
    for (let i = 0; i < pathLen; i++) {
      const p = path[i];
      if (entitySet.has(`${p.x},${p.y}`)) continue;
      if (grid[p.y][p.x] !== this.FLOOR) continue;
      candidates.push({ x: p.x, y: p.y, pathIndex: i, distToStart: i, distToEnd: pathLen - 1 - i });
    }

    if (candidates.length === 0) return;

    // ========= 第1步：放置终点最近传送门（8~10步） =========
    const nearEndCandidates = candidates.filter(c => c.distToEnd >= 8 && c.distToEnd <= 10);
    let endPortal = null;
    if (nearEndCandidates.length > 0) {
      endPortal = nearEndCandidates[Math.floor(Math.random() * nearEndCandidates.length)];
    } else {
      // 降级：选距终点最合理的位置
      const fallback = candidates.filter(c => c.distToEnd >= 6 && c.distToEnd <= 12);
      if (fallback.length > 0) {
        endPortal = fallback[Math.floor(Math.random() * fallback.length)];
      }
    }

    // ========= 第2步：放置起点附近传送门（10~20步） =========
    const nearStartCandidates = candidates.filter(c => c.distToStart >= 10 && c.distToStart <= 20);
    let startPortal = null;
    if (nearStartCandidates.length > 0) {
      startPortal = nearStartCandidates[Math.floor(Math.random() * nearStartCandidates.length)];
    } else {
      const fallback = candidates.filter(c => c.distToStart >= 5 && c.distToStart <= 25);
      if (fallback.length > 0) {
        startPortal = fallback[Math.floor(Math.random() * fallback.length)];
      }
    }

    // ========= 第3步：在主路径上每20~40步放一个传送门 =========
    const mainPortals = [];

    // 先确定起点门和终点门的pathIndex范围
    const startIdx = startPortal ? startPortal.pathIndex : 0;
    const endIdx = endPortal ? endPortal.pathIndex : pathLen - 1;

    // 在startIdx和endIdx之间每20~40步放门
    if (startPortal) mainPortals.push(startPortal);

    // 从起点门之后开始，每隔20~40步放一个
    let nextMinStep = startIdx + 20;
    for (const cand of candidates) {
      if (cand.pathIndex <= startIdx) continue;
      if (endPortal && cand.pathIndex >= endIdx) continue;
      if (cand.pathIndex < nextMinStep) continue;

      // 确保和已放置的门间隔够大
      let tooClose = false;
      for (const p of mainPortals) {
        if (Math.abs(cand.pathIndex - p.pathIndex) < 20) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      mainPortals.push(cand);
      // 下一个门至少再隔20步
      nextMinStep = cand.pathIndex + 20;
    }

    // 加入终点门
    if (endPortal) mainPortals.push(endPortal);

    // 按路径顺序排序
    mainPortals.sort((a, b) => a.pathIndex - b.pathIndex);

    // ========= 第4步：在主路径之外放置分支传送门 =========
    // 找所有不在主路径上的地板格子，按BFS距离分组
    const pathSet = new Set(path.map(p => `${p.x},${p.y}`));
    const mainPortalSet = new Set(mainPortals.map(p => `${p.x},${p.y}`));

    // BFS从玩家出发，计算所有地板的距离
    const distFromStart = Array.from({ length: H }, () => Array(W).fill(-1));
    const bfsQueue = [{ x: playerStart.x, y: playerStart.y }];
    distFromStart[playerStart.y][playerStart.x] = 0;
    while (bfsQueue.length > 0) {
      const { x, y } = bfsQueue.shift();
      const d = distFromStart[y][x];
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
        if (distFromStart[ny][nx] !== -1) continue;
        if (grid[ny][nx] === this.WALL || grid[ny][nx] === this.HIDDEN) continue;
        distFromStart[ny][nx] = d + 1;
        bfsQueue.push({ x: nx, y: ny });
      }
    }

    // 收集非主路径上的地板格子作为分支传送门候选
    const branchCandidates = [];
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        if (grid[y][x] !== this.FLOOR) continue;
        if (pathSet.has(`${x},${y}`)) continue;
        if (entitySet.has(`${x},${y}`)) continue;
        if (distFromStart[y][x] < 10) continue; // 太近不放
        branchCandidates.push({ x, y, dist: distFromStart[y][x] });
      }
    }

    // 按距离排序
    branchCandidates.sort((a, b) => a.dist - b.dist);

    // 每20~40步放一个分支传送门
    const branchPortals = [];
    let lastBranchDist = -30; // 初始值保证第一个能放

    for (const cand of branchCandidates) {
      if (cand.dist - lastBranchDist < 20) continue;
      if (cand.dist - lastBranchDist > 40 && branchCandidates.some(c => c.dist >= lastBranchDist + 20 && c.dist <= lastBranchDist + 40)) {
        continue; // 还有更合适的候选
      }

      // 确保和已有传送门距离够远（曼哈顿距离）
      let tooCloseToExisting = false;
      for (const p of [...mainPortals, ...branchPortals]) {
        if (Math.abs(cand.x - p.x) + Math.abs(cand.y - p.y) < 8) {
          tooCloseToExisting = true;
          break;
        }
      }
      if (tooCloseToExisting) continue;

      branchPortals.push(cand);
      lastBranchDist = cand.dist;
    }

    // ========= 第5步：放置所有传送门到地图 =========
    // 主路径传送门：portalOrder递增，最后一个是终点门
    let portalOrder = 0;
    for (let i = 0; i < mainPortals.length; i++) {
      const p = mainPortals[i];
      const isEndPortal = (endPortal && p.x === endPortal.x && p.y === endPortal.y);
      grid[p.y][p.x] = this.DOOR;
      entities.push({
        type: 'door',
        x: p.x,
        y: p.y,
        locked: true,
        portalOrder: portalOrder,
        onMainPath: true,
        isEndPortal: isEndPortal,  // 离终点最近的传送门标记
      });
      portalOrder++;
    }

    // 分支传送门：找到离它最近的主路径传送门，传送目标为该主路径门
    for (const bp of branchPortals) {
      // 找距离最近的主路径传送门
      let nearestMainIdx = -1;
      let nearestDist = Infinity;
      for (let i = 0; i < mainPortals.length; i++) {
        const mp = mainPortals[i];
        const d = Math.abs(bp.x - mp.x) + Math.abs(bp.y - mp.y);
        if (d < nearestDist) {
          nearestDist = d;
          nearestMainIdx = i;
        }
      }

      grid[bp.y][bp.x] = this.DOOR;
      entities.push({
        type: 'door',
        x: bp.x,
        y: bp.y,
        locked: true,
        portalOrder: -1,  // 分支门用-1标记
        onMainPath: false,
        isEndPortal: false,
        teleportToMainIdx: nearestMainIdx,  // 传送到最近的主路径传送门
      });
    }
  },

  /**
   * 放置地面拾取物（钥匙、血瓶、灯笼等）
   * 物品优先放在死胡同/迷宫尽头
   */
  _placePickups(grid, W, H, entities, playerStart, floor, deadEnds, deadEndStartIdx, occupied) {
    // 分类空地板：死胡同 > 普通地板
    const deadEndPositions = [];
    const openFloors = [];

    // 收集未使用的死胡同
    const deadEndSet = new Set();
    if (deadEnds) {
      for (let i = deadEndStartIdx || 0; i < deadEnds.length; i++) {
        const d = deadEnds[i];
        if (occupied.has(`${d.x},${d.y}`)) continue;
        if (grid[d.y][d.x] !== this.FLOOR) continue;
        deadEndSet.add(`${d.x},${d.y}`);
        deadEndPositions.push({ x: d.x, y: d.y });
      }
    }

    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        if (grid[y][x] !== this.FLOOR) continue;
        if (occupied.has(`${x},${y}`)) continue;
        if (deadEndSet.has(`${x},${y}`)) continue;
        if (Math.abs(x - playerStart.x) + Math.abs(y - playerStart.y) > 3) {
          openFloors.push({ x, y });
        }
      }
    }

    // 打乱列表
    Utils.shuffle(deadEndPositions);
    Utils.shuffle(openFloors);

    // 取位置的优先级队列
    let deIdx = 0, ofIdx = 0;

    // 从死胡同取位置（最高优先级）
    const pickDeadEnd = () => {
      while (deIdx < deadEndPositions.length) {
        const p = deadEndPositions[deIdx++];
        if (!occupied.has(`${p.x},${p.y}`) && grid[p.y][p.x] === this.FLOOR) return p;
      }
      return null;
    };

    // 从任意位置取（死胡同优先，再开放区）
    const pickAny = () => {
      const p = pickDeadEnd();
      if (p) return p;
      while (ofIdx < openFloors.length) {
        const p2 = openFloors[ofIdx++];
        if (!occupied.has(`${p2.x},${p2.y}`) && grid[p2.y][p2.x] === this.FLOOR) return p2;
      }
      return null;
    };

    // ========= 构建拾取物列表 =========
    const pickups = [];

    // ---- 传送石（开传送门用）—— 留1把在开放区保底，其余放死胡同 ----
    const totalYkeyTarget = Math.min(2 + Math.floor(floor * 0.5), 5);
    for (let i = 0; i < totalYkeyTarget; i++) {
      pickups.push({ pickupId: 'yellow_key', pickupType: 'item', placement: i < 1 ? 'open' : 'dead_end' });
    }

    // 红钥匙（开宝箱用）—— 放死胡同
    const totalRkeyTarget = Math.min(1 + Math.floor(floor * 0.3), 3);
    for (let i = 0; i < totalRkeyTarget; i++) {
      pickups.push({ pickupId: 'key', pickupType: 'item', placement: 'dead_end' });
    }

    // 血瓶 —— 尽量放死胡同
    const totalPotionTarget = Math.min(2 + Math.floor(floor * 0.5), 5);
    const potionInGroups = pickups.filter(p => p.pickupId === 'potion_hp' || p.pickupId === 'potion_hp_big').length;
    const potionRemaining = Math.max(0, totalPotionTarget - potionInGroups);
    for (let i = 0; i < potionRemaining; i++) {
      const isBig = floor >= 4 && Math.random() < 0.3;
      pickups.push({
        pickupId: isBig ? 'potion_hp_big' : 'potion_hp',
        pickupType: 'item',
        placement: 'dead_end',
      });
    }

    // 打乱拾取物顺序
    Utils.shuffle(pickups);

    for (const pickup of pickups) {
      let pos = null;
      switch (pickup.placement) {
        case 'dead_end':
          pos = pickDeadEnd();
          if (!pos) pos = pickAny();
          break;
        case 'open':
          // 开放区优先
          while (ofIdx < openFloors.length) {
            const p = openFloors[ofIdx++];
            if (!occupied.has(`${p.x},${p.y}`) && grid[p.y][p.x] === this.FLOOR) {
              pos = p;
              break;
            }
          }
          if (!pos) pos = pickAny();
          break;
        default:
          pos = pickAny();
          break;
      }

      if (pos && grid[pos.y][pos.x] === this.FLOOR) {
        grid[pos.y][pos.x] = this.PICKUP;
        occupied.add(`${pos.x},${pos.y}`);
        entities.push({
          type: 'pickup',
          x: pos.x,
          y: pos.y,
          pickupId: pickup.pickupId,
          pickupType: pickup.pickupType,
          collected: false,
        });
      }
    }
  },

  /**
   * 使用BFS洪水填充算法揭开迷雾
   * 视野N = 英雄N步能走到的范围
   * 视野不能穿透墙壁、怪物、Boss和关闭的门（但这些遮挡物本身可见）
   * @param {number} range 视野范围（步数）
   */
  _revealWithLOS(fog, visited, grid, px, py, W, H, range) {
    // 玩家当前位置总是可见
    if (px >= 0 && px < W && py >= 0 && py < H) {
      fog[py][px] = false;
      visited[py][px] = true;
    }

    // BFS洪水填充：从玩家位置向四个方向扩散
    const dist = Array.from({ length: H }, () => Array(W).fill(-1));
    dist[py][px] = 0;
    const queue = [{ x: px, y: py }];

    while (queue.length > 0) {
      const { x, y } = queue.shift();
      const d = dist[y][x];

      // 已经到达视野上限，不再扩散
      if (d >= range) continue;

      // 当前格子是遮挡物（墙/怪/门），自身可见但不穿透
      const curType = grid[y][x];
      if (d > 0 && this._isVisionBlocker(curType)) continue;

      // 向四个方向扩散（上下左右，对应"一步"的概念）
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
        if (dist[ny][nx] !== -1) continue; // 已访问

        dist[ny][nx] = d + 1;
        // 揭开该格子的迷雾（遮挡物本身也能看见）
        fog[ny][nx] = false;
        visited[ny][nx] = true;
        queue.push({ x: nx, y: ny });
      }
    }

    // 确保已访问过的格子保持可见（记忆效果）
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (visited[y][x]) {
          fog[y][x] = false;
        }
      }
    }
  },

  /**
   * 判断一个格子是否是视野遮挡物
   * 墙壁、隐藏墙、商店墙、关闭的门、怪物、Boss都会阻挡视野扩散
   */
  _isVisionBlocker(cellType) {
    return cellType === this.WALL
      || cellType === this.HIDDEN
      || cellType === this.SHOP
      || cellType === this.ENEMY
      || cellType === this.BOSS;
  },

  /**
   * 移动后揭开迷雾（使用视线遮挡算法）
   */
  revealFog(mapData, px, py) {
    const range = (typeof GameState !== 'undefined') ? GameState.player.visionRange : 1;
    if (!mapData.visited) {
      mapData.visited = Array.from({ length: mapData.height }, () => Array(mapData.width).fill(false));
    }
    this._revealWithLOS(mapData.fog, mapData.visited, mapData.grid, px, py, mapData.width, mapData.height, range);
  },

  /**
   * 找迷宫中最长路径（两次BFS法）
   * 1. 从任意地板格BFS，找到距离最远的点A
   * 2. 从A再BFS，找到距离最远的点B
   * 3. A→B即为最长路径
   * @returns {{ start: {x,y}, end: {x,y}, length: number }}
   */
  _findLongestPath(grid, W, H) {
    // 找第一个地板格作为BFS起始点
    let firstFloor = null;
    for (let y = 1; y < H - 1 && !firstFloor; y++) {
      for (let x = 1; x < W - 1 && !firstFloor; x++) {
        if (grid[y][x] === this.FLOOR) {
          firstFloor = { x, y };
        }
      }
    }
    if (!firstFloor) {
      // 极端兜底：没找到地板，返回(1,1)
      return { start: { x: 1, y: 1 }, end: { x: W - 2, y: H - 2 }, length: 0 };
    }

    // 第一次BFS：找到离 firstFloor 最远的点 A
    const resultA = this._bfsFarthest(grid, W, H, firstFloor);
    // 第二次BFS：从 A 出发，找到最远的点 B
    const resultB = this._bfsFarthest(grid, W, H, resultA.farthest);

    return {
      start: resultA.farthest,   // 路径一端 → 玩家起点
      end: resultB.farthest,     // 路径另一端 → 楼梯
      length: resultB.distance,
    };
  },

  /**
   * BFS从起点出发，找到最远的地板格子
   * @returns {{ farthest: {x,y}, distance: number }}
   */
  _bfsFarthest(grid, W, H, start) {
    const dist = Array.from({ length: H }, () => Array(W).fill(-1));
    const queue = [start];
    dist[start.y][start.x] = 0;

    let farthest = start;
    let maxDist = 0;

    while (queue.length > 0) {
      const { x, y } = queue.shift();
      const d = dist[y][x];

      if (d > maxDist) {
        maxDist = d;
        farthest = { x, y };
      }

      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
        if (dist[ny][nx] !== -1) continue;
        if (grid[ny][nx] !== this.FLOOR) continue;
        dist[ny][nx] = d + 1;
        queue.push({ x: nx, y: ny });
      }
    }

    return { farthest, distance: maxDist };
  }
};
