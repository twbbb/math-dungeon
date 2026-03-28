/**
 * 口算题生成引擎
 * 根据难度和层数自动生成合适的数学题
 */
const MathEngine = {
  /**
   * 生成一道口算题
   * @param {string} difficulty - 'easy' | 'medium' | 'hard'
   * @param {number} floor - 当前层数 1-8
   * @param {string} context - 'battle' | 'chest' | 'shop' | 'puzzle' | 'boss'
   * @returns {{ question: string, answer: number, choices: number[] }}
   */
  generate(difficulty, floor, context = 'battle') {
    // 根据难度、层数、场景确定题目类型范围
    const types = this._getAvailableTypes(difficulty, floor, context);
    const type = Utils.randPick(types);
    return this._createQuestion(type, difficulty, floor);
  },

  /**
   * 获取可用题型
   */
  _getAvailableTypes(difficulty, floor, context) {
    const types = [];

    if (difficulty === 'easy') {
      // 初级：50以内加减
      if (floor <= 3) types.push('add20', 'sub20');
      if (floor >= 2) types.push('add50', 'sub50');
      if (floor >= 5) types.push('mul_simple');
      if (floor >= 7) types.push('add100');
    } else if (difficulty === 'medium') {
      // 中级
      if (floor <= 2) types.push('add50', 'sub50');
      if (floor >= 2) types.push('add100', 'sub100');
      if (floor >= 3) types.push('mul_table');
      if (floor >= 5) types.push('div_simple');
      if (floor >= 7) types.push('div_remainder');
    } else {
      // 高级
      types.push('add100', 'sub100');
      if (floor >= 2) types.push('mul_table', 'div_simple');
      if (floor >= 4) types.push('mul_two', 'div_remainder');
      if (floor >= 6) types.push('mixed');
    }

    // 场景修正：宝箱题简单一些，Boss题可能更难
    if (context === 'chest' && types.length > 2) {
      return types.slice(0, Math.ceil(types.length * 0.6));
    }
    if (context === 'shop') {
      return types.slice(0, Math.ceil(types.length * 0.5));
    }

    return types.length > 0 ? types : ['add20'];
  },

  /**
   * 根据题型创建具体题目
   */
  _createQuestion(type, difficulty, floor) {
    let a, b, answer, question;

    switch (type) {
      case 'add20':
        a = Utils.randInt(1, 15);
        b = Utils.randInt(1, 20 - a);
        answer = a + b;
        question = `${a} + ${b}`;
        break;

      case 'sub20':
        a = Utils.randInt(5, 20);
        b = Utils.randInt(1, a);
        answer = a - b;
        question = `${a} - ${b}`;
        break;

      case 'add50':
        a = Utils.randInt(5, 40);
        b = Utils.randInt(5, 50 - a);
        answer = a + b;
        question = `${a} + ${b}`;
        break;

      case 'sub50':
        a = Utils.randInt(10, 50);
        b = Utils.randInt(1, a);
        answer = a - b;
        question = `${a} - ${b}`;
        break;

      case 'add100':
        a = Utils.randInt(10, 80);
        b = Utils.randInt(10, 100 - a);
        answer = a + b;
        question = `${a} + ${b}`;
        break;

      case 'sub100':
        a = Utils.randInt(20, 100);
        b = Utils.randInt(10, a);
        answer = a - b;
        question = `${a} - ${b}`;
        break;

      case 'mul_simple':
        a = Utils.randInt(2, 5);
        b = Utils.randInt(1, 5);
        answer = a * b;
        question = `${a} × ${b}`;
        break;

      case 'mul_table':
        a = Utils.randInt(2, 9);
        b = Utils.randInt(2, 9);
        answer = a * b;
        question = `${a} × ${b}`;
        break;

      case 'mul_two':
        a = Utils.randInt(10, 25);
        b = Utils.randInt(2, 9);
        answer = a * b;
        question = `${a} × ${b}`;
        break;

      case 'div_simple':
        b = Utils.randInt(2, 9);
        answer = Utils.randInt(2, 9);
        a = b * answer;
        question = `${a} ÷ ${b}`;
        break;

      case 'div_remainder': {
        b = Utils.randInt(3, 9);
        const quotient = Utils.randInt(2, 9);
        const remainder = Utils.randInt(1, b - 1);
        a = b * quotient + remainder;
        answer = remainder; // 答案是余数
        question = `${a} ÷ ${b} 的余数`;
        break;
      }

      case 'mixed': {
        // 简单两步运算
        const ops = ['+', '-'];
        const op = Utils.randPick(ops);
        a = Utils.randInt(2, 9);
        b = Utils.randInt(2, 9);
        const c = Utils.randInt(1, 20);
        const product = a * b;
        if (op === '+') {
          answer = product + c;
          question = `${a} × ${b} + ${c}`;
        } else {
          answer = product - c;
          if (answer < 0) {
            answer = product + c;
            question = `${a} × ${b} + ${c}`;
          } else {
            question = `${a} × ${b} - ${c}`;
          }
        }
        break;
      }

      default:
        a = Utils.randInt(1, 10);
        b = Utils.randInt(1, 10);
        answer = a + b;
        question = `${a} + ${b}`;
    }

    // 生成4个选项（含正确答案）
    const choices = this._generateChoices(answer, type);

    return {
      question: question + ' = ?',
      answer,
      choices
    };
  },

  /**
   * 生成干扰选项
   */
  _generateChoices(correct, type) {
    const choices = new Set([correct]);

    // 根据答案大小确定干扰范围
    const range = Math.max(5, Math.ceil(Math.abs(correct) * 0.3));

    let attempts = 0;
    while (choices.size < 4 && attempts < 50) {
      let wrong;
      const method = Utils.randInt(1, 4);

      switch (method) {
        case 1: // 加减小偏移
          wrong = correct + Utils.randInt(-range, range);
          break;
        case 2: // 进位/借位错误
          wrong = correct + Utils.randPick([-10, 10, -1, 1]);
          break;
        case 3: // 个位数字交换
          if (correct >= 10) {
            const tens = Math.floor(correct / 10);
            const ones = correct % 10;
            wrong = ones * 10 + tens;
          } else {
            wrong = correct + Utils.randInt(1, 5);
          }
          break;
        default: // 随机偏移
          wrong = correct + Utils.randInt(1, range);
          break;
      }

      // 余数题的答案不应为负数
      if (type === 'div_remainder' && wrong < 0) wrong = Utils.randInt(0, 9);
      if (wrong !== correct && wrong >= 0) {
        choices.add(wrong);
      }
      attempts++;
    }

    // 补齐不够的选项
    while (choices.size < 4) {
      choices.add(correct + choices.size);
    }

    return Utils.shuffle([...choices]);
  }
};
