(() => {
  'use strict';

  const LEVELS = [
    {color:'#625bff', frame:'lv1problem.png', badge:'correct_lv1.png'},
    {color:'#44bd29', frame:'lv2_problem.png', badge:'correct_lv2.png'},
    {color:'#d3972d', frame:'lv3problem.png', badge:'correct_lv3.png'}
  ];
  const randomInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

  function shuffle(values) {
    const result = [...values];
    for (let i = result.length - 1; i > 0; i--) {
      const j = randomInt(0, i);
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  function makeOptions(answer, candidates) {
    const distractors = [...new Set(candidates)].filter(value =>
      Number.isInteger(value) && value > 0 && value <= 9999 && value !== answer
    );
    const options = new Set([answer, ...shuffle(distractors).slice(0, 2)]);
    while (options.size < 3) {
      options.add(answer + randomInt(1, Math.max(3, Math.round(answer * .15))));
    }
    return shuffle(options);
  }

  function makeQuestion(operator) {
    let a, b, answer, expression, candidates;
    if (operator === '+') {
      a = randomInt(12, 79); b = randomInt(5, 59); answer = a + b;
      expression = `${a} + ${b}`;
      candidates = [answer - 10, answer + 10, answer - 1, answer + 1, answer + 2];
    } else if (operator === '−') {
      a = randomInt(25, 99); b = randomInt(2, a - 1); answer = a - b;
      expression = `${a} − ${b}`;
      candidates = [answer - 10, answer + 10, answer - 1, answer + 1, a + b];
    } else if (operator === '×') {
      a = randomInt(3, 24); b = randomInt(2, 12); answer = a * b;
      expression = `${a} X ${b}`;
      candidates = [answer - a, answer + a, answer - b, answer + b, a + b];
    } else if (operator === '÷') {
      b = randomInt(2, 12); answer = randomInt(3, 24); a = answer * b;
      expression = `${a} / ${b}`;
      candidates = [answer - 2, answer - 1, answer + 1, answer + 2, answer + b];
    } else {
      const powers = [];
      for (let base = 2; base <= 9; base++) {
        for (let exponent = 2; exponent <= 9; exponent++) {
          const value = base ** exponent;
          if (value >= 16 && value <= 4096) powers.push([base, exponent]);
        }
      }
      [a, b] = powers[randomInt(0, powers.length - 1)]; answer = a ** b;
      expression = `${a}^${b}`;
      candidates = [a * b, a ** (b - 1), a ** (b + 1), answer - a, answer + a, answer + 1];
    }
    return {
      operator, a, b, answer, expression,
      displayExpression: operator === 'power' ? `${a}<sup>${b}</sup>` : expression,
      spokenExpression: operator === 'power' ? `${a}의 ${b}제곱` : expression,
      options: makeOptions(answer, candidates)
    };
  }

  function createRun() {
    const operators = [
      shuffle(['+', '−']),
      shuffle(['×', '÷']),
      ['power']
    ];
    const seen = new Set();
    return operators.map((level, stage) => level.map((operator, index) => {
      let question;
      do { question = makeQuestion(operator); } while (seen.has(question.expression));
      seen.add(question.expression);
      return {...LEVELS[stage], ...question};
    }));
  }

  window.Quiz = Object.freeze({
    createRun, questionsPerLevel:window.Course.gatesPerLevel,
    totalQuestions:window.Course.gatesPerLevel.reduce((sum,n)=>sum+n,0)
  });
})();
