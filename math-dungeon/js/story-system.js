/**
 * 故事系统 - 轻量级对话/剧情演出
 */
const StorySystem = {
  _queue: [],       // 当前对话队列
  _callback: null,  // 对话结束回调
  _typing: false,   // 是否正在打字
  _fullText: '',    // 当前完整文本

  // ========== 故事文本数据 ==========
  stories: {
    // 开场剧情
    opening: [
      { speaker: '旁白', icon: '📖', text: '数字王国，一个由算术魔法守护的和平国度……' },
      { speaker: '旁白', icon: '🌑', text: '直到有一天——暗影魔王从地底苏醒，释放了大量怪物占领了地下城堡，封印了所有数字之力！' },
      { speaker: '国王', icon: '👑', text: '"勇敢的孩子，只有用算术的力量才能打败怪物。请你深入地牢，拯救数字王国！"' },
      { speaker: '勇者', icon: '⚔️', text: '"我会用我的口算能力，一层一层打下去！"' },
    ],

    // Boss战前对话
    boss_1: [
      { speaker: '骷髅王', icon: '☠️', text: '"哈哈哈……小家伙，你的冒险到此为止了！我是第一个守护者——骷髅王！"' },
      { speaker: '勇者', icon: '⚔️', text: '"我不会怕你的！来吧！"' },
    ],
    boss_2: [
      { speaker: '蜘蛛女皇', icon: '🕸️', text: '"呵呵呵……又一个自投罗网的小猎物～我的蛛丝可比数字难缠多了。"' },
      { speaker: '勇者', icon: '⚔️', text: '"再难的题我也能算出来！"' },
    ],
    boss_3: [
      { speaker: '魔龙', icon: '🐲', text: '"吼——！！区区人类竟然闯到了这里？让你尝尝龙焰的味道！"' },
      { speaker: '勇者', icon: '⚔️', text: '"就算是龙，我也不会退缩！"' },
    ],
    boss_final: [
      { speaker: '暗影魔王', icon: '👿', text: '"终于来了……数字王国最后的希望。可惜，你太弱了。"' },
      { speaker: '勇者', icon: '⚔️', text: '"我一路走到这里，打败了你所有的手下！你才是最后一个！"' },
      { speaker: '暗影魔王', icon: '👿', text: '"哼，那就让我亲自终结你的冒险吧！"' },
    ],

    // Boss战胜利后
    boss_1_win: [
      { speaker: '旁白', icon: '✨', text: '骷髅王化为碎骨，消散在黑暗中。前方的路更加幽深了……' },
    ],
    boss_2_win: [
      { speaker: '旁白', icon: '✨', text: '蜘蛛女皇的蛛网崩碎，一道光芒照亮了前方的通道。勇者感到自己变得更强了！' },
    ],
    boss_3_win: [
      { speaker: '旁白', icon: '✨', text: '魔龙倒下了！它的龙焰化作温暖的光，照亮了最深处的道路。最终之战，就在前方！' },
    ],

    // 通关结局
    ending: [
      { speaker: '旁白', icon: '💥', text: '暗影魔王发出最后的怒吼，化作黑雾消散在空气中——' },
      { speaker: '旁白', icon: '🌅', text: '温暖的阳光重新洒进地牢，数字之力回归了世界！' },
      { speaker: '国王', icon: '👑', text: '"太好了！你做到了！数字王国的英雄！是你用智慧和勇气拯救了我们所有人！"' },
      { speaker: '旁白', icon: '🎉', text: '数字王国恢复了往日的和平。而小勇者的传说，将永远流传下去……' },
    ],

    // 失败
    defeat: [
      { speaker: '旁白', icon: '💫', text: '勇者倒下了……但这不是结局。' },
      { speaker: '神秘之声', icon: '✨', text: '"多练练口算，你会变得更强的。数字王国还在等着你！"' },
    ],
  },

  // ========== 对话UI控制 ==========

  /**
   * 播放一段故事对话
   * @param {string} storyKey - stories中的key
   * @param {Function} callback - 播完后回调
   */
  play(storyKey, callback) {
    const data = this.stories[storyKey];
    if (!data || data.length === 0) {
      if (callback) callback();
      return;
    }

    this._queue = [...data];
    this._callback = callback;
    this._showPanel();
    this._showNext();
  },

  _showPanel() {
    const panel = document.getElementById('story-panel');
    if (panel) {
      panel.style.display = 'flex';
      // 强制回流后添加动画
      panel.offsetHeight;
      panel.classList.add('active');
    }
  },

  _hidePanel() {
    const panel = document.getElementById('story-panel');
    if (panel) {
      panel.classList.remove('active');
      setTimeout(() => {
        panel.style.display = 'none';
      }, 300);
    }
  },

  _showNext() {
    if (this._queue.length === 0) {
      // 对话结束
      this._hidePanel();
      if (this._callback) {
        const cb = this._callback;
        this._callback = null;
        setTimeout(() => cb(), 350);
      }
      return;
    }

    const line = this._queue.shift();
    const iconEl = document.getElementById('story-icon');
    const nameEl = document.getElementById('story-speaker');
    const textEl = document.getElementById('story-text');
    const hintEl = document.getElementById('story-hint');

    if (iconEl) iconEl.textContent = line.icon;
    if (nameEl) nameEl.textContent = line.speaker;
    if (hintEl) hintEl.textContent = this._queue.length > 0 ? '点击继续 ▶' : '点击关闭 ▶';

    // 打字机效果
    this._fullText = line.text;
    this._typing = true;
    if (textEl) {
      textEl.textContent = '';
      this._typeText(textEl, line.text, 0);
    }
  },

  _typeText(el, text, idx) {
    if (!this._typing) {
      el.textContent = text;
      return;
    }
    if (idx >= text.length) {
      this._typing = false;
      return;
    }
    el.textContent = text.slice(0, idx + 1);
    // 每隔几个字符播放打字音效，避免太频繁
    if (idx % 3 === 0) SoundManager.playTypewriter();
    setTimeout(() => this._typeText(el, text, idx + 1), 35);
  },

  /**
   * 点击继续/跳过
   */
  onTap() {
    if (this._typing) {
      // 正在打字 → 直接显示全文
      this._typing = false;
      const textEl = document.getElementById('story-text');
      if (textEl) textEl.textContent = this._fullText;
      return;
    }
    // 已显示完 → 下一句
    SoundManager.playStoryAdvance();
    this._showNext();
  },
};
