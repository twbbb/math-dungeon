/**
 * 音效管理器 - 基于 Web Audio API 合成音效
 * 无需外部音频文件，通过振荡器和增益节点实时生成
 */
const SoundManager = {
  _ctx: null,       // AudioContext
  _enabled: true,   // 音效是否开启
  _bgmEnabled: true,// 背景音乐是否开启
  _bgmGain: null,   // BGM增益节点
  _bgmOsc: null,    // BGM振荡器
  _bgmPlaying: false,

  /**
   * 初始化（懒加载，首次交互时创建）
   */
  _init() {
    if (this._ctx) return;
    try {
      this._ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) {
      console.warn('Web Audio API not supported');
    }
  },

  /**
   * 恢复 AudioContext（iOS/Chrome 需要用户交互后恢复）
   */
  _resume() {
    if (this._ctx && this._ctx.state === 'suspended') {
      this._ctx.resume();
    }
  },

  /**
   * 设置音效开关
   */
  setEnabled(on) {
    this._enabled = on;
  },

  /**
   * 设置背景音乐开关
   */
  setBgmEnabled(on) {
    this._bgmEnabled = on;
    if (!on) {
      this.stopBgm();
    } else {
      // 开启BGM时，如果当前在地图界面，自动开始播放
      const activeScreen = document.querySelector('.screen.active');
      if (activeScreen && activeScreen.id === 'screen-map') {
        this.startMapBgm();
      }
    }
  },

  // ============================================================
  //  基础音频工具
  // ============================================================

  /**
   * 播放一个音调
   * @param {number} freq - 频率 Hz
   * @param {string} type - 波形: sine, square, triangle, sawtooth
   * @param {number} duration - 持续秒数
   * @param {number} volume - 音量 0~1
   * @param {number} delay - 延迟秒数
   */
  _playTone(freq, type, duration, volume = 0.3, delay = 0) {
    this._init();
    this._resume();
    if (!this._ctx || !this._enabled) return;

    const now = this._ctx.currentTime + delay;
    const osc = this._ctx.createOscillator();
    const gain = this._ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this._ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.05);
  },

  /**
   * 播放滑音（频率渐变）
   */
  _playSlide(startFreq, endFreq, type, duration, volume = 0.3, delay = 0) {
    this._init();
    this._resume();
    if (!this._ctx || !this._enabled) return;

    const now = this._ctx.currentTime + delay;
    const osc = this._ctx.createOscillator();
    const gain = this._ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.linearRampToValueAtTime(endFreq, now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this._ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.05);
  },

  /**
   * 播放噪声
   */
  _playNoise(duration, volume = 0.1, delay = 0) {
    this._init();
    this._resume();
    if (!this._ctx || !this._enabled) return;

    const now = this._ctx.currentTime + delay;
    const bufferSize = this._ctx.sampleRate * duration;
    const buffer = this._ctx.createBuffer(1, bufferSize, this._ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * volume;
    }

    const source = this._ctx.createBufferSource();
    source.buffer = buffer;
    const gain = this._ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    source.connect(gain);
    gain.connect(this._ctx.destination);
    source.start(now);
  },

  // ============================================================
  //  游戏音效
  // ============================================================

  /** 🖱️ UI按钮点击 */
  playClick() {
    this._playTone(800, 'sine', 0.08, 0.15);
    this._playTone(1200, 'sine', 0.06, 0.1, 0.03);
  },

  /** 🚶 脚步声 */
  playStep() {
    const freq = 100 + Math.random() * 60;
    this._playNoise(0.08, 0.06);
    this._playTone(freq, 'triangle', 0.06, 0.08);
  },

  /** 🎒 拾取物品 */
  playPickup() {
    this._playTone(523, 'sine', 0.1, 0.2);
    this._playTone(659, 'sine', 0.1, 0.2, 0.08);
    this._playTone(784, 'sine', 0.15, 0.2, 0.16);
  },

  /** 🌀 传送门出现/弹窗 */
  playPortalAppear() {
    this._playSlide(200, 600, 'sine', 0.4, 0.2);
    this._playTone(400, 'triangle', 0.3, 0.1, 0.1);
  },

  /** 🌀 传送成功 */
  playPortalTeleport() {
    this._playSlide(300, 1200, 'sine', 0.3, 0.25);
    this._playSlide(1200, 300, 'sine', 0.3, 0.15, 0.3);
    this._playTone(800, 'triangle', 0.2, 0.15, 0.5);
  },

  /** 🧱 发现隐藏墙壁 */
  playHiddenWall() {
    this._playTone(300, 'triangle', 0.2, 0.15);
    this._playSlide(300, 500, 'sine', 0.3, 0.15, 0.15);
    this._playTone(400, 'sine', 0.3, 0.1, 0.3);
  },

  /** ✅ 答题正确 */
  playCorrect() {
    this._playTone(523, 'sine', 0.12, 0.2);
    this._playTone(659, 'sine', 0.12, 0.2, 0.1);
    this._playTone(784, 'sine', 0.2, 0.25, 0.2);
  },

  /** ❌ 答题错误 */
  playWrong() {
    this._playTone(300, 'square', 0.15, 0.15);
    this._playTone(200, 'square', 0.25, 0.15, 0.12);
  },

  /** ⚔️ 战斗开始 */
  playBattleStart() {
    this._playTone(330, 'sawtooth', 0.15, 0.15);
    this._playTone(440, 'sawtooth', 0.15, 0.15, 0.12);
    this._playTone(550, 'sawtooth', 0.15, 0.15, 0.24);
    this._playNoise(0.2, 0.08, 0.1);
  },

  /** ⚔️ 玩家攻击（挥砍） */
  playPlayerAttack() {
    this._playSlide(800, 200, 'sawtooth', 0.12, 0.15);
    this._playNoise(0.08, 0.1, 0.05);
  },

  /** 💥 怪物攻击（受击） */
  playEnemyAttack() {
    this._playSlide(400, 150, 'square', 0.15, 0.12);
    this._playNoise(0.1, 0.08, 0.05);
  },

  /** 🎉 战斗胜利 */
  playBattleVictory() {
    // 胜利凯旋旋律 C-E-G-C'
    this._playTone(523, 'sine', 0.15, 0.2);
    this._playTone(659, 'sine', 0.15, 0.2, 0.15);
    this._playTone(784, 'sine', 0.15, 0.2, 0.3);
    this._playTone(1047, 'sine', 0.35, 0.25, 0.45);
    this._playTone(784, 'triangle', 0.1, 0.1, 0.45);
  },

  /** 👿 Boss登场 */
  playBossAppear() {
    this._playSlide(200, 80, 'sawtooth', 0.5, 0.2);
    this._playTone(80, 'square', 0.4, 0.12, 0.3);
    this._playNoise(0.3, 0.08, 0.2);
    this._playSlide(100, 60, 'sawtooth', 0.4, 0.1, 0.6);
  },

  /** 💀 战斗失败 */
  playBattleDefeat() {
    this._playSlide(500, 200, 'sine', 0.3, 0.2);
    this._playSlide(400, 100, 'sine', 0.4, 0.15, 0.25);
    this._playTone(80, 'triangle', 0.5, 0.1, 0.5);
  },

  /** 🧰 发现宝箱 */
  playChestFind() {
    this._playTone(440, 'triangle', 0.12, 0.15);
    this._playTone(554, 'triangle', 0.12, 0.15, 0.1);
    this._playTone(659, 'triangle', 0.18, 0.18, 0.2);
  },

  /** ✨ 宝箱打开 */
  playChestOpen() {
    this._playNoise(0.1, 0.08);
    this._playSlide(300, 800, 'sine', 0.3, 0.2, 0.08);
    this._playTone(784, 'sine', 0.15, 0.2, 0.3);
    this._playTone(1047, 'sine', 0.25, 0.2, 0.42);
  },

  /** 🧙‍♂️ 进入商店 */
  playShopEnter() {
    this._playTone(440, 'sine', 0.12, 0.15);
    this._playTone(554, 'sine', 0.12, 0.15, 0.12);
    this._playTone(659, 'sine', 0.12, 0.15, 0.24);
    this._playTone(554, 'sine', 0.15, 0.12, 0.36);
  },

  /** 💰 购买成功 */
  playBuySuccess() {
    this._playTone(880, 'sine', 0.08, 0.15);
    this._playTone(1100, 'sine', 0.12, 0.18, 0.06);
    this._playNoise(0.06, 0.05, 0.04);
  },

  /** 🎉 砍价成功 */
  playBargainSuccess() {
    this._playTone(600, 'sine', 0.1, 0.15);
    this._playTone(800, 'sine', 0.1, 0.15, 0.1);
    this._playTone(1000, 'sine', 0.15, 0.2, 0.2);
  },

  /** 🏰 过关 / 到达楼梯 */
  playFloorClear() {
    // 凯旋号角
    this._playTone(392, 'sawtooth', 0.2, 0.12);
    this._playTone(523, 'sawtooth', 0.2, 0.12, 0.2);
    this._playTone(659, 'sawtooth', 0.2, 0.12, 0.4);
    this._playTone(784, 'sawtooth', 0.35, 0.15, 0.6);
    this._playTone(659, 'triangle', 0.12, 0.08, 0.6);
  },

  /** ⬇️ 进入下一层 */
  playNextFloor() {
    this._playSlide(600, 200, 'triangle', 0.4, 0.15);
    this._playNoise(0.15, 0.05, 0.2);
    this._playTone(250, 'sine', 0.2, 0.1, 0.35);
  },

  /** ⭐ 升级 */
  playLevelUp() {
    // 升级旋律 — 欢快上行
    this._playTone(523, 'sine', 0.12, 0.2);
    this._playTone(587, 'sine', 0.12, 0.2, 0.1);
    this._playTone(659, 'sine', 0.12, 0.2, 0.2);
    this._playTone(784, 'sine', 0.12, 0.2, 0.3);
    this._playTone(880, 'sine', 0.12, 0.22, 0.4);
    this._playTone(1047, 'sine', 0.4, 0.25, 0.5);
    this._playTone(784, 'triangle', 0.15, 0.12, 0.5);
  },

  /** 🏆 通关 */
  playGameComplete() {
    // 辉煌通关旋律
    this._playTone(523, 'sine', 0.2, 0.2);
    this._playTone(659, 'sine', 0.2, 0.2, 0.2);
    this._playTone(784, 'sine', 0.2, 0.2, 0.4);
    this._playTone(1047, 'sine', 0.5, 0.3, 0.6);
    this._playTone(784, 'sine', 0.15, 0.15, 0.8);
    this._playTone(880, 'sine', 0.15, 0.15, 0.95);
    this._playTone(1047, 'sine', 0.6, 0.3, 1.1);
    // 和弦
    this._playTone(523, 'triangle', 0.6, 0.1, 1.1);
    this._playTone(659, 'triangle', 0.6, 0.1, 1.1);
  },

  /** 💀 游戏结束 */
  playGameOver() {
    this._playSlide(400, 200, 'sine', 0.4, 0.2);
    this._playSlide(300, 100, 'sine', 0.5, 0.15, 0.35);
    this._playTone(80, 'sine', 0.6, 0.1, 0.7);
  },

  /** 🛡️ 护盾格挡 */
  playShieldBlock() {
    this._playTone(600, 'triangle', 0.1, 0.2);
    this._playTone(900, 'triangle', 0.15, 0.15, 0.08);
  },

  /** 💪 攻击力不足 / 无法战斗 */
  playBlocked() {
    this._playTone(200, 'square', 0.12, 0.1);
    this._playTone(150, 'square', 0.18, 0.1, 0.1);
  },

  /** 📖 故事对话打字音 */
  playTypewriter() {
    const freq = 600 + Math.random() * 200;
    this._playTone(freq, 'sine', 0.03, 0.05);
  },

  /** 📖 故事对话推进 */
  playStoryAdvance() {
    this._playTone(700, 'sine', 0.06, 0.1);
    this._playTone(900, 'sine', 0.08, 0.08, 0.04);
  },

  /** 🔑 开门音效 */
  playDoorOpen() {
    this._playNoise(0.12, 0.08);
    this._playSlide(200, 400, 'triangle', 0.2, 0.12, 0.08);
  },

  /** ⏱️ 计时器紧急 */
  playTimerUrgent() {
    this._playTone(800, 'square', 0.06, 0.1);
  },

  // ============================================================
  //  背景音乐系统 - 基于 Web Audio API 合成的循环旋律
  // ============================================================

  _bgmIntervalId: null,   // BGM循环定时器
  _bgmNodes: [],          // 当前BGM所有音频节点
  _bgmMasterGain: null,   // BGM主音量节点
  _currentBgmType: null,  // 当前BGM类型: 'map' | 'battle' | 'boss' | 'title'

  /**
   * 开始地图探索BGM - 轻快神秘的冒险旋律
   */
  startMapBgm() {
    if (!this._bgmEnabled) return;
    if (this._bgmPlaying && this._currentBgmType === 'map') return;
    this.stopBgm();
    this._init();
    this._resume();
    if (!this._ctx) return;

    this._currentBgmType = 'map';
    this._bgmPlaying = true;

    // 创建主音量控制
    this._bgmMasterGain = this._ctx.createGain();
    this._bgmMasterGain.gain.setValueAtTime(0.12, this._ctx.currentTime);
    this._bgmMasterGain.connect(this._ctx.destination);

    // 地图探索旋律 - 神秘而轻快的地牢冒险感
    // 使用C小调音阶，带有一点奇幻色彩
    const melodyNotes = [
      // 第一乐句：神秘探索
      { freq: 262, dur: 0.3 },  // C4
      { freq: 311, dur: 0.3 },  // Eb4
      { freq: 349, dur: 0.2 },  // F4
      { freq: 392, dur: 0.5 },  // G4
      { freq: 349, dur: 0.2 },  // F4
      { freq: 311, dur: 0.3 },  // Eb4
      { freq: 262, dur: 0.4 },  // C4
      { freq: 0,   dur: 0.3 },  // 休止
      // 第二乐句：向上攀升
      { freq: 294, dur: 0.3 },  // D4
      { freq: 349, dur: 0.3 },  // F4
      { freq: 392, dur: 0.3 },  // G4
      { freq: 466, dur: 0.5 },  // Bb4
      { freq: 392, dur: 0.3 },  // G4
      { freq: 349, dur: 0.2 },  // F4
      { freq: 294, dur: 0.4 },  // D4
      { freq: 0,   dur: 0.3 },  // 休止
      // 第三乐句：高潮
      { freq: 392, dur: 0.25 }, // G4
      { freq: 466, dur: 0.25 }, // Bb4
      { freq: 523, dur: 0.4 },  // C5
      { freq: 466, dur: 0.25 }, // Bb4
      { freq: 392, dur: 0.25 }, // G4
      { freq: 349, dur: 0.3 },  // F4
      { freq: 311, dur: 0.4 },  // Eb4
      { freq: 0,   dur: 0.3 },  // 休止
      // 第四乐句：回落
      { freq: 349, dur: 0.3 },  // F4
      { freq: 311, dur: 0.3 },  // Eb4
      { freq: 262, dur: 0.3 },  // C4
      { freq: 247, dur: 0.4 },  // B3
      { freq: 262, dur: 0.6 },  // C4 长音结尾
      { freq: 0,   dur: 0.5 },  // 休止
    ];

    // 低音伴奏 (简单的根音+五度)
    const bassNotes = [
      { freq: 131, dur: 1.2 },  // C3
      { freq: 131, dur: 1.2 },  // C3
      { freq: 0,   dur: 0.6 },
      { freq: 147, dur: 1.2 },  // D3
      { freq: 175, dur: 1.2 },  // F3
      { freq: 0,   dur: 0.6 },
      { freq: 196, dur: 1.2 },  // G3
      { freq: 175, dur: 0.6 },  // F3
      { freq: 156, dur: 0.6 },  // Eb3
      { freq: 0,   dur: 0.6 },
      { freq: 175, dur: 0.9 },  // F3
      { freq: 131, dur: 0.9 },  // C3
      { freq: 131, dur: 1.0 },  // C3
      { freq: 0,   dur: 0.8 },
    ];

    // 计算一轮旋律的总时长
    const melodyDuration = melodyNotes.reduce((s, n) => s + n.dur, 0);

    // 播放一轮旋律的函数
    const playOneCycle = () => {
      if (!this._bgmPlaying || !this._ctx || !this._bgmMasterGain) return;

      // 旋律声部（三角波 - 清亮悦耳）
      let time = this._ctx.currentTime + 0.05;
      melodyNotes.forEach(note => {
        if (note.freq > 0) {
          const osc = this._ctx.createOscillator();
          const gain = this._ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(note.freq, time);

          gain.gain.setValueAtTime(0, time);
          gain.gain.linearRampToValueAtTime(0.35, time + 0.03);
          gain.gain.setValueAtTime(0.35, time + note.dur * 0.6);
          gain.gain.linearRampToValueAtTime(0, time + note.dur - 0.02);

          osc.connect(gain);
          gain.connect(this._bgmMasterGain);
          osc.start(time);
          osc.stop(time + note.dur);
          this._bgmNodes.push(osc);
        }
        time += note.dur;
      });

      // 低音声部（正弦波 - 温暖深沉）
      let bassTime = this._ctx.currentTime + 0.05;
      bassNotes.forEach(note => {
        if (note.freq > 0) {
          const osc = this._ctx.createOscillator();
          const gain = this._ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(note.freq, bassTime);

          gain.gain.setValueAtTime(0, bassTime);
          gain.gain.linearRampToValueAtTime(0.25, bassTime + 0.05);
          gain.gain.setValueAtTime(0.25, bassTime + note.dur * 0.5);
          gain.gain.linearRampToValueAtTime(0, bassTime + note.dur - 0.03);

          osc.connect(gain);
          gain.connect(this._bgmMasterGain);
          osc.start(bassTime);
          osc.stop(bassTime + note.dur);
          this._bgmNodes.push(osc);
        }
        bassTime += note.dur;
      });

      // 和弦点缀（每小节开头加一个柔和和弦）
      const chordTimes = [0, 3.0, 6.0, 8.4];
      const chords = [
        [262, 311, 392],  // Cm: C-Eb-G
        [294, 349, 440],  // Dm: D-F-A
        [196, 311, 392],  // Cm/G
        [175, 262, 349],  // F: F-C-F(调整)
      ];
      const baseTime = this._ctx.currentTime + 0.05;
      chordTimes.forEach((ct, ci) => {
        const chord = chords[ci % chords.length];
        chord.forEach(freq => {
          const osc = this._ctx.createOscillator();
          const gain = this._ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, baseTime + ct);

          gain.gain.setValueAtTime(0, baseTime + ct);
          gain.gain.linearRampToValueAtTime(0.08, baseTime + ct + 0.1);
          gain.gain.linearRampToValueAtTime(0, baseTime + ct + 1.5);

          osc.connect(gain);
          gain.connect(this._bgmMasterGain);
          osc.start(baseTime + ct);
          osc.stop(baseTime + ct + 1.6);
          this._bgmNodes.push(osc);
        });
      });
    };

    // 立即播放第一轮
    playOneCycle();

    // 定时循环播放（每 melodyDuration 秒重复一次）
    this._bgmIntervalId = setInterval(() => {
      if (!this._bgmPlaying) {
        clearInterval(this._bgmIntervalId);
        return;
      }
      // 清理已结束的节点
      this._bgmNodes = this._bgmNodes.filter(n => {
        try { return n.context && n.context.currentTime !== undefined; } catch(e) { return false; }
      });
      playOneCycle();
    }, melodyDuration * 1000);
  },

  /**
   * 开始战斗BGM - 紧张激烈的节奏
   */
  startBattleBgm() {
    if (!this._bgmEnabled) return;
    if (this._bgmPlaying && this._currentBgmType === 'battle') return;
    this.stopBgm();
    this._init();
    this._resume();
    if (!this._ctx) return;

    this._currentBgmType = 'battle';
    this._bgmPlaying = true;

    this._bgmMasterGain = this._ctx.createGain();
    this._bgmMasterGain.gain.setValueAtTime(0.10, this._ctx.currentTime);
    this._bgmMasterGain.connect(this._ctx.destination);

    // 战斗旋律 - 紧张、快节奏
    const battleNotes = [
      { freq: 330, dur: 0.15 }, // E4
      { freq: 330, dur: 0.15 },
      { freq: 392, dur: 0.15 }, // G4
      { freq: 330, dur: 0.15 }, // E4
      { freq: 294, dur: 0.15 }, // D4
      { freq: 330, dur: 0.15 }, // E4
      { freq: 392, dur: 0.3 },  // G4
      { freq: 440, dur: 0.3 },  // A4
      { freq: 0,   dur: 0.15 },
      { freq: 392, dur: 0.15 }, // G4
      { freq: 392, dur: 0.15 },
      { freq: 440, dur: 0.15 }, // A4
      { freq: 392, dur: 0.15 }, // G4
      { freq: 330, dur: 0.15 }, // E4
      { freq: 294, dur: 0.15 }, // D4
      { freq: 330, dur: 0.3 },  // E4
      { freq: 262, dur: 0.3 },  // C4
      { freq: 0,   dur: 0.15 },
    ];

    // 战斗鼓点
    const drumPattern = [
      { dur: 0.15, hit: true },
      { dur: 0.15, hit: false },
      { dur: 0.15, hit: true },
      { dur: 0.15, hit: true },
      { dur: 0.15, hit: false },
      { dur: 0.15, hit: true },
      { dur: 0.15, hit: false },
      { dur: 0.15, hit: true },
    ];

    const battleDuration = battleNotes.reduce((s, n) => s + n.dur, 0);

    const playBattleCycle = () => {
      if (!this._bgmPlaying || !this._ctx || !this._bgmMasterGain) return;

      let time = this._ctx.currentTime + 0.05;

      // 旋律（锯齿波 - 有力度）
      battleNotes.forEach(note => {
        if (note.freq > 0) {
          const osc = this._ctx.createOscillator();
          const gain = this._ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(note.freq, time);

          gain.gain.setValueAtTime(0, time);
          gain.gain.linearRampToValueAtTime(0.2, time + 0.02);
          gain.gain.linearRampToValueAtTime(0, time + note.dur - 0.01);

          osc.connect(gain);
          gain.connect(this._bgmMasterGain);
          osc.start(time);
          osc.stop(time + note.dur);
          this._bgmNodes.push(osc);
        }
        time += note.dur;
      });

      // 鼓点循环
      let drumTime = this._ctx.currentTime + 0.05;
      const totalDrumLen = drumPattern.reduce((s, d) => s + d.dur, 0);
      const drumRepeats = Math.ceil(battleDuration / totalDrumLen);

      for (let r = 0; r < drumRepeats && drumTime < this._ctx.currentTime + battleDuration; r++) {
        drumPattern.forEach(drum => {
          if (drum.hit && drumTime < this._ctx.currentTime + battleDuration + 0.05) {
            // 低频鼓声
            const osc = this._ctx.createOscillator();
            const gain = this._ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(80, drumTime);
            osc.frequency.exponentialRampToValueAtTime(40, drumTime + 0.08);
            gain.gain.setValueAtTime(0.3, drumTime);
            gain.gain.exponentialRampToValueAtTime(0.001, drumTime + 0.1);
            osc.connect(gain);
            gain.connect(this._bgmMasterGain);
            osc.start(drumTime);
            osc.stop(drumTime + 0.12);
            this._bgmNodes.push(osc);
          }
          drumTime += drum.dur;
        });
      }

      // 低音伴奏
      const bassBattle = [
        { freq: 110, dur: 0.6 },  // A2
        { freq: 131, dur: 0.6 },  // C3
        { freq: 98,  dur: 0.6 },  // G2
        { freq: 110, dur: 0.6 },  // A2
        { freq: 131, dur: 0.6 },  // C3
      ];
      let bTime = this._ctx.currentTime + 0.05;
      bassBattle.forEach(note => {
        if (bTime < this._ctx.currentTime + battleDuration + 0.05) {
          const osc = this._ctx.createOscillator();
          const gain = this._ctx.createGain();
          osc.type = 'square';
          osc.frequency.setValueAtTime(note.freq, bTime);
          gain.gain.setValueAtTime(0.08, bTime);
          gain.gain.linearRampToValueAtTime(0, bTime + note.dur - 0.05);
          osc.connect(gain);
          gain.connect(this._bgmMasterGain);
          osc.start(bTime);
          osc.stop(bTime + note.dur);
          this._bgmNodes.push(osc);
        }
        bTime += note.dur;
      });
    };

    playBattleCycle();

    this._bgmIntervalId = setInterval(() => {
      if (!this._bgmPlaying) {
        clearInterval(this._bgmIntervalId);
        return;
      }
      this._bgmNodes = this._bgmNodes.filter(n => {
        try { return n.context && n.context.currentTime !== undefined; } catch(e) { return false; }
      });
      playBattleCycle();
    }, battleDuration * 1000);
  },

  /**
   * 开始Boss战BGM - 史诗感和压迫感
   */
  startBossBgm() {
    if (!this._bgmEnabled) return;
    if (this._bgmPlaying && this._currentBgmType === 'boss') return;
    this.stopBgm();
    this._init();
    this._resume();
    if (!this._ctx) return;

    this._currentBgmType = 'boss';
    this._bgmPlaying = true;

    this._bgmMasterGain = this._ctx.createGain();
    this._bgmMasterGain.gain.setValueAtTime(0.11, this._ctx.currentTime);
    this._bgmMasterGain.connect(this._ctx.destination);

    // Boss战旋律 - 沉重、史诗
    const bossNotes = [
      { freq: 196, dur: 0.4 },  // G3
      { freq: 233, dur: 0.2 },  // Bb3
      { freq: 262, dur: 0.4 },  // C4
      { freq: 233, dur: 0.2 },  // Bb3
      { freq: 196, dur: 0.4 },  // G3
      { freq: 175, dur: 0.4 },  // F3
      { freq: 196, dur: 0.6 },  // G3
      { freq: 0,   dur: 0.3 },
      { freq: 262, dur: 0.3 },  // C4
      { freq: 294, dur: 0.3 },  // D4
      { freq: 311, dur: 0.4 },  // Eb4
      { freq: 294, dur: 0.2 },  // D4
      { freq: 262, dur: 0.3 },  // C4
      { freq: 233, dur: 0.3 },  // Bb3
      { freq: 196, dur: 0.5 },  // G3
      { freq: 0,   dur: 0.4 },
    ];

    const bossDuration = bossNotes.reduce((s, n) => s + n.dur, 0);

    const playBossCycle = () => {
      if (!this._bgmPlaying || !this._ctx || !this._bgmMasterGain) return;

      let time = this._ctx.currentTime + 0.05;

      // 主旋律（锯齿波 - 厚重）
      bossNotes.forEach(note => {
        if (note.freq > 0) {
          const osc = this._ctx.createOscillator();
          const gain = this._ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(note.freq, time);

          gain.gain.setValueAtTime(0, time);
          gain.gain.linearRampToValueAtTime(0.2, time + 0.04);
          gain.gain.setValueAtTime(0.15, time + note.dur * 0.7);
          gain.gain.linearRampToValueAtTime(0, time + note.dur - 0.02);

          osc.connect(gain);
          gain.connect(this._bgmMasterGain);
          osc.start(time);
          osc.stop(time + note.dur);
          this._bgmNodes.push(osc);

          // 低八度加厚
          const osc2 = this._ctx.createOscillator();
          const gain2 = this._ctx.createGain();
          osc2.type = 'square';
          osc2.frequency.setValueAtTime(note.freq / 2, time);
          gain2.gain.setValueAtTime(0.06, time);
          gain2.gain.linearRampToValueAtTime(0, time + note.dur - 0.02);
          osc2.connect(gain2);
          gain2.connect(this._bgmMasterGain);
          osc2.start(time);
          osc2.stop(time + note.dur);
          this._bgmNodes.push(osc2);
        }
        time += note.dur;
      });

      // 沉重鼓点
      const baseT = this._ctx.currentTime + 0.05;
      const drumBeats = [0, 0.6, 1.0, 1.6, 2.2, 2.6, 3.2, 3.8, 4.3];
      drumBeats.forEach(bt => {
        if (baseT + bt < baseT + bossDuration) {
          const osc = this._ctx.createOscillator();
          const gain = this._ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(60, baseT + bt);
          osc.frequency.exponentialRampToValueAtTime(25, baseT + bt + 0.15);
          gain.gain.setValueAtTime(0.35, baseT + bt);
          gain.gain.exponentialRampToValueAtTime(0.001, baseT + bt + 0.18);
          osc.connect(gain);
          gain.connect(this._bgmMasterGain);
          osc.start(baseT + bt);
          osc.stop(baseT + bt + 0.2);
          this._bgmNodes.push(osc);
        }
      });
    };

    playBossCycle();

    this._bgmIntervalId = setInterval(() => {
      if (!this._bgmPlaying) {
        clearInterval(this._bgmIntervalId);
        return;
      }
      this._bgmNodes = this._bgmNodes.filter(n => {
        try { return n.context && n.context.currentTime !== undefined; } catch(e) { return false; }
      });
      playBossCycle();
    }, bossDuration * 1000);
  },

  /**
   * 停止BGM
   */
  stopBgm() {
    // 清除循环定时器
    if (this._bgmIntervalId) {
      clearInterval(this._bgmIntervalId);
      this._bgmIntervalId = null;
    }

    // 停止所有音频节点
    this._bgmNodes.forEach(node => {
      try { node.stop(); } catch(e) {}
    });
    this._bgmNodes = [];

    // 断开主音量节点
    if (this._bgmMasterGain) {
      try { this._bgmMasterGain.disconnect(); } catch(e) {}
      this._bgmMasterGain = null;
    }

    if (this._bgmOsc) {
      try { this._bgmOsc.stop(); } catch(e) {}
      this._bgmOsc = null;
    }

    this._bgmPlaying = false;
    this._currentBgmType = null;
  },

  /**
   * 设置BGM音量 (0~1)
   */
  setBgmVolume(vol) {
    if (this._bgmMasterGain && this._ctx) {
      this._bgmMasterGain.gain.setValueAtTime(vol * 0.12, this._ctx.currentTime);
    }
  }
};
