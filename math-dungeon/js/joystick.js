/**
 * 虚拟摇杆组件 - 手机触摸控制
 * 功能：触摸屏幕时在触摸点出现摇杆，滑动选择方向，按住持续移动
 */
const Joystick = {
  // 配置
  config: {
    baseRadius: 60,       // 摇杆底座半径
    knobRadius: 28,       // 摇杆旋钮半径
    deadZone: 15,         // 死区（像素），低于此距离不触发方向
    moveInterval: 180,    // 连续移动间隔（毫秒）
    firstMoveDelay: 120,  // 首次移动延迟
  },

  // 状态
  _active: false,
  _startX: 0,
  _startY: 0,
  _currentDir: null,    // 当前方向 {dx, dy}
  _moveTimer: null,     // 连续移动定时器
  _touchId: null,       // 追踪触摸ID
  _el: null,            // 摇杆DOM根元素
  _baseEl: null,        // 底座元素
  _knobEl: null,        // 旋钮元素
  _arrowEls: {},        // 方向箭头元素
  _dirLabel: null,      // 方向指示线条

  /**
   * 初始化 - 创建DOM并绑定事件
   */
  init() {
    // 如果不是触摸设备，不初始化
    if (!('ontouchstart' in window)) return;

    this._createDOM();
    this._bindEvents();
  },

  /**
   * 创建摇杆DOM结构
   */
  _createDOM() {
    // 摇杆容器（全屏覆盖层，位于地图视口之上）
    const el = document.createElement('div');
    el.id = 'joystick-overlay';
    el.className = 'joystick-overlay';
    this._el = el;

    // 底座
    const base = document.createElement('div');
    base.className = 'joystick-base';
    this._baseEl = base;

    // 方向指示箭头
    const dirs = [
      { key: 'up',    label: '▲', dx: 0, dy: -1 },
      { key: 'down',  label: '▼', dx: 0, dy: 1 },
      { key: 'left',  label: '◀', dx: -1, dy: 0 },
      { key: 'right', label: '▶', dx: 1, dy: 0 },
    ];

    dirs.forEach(d => {
      const arrow = document.createElement('div');
      arrow.className = `joystick-arrow joystick-arrow-${d.key}`;
      arrow.textContent = d.label;
      arrow.dataset.dx = d.dx;
      arrow.dataset.dy = d.dy;
      base.appendChild(arrow);
      this._arrowEls[d.key] = arrow;
    });

    // 中心十字线
    const crossH = document.createElement('div');
    crossH.className = 'joystick-cross joystick-cross-h';
    base.appendChild(crossH);

    const crossV = document.createElement('div');
    crossV.className = 'joystick-cross joystick-cross-v';
    base.appendChild(crossV);

    // 旋钮
    const knob = document.createElement('div');
    knob.className = 'joystick-knob';
    this._knobEl = knob;

    base.appendChild(knob);
    el.appendChild(base);

    // 插入到地图界面内
    const mapScreen = document.getElementById('screen-map');
    if (mapScreen) {
      mapScreen.appendChild(el);
    }
  },

  /**
   * 绑定触摸事件
   */
  _bindEvents() {
    const overlay = this._el;
    if (!overlay) return;

    // 在整个地图视口上监听触摸
    const mapViewport = document.getElementById('map-viewport');
    if (!mapViewport) return;

    mapViewport.addEventListener('touchstart', (e) => {
      this._onTouchStart(e);
    }, { passive: false });

    mapViewport.addEventListener('touchmove', (e) => {
      this._onTouchMove(e);
    }, { passive: false });

    mapViewport.addEventListener('touchend', (e) => {
      this._onTouchEnd(e);
    }, { passive: false });

    mapViewport.addEventListener('touchcancel', (e) => {
      this._onTouchEnd(e);
    }, { passive: false });
  },

  /**
   * 触摸开始 - 显示摇杆
   */
  _onTouchStart(e) {
    // 只在地图界面激活
    const screen = document.querySelector('.screen.active');
    if (!screen || screen.id !== 'screen-map') return;
    if (!Game.mapData) return;

    // 如果已经有激活的摇杆，忽略新触摸
    if (this._active) return;

    e.preventDefault();

    const touch = e.touches[0];
    this._touchId = touch.identifier;
    this._startX = touch.clientX;
    this._startY = touch.clientY;
    this._active = true;
    this._currentDir = null;

    // 定位摇杆到触摸点
    this._baseEl.style.left = (this._startX - this.config.baseRadius) + 'px';
    this._baseEl.style.top = (this._startY - this.config.baseRadius) + 'px';

    // 重置旋钮到中心
    this._knobEl.style.transform = 'translate(0px, 0px)';

    // 显示
    this._el.classList.add('active');
    this._resetArrows();
  },

  /**
   * 触摸移动 - 计算方向
   */
  _onTouchMove(e) {
    if (!this._active) return;
    e.preventDefault();

    // 找到对应的触摸点
    let touch = null;
    for (let i = 0; i < e.touches.length; i++) {
      if (e.touches[i].identifier === this._touchId) {
        touch = e.touches[i];
        break;
      }
    }
    if (!touch) return;

    const dx = touch.clientX - this._startX;
    const dy = touch.clientY - this._startY;
    const dist = Math.sqrt(dx * dx + dy * dy);

    // 限制旋钮在底座范围内
    const maxDist = this.config.baseRadius - this.config.knobRadius;
    let clampedX = dx;
    let clampedY = dy;
    if (dist > maxDist) {
      const ratio = maxDist / dist;
      clampedX = dx * ratio;
      clampedY = dy * ratio;
    }

    // 移动旋钮
    this._knobEl.style.transform = `translate(${clampedX}px, ${clampedY}px)`;

    // 判断方向
    if (dist < this.config.deadZone) {
      // 在死区内，停止移动
      this._setDirection(null);
      return;
    }

    // 确定主方向（上下左右四选一）
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);
    let dir = null;

    if (absDx > absDy) {
      dir = dx > 0 ? { dx: 1, dy: 0, key: 'right' } : { dx: -1, dy: 0, key: 'left' };
    } else {
      dir = dy > 0 ? { dx: 0, dy: 1, key: 'down' } : { dx: 0, dy: -1, key: 'up' };
    }

    this._setDirection(dir);
  },

  /**
   * 触摸结束 - 隐藏摇杆
   */
  _onTouchEnd(e) {
    if (!this._active) return;

    // 检查是否是追踪的触摸点结束
    let found = false;
    if (e.changedTouches) {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === this._touchId) {
          found = true;
          break;
        }
      }
    }
    if (!found && e.type !== 'touchcancel') return;

    this._active = false;
    this._touchId = null;
    this._setDirection(null);

    // 隐藏摇杆
    this._el.classList.remove('active');

    // 重置旋钮
    this._knobEl.style.transform = 'translate(0px, 0px)';
    this._resetArrows();
  },

  /**
   * 设置当前方向（并启动/停止连续移动）
   */
  _setDirection(dir) {
    const oldKey = this._currentDir ? this._currentDir.key : null;
    const newKey = dir ? dir.key : null;

    if (oldKey === newKey) return; // 方向没变

    this._currentDir = dir;

    // 更新箭头高亮
    this._resetArrows();
    if (dir) {
      const arrowEl = this._arrowEls[dir.key];
      if (arrowEl) {
        arrowEl.classList.add('active');
      }
    }

    // 停止旧的移动定时器
    this._stopMoveTimer();

    // 启动新方向的移动
    if (dir) {
      // 立即执行一次移动
      this._doMove(dir.dx, dir.dy);

      // 启动连续移动定时器
      this._moveTimer = setInterval(() => {
        if (this._currentDir) {
          this._doMove(this._currentDir.dx, this._currentDir.dy);
        }
      }, this.config.moveInterval);
    }
  },

  /**
   * 执行一次移动
   */
  _doMove(dx, dy) {
    if (!Game.mapData) return;
    const screen = document.querySelector('.screen.active');
    if (!screen || screen.id !== 'screen-map') {
      this._stopMoveTimer();
      return;
    }
    Game._movePlayer(dx, dy);
  },

  /**
   * 停止连续移动
   */
  _stopMoveTimer() {
    if (this._moveTimer) {
      clearInterval(this._moveTimer);
      this._moveTimer = null;
    }
  },

  /**
   * 重置所有箭头为非激活
   */
  _resetArrows() {
    Object.values(this._arrowEls).forEach(el => {
      el.classList.remove('active');
    });
  }
};
