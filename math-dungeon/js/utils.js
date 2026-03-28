/**
 * 工具函数模块
 */
const Utils = {
  /**
   * 获取DOM元素
   */
  $(selector) {
    return document.querySelector(selector);
  },

  $$(selector) {
    return document.querySelectorAll(selector);
  },

  /**
   * 随机整数 [min, max]
   */
  randInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  },

  /**
   * 从数组随机取一个
   */
  randPick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  },

  /**
   * 数组随机打乱 (Fisher-Yates)
   */
  shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  },

  /**
   * 延时
   */
  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  },

  /**
   * 显示 Toast 提示
   */
  toast(msg, duration = 2300) {
    const container = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = msg;
    container.appendChild(el);
    setTimeout(() => {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, duration);
  },

  /**
   * 显示浮动伤害数字
   */
  showDamageNumber(containerId, text, type = 'damage') {
    const container = document.getElementById(containerId);
    if (!container) return;
    const el = document.createElement('div');
    el.className = `damage-number ${type}`;
    el.textContent = text;
    el.style.left = Utils.randInt(-30, 30) + 'px';
    container.appendChild(el);
    setTimeout(() => {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 1100);
  },

  /**
   * 播放斩击特效
   */
  showSlashEffect(emoji = '⚔️') {
    const effects = document.getElementById('battle-effects');
    const el = document.createElement('div');
    el.className = 'slash-effect';
    el.textContent = emoji;
    el.style.opacity = '1';
    effects.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      setTimeout(() => {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 300);
    }, 400);
  },

  /**
   * 切换屏幕
   */
  switchScreen(screenId) {
    document.querySelectorAll('.screen').forEach(s => {
      s.classList.remove('active');
    });
    const target = document.getElementById(screenId);
    if (target) {
      target.classList.add('active');
    }
  },

  /**
   * 显示模态框
   */
  showModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.style.display = 'flex';
  },

  /**
   * 隐藏模态框
   */
  hideModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.style.display = 'none';
  },

  /**
   * clamp
   */
  clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  },

  /**
   * 深拷贝
   */
  deepCopy(obj) {
    return JSON.parse(JSON.stringify(obj));
  }
};
