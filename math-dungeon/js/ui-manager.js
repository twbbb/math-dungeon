/**
 * UI管理器
 */
const UIManager = {
  /**
   * 初始化标题界面
   */
  initTitleScreen() {
    // 生成星星背景
    const stars = document.querySelector('.title-stars');
    stars.innerHTML = '';
    for (let i = 0; i < 60; i++) {
      const star = document.createElement('div');
      star.className = 'title-star';
      star.style.left = Math.random() * 100 + '%';
      star.style.top = Math.random() * 100 + '%';
      star.style.setProperty('--duration', (2 + Math.random() * 3) + 's');
      star.style.setProperty('--delay', (Math.random() * 3) + 's');
      star.style.width = (1 + Math.random() * 3) + 'px';
      star.style.height = star.style.width;
      stars.appendChild(star);
    }

    // 检查存档
    if (GameState.hasSave()) {
      document.getElementById('btn-continue').style.display = 'block';
    }
  },

  /**
   * 初始化设置界面
   */
  initSettings() {
    const soundToggle = document.getElementById('toggle-sound');
    const musicToggle = document.getElementById('toggle-music');
    const modeSelect = document.getElementById('select-mode');

    soundToggle.dataset.on = GameState.settings.sound.toString();
    musicToggle.dataset.on = GameState.settings.music.toString();
    modeSelect.value = GameState.settings.answerMode;

    soundToggle.onclick = () => {
      const isOn = soundToggle.dataset.on === 'true';
      soundToggle.dataset.on = (!isOn).toString();
      GameState.settings.sound = !isOn;
      SoundManager.setEnabled(!isOn);
      if (!isOn) SoundManager.playClick(); // 开启时播放一下反馈
    };

    musicToggle.onclick = () => {
      const isOn = musicToggle.dataset.on === 'true';
      musicToggle.dataset.on = (!isOn).toString();
      GameState.settings.music = !isOn;
      SoundManager.setBgmEnabled(!isOn);
    };

    modeSelect.onchange = () => {
      GameState.settings.answerMode = modeSelect.value;
    };
  },

  /**
   * 更新HUD
   */
  updateHUD() {
    const p = GameState.player;

    document.getElementById('hud-hp').textContent = p.hp;
    document.getElementById('hud-atk').textContent = GameState.getTotalAtk();
    document.getElementById('hud-def').textContent = GameState.getTotalDef();
    document.getElementById('hud-yellow-keys').textContent = p.yellowKeys;
    document.getElementById('hud-red-keys').textContent = p.redKeys;
    document.getElementById('hud-level').textContent = p.level;
    document.getElementById('hud-floor-text').textContent = `第${p.floor}层`;
    document.getElementById('hud-gold').textContent = p.gold;
    document.getElementById('hud-vision').textContent = p.visionRange;

    // 真实之眼状态
    const eyeEl = document.getElementById('hud-btn-eye');
    if (eyeEl) {
      eyeEl.style.display = p.hasEyeOfTruth ? '' : 'none';
    }
  },

  /**
   * 初始化HUD所有属性的点击提示
   */
  initHudClicks() {
    const clickMap = {
      'hud-btn-floor': () => {
        const p = GameState.player;
        return `🏰 当前第 ${p.floor} 层`;
      },
      'hud-lv-btn': () => {
        const p = GameState.player;
        const expNeeded = GameData.getExpForLevel(p.level);
        return `⭐ Lv.${p.level}　经验：${p.exp} / ${expNeeded}`;
      },
      'hud-btn-hp': () => {
        const p = GameState.player;
        return `❤️ 生命值：${p.hp}`;
      },
      'hud-btn-atk': () => {
        const total = GameState.getTotalAtk();
        return `⚔️ 攻击力：${total}`;
      },
      'hud-btn-def': () => {
        const total = GameState.getTotalDef();
        return `🛡️ 防御力：${total}`;
      },
      'hud-btn-gold': () => {
        const p = GameState.player;
        return `💰 金币：${p.gold}`;
      },
      'hud-btn-ykey': () => {
        const p = GameState.player;
        return `🔮 传送石：${p.yellowKeys} 个　激活传送门`;
      },
      'hud-btn-rkey': () => {
        const p = GameState.player;
        return `🗝️ 红钥匙：${p.redKeys} 把　开宝箱`;
      },
      'hud-btn-vision': () => {
        const p = GameState.player;
        return `🔭 视野范围：${p.visionRange} 格`;
      },
      'hud-btn-eye': () => {
        return `👁️‍🗨️ 真实之眼：已激活　点击怪物可查看属性`;
      },
    };

    for (const [id, msgFn] of Object.entries(clickMap)) {
      const el = document.getElementById(id);
      if (!el) continue;
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        Utils.toast(msgFn());
      });
    }
  },
};
