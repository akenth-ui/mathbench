// MathBench problem generators.
// Each subtype has a stable key, display info, and a gen() function returning:
//   { prompt: HTML string, answerType: 'numeric' | 'pair' | 'mc',
//     answer: number | [number, number] | choiceIndex,
//     answerDisplay: string shown after grading,
//     choices?: [string] (for mc), hint?: string }
// Numeric answers accept integers, decimals, or fractions like -3/4.

function ri(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function pick(arr) { return arr[ri(0, arr.length - 1)]; }
function nonZero(min, max) { let n = 0; while (n === 0) n = ri(min, max); return n; }
function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; }
function fracStr(num, den) {
  if (den < 0) { num = -num; den = -den; }
  const g = gcd(num, den); num /= g; den /= g;
  if (den === 1) return String(num);
  return `${num}/${den}`;
}
function fracHTML(num, den) {
  if (den < 0) { num = -num; den = -den; }
  const g = gcd(num, den); num /= g; den /= g;
  if (den === 1) return String(num);
  const sign = num < 0 ? '−' : '';
  return `${sign}<span class="frac"><span>${Math.abs(num)}</span><span>${den}</span></span>`;
}
function signedTerm(n, first) {
  // formats "+ 5" / "− 5" with leading handling
  if (first) return n < 0 ? `−${Math.abs(n)}` : String(n);
  return n < 0 ? ` − ${Math.abs(n)}` : ` + ${n}`;
}
function coef(n) { return n === 1 ? '' : n === -1 ? '−' : (n < 0 ? '−' + Math.abs(n) : String(n)); }
function shuffleWithAnswer(correct, wrongs) {
  const all = [correct, ...wrongs];
  for (let i = all.length - 1; i > 0; i--) { const j = ri(0, i); [all[i], all[j]] = [all[j], all[i]]; }
  return { choices: all, answer: all.indexOf(correct) };
}

const SUBTYPES = [
  // ---------------- 7TH GRADE ----------------
  {
    key: 'int-add-sub', grade: '7th Grade', topic: 'Integer Operations', name: 'Adding & subtracting integers',
    answerType: 'numeric',
    gen() {
      const a = nonZero(-20, 20), b = nonZero(-20, 20);
      const op = pick(['+', '−']);
      const ans = op === '+' ? a + b : a - b;
      const bs = b < 0 ? `(−${Math.abs(b)})` : String(b);
      const as = a < 0 ? `−${Math.abs(a)}` : String(a);
      return { prompt: `Evaluate:&nbsp; ${as} ${op} ${bs}`, answer: ans, answerDisplay: String(ans) };
    }
  },
  {
    key: 'int-mul-div', grade: '7th Grade', topic: 'Integer Operations', name: 'Multiplying & dividing integers',
    answerType: 'numeric',
    gen() {
      if (Math.random() < 0.5) {
        const a = nonZero(-12, 12), b = nonZero(-12, 12);
        const as = a < 0 ? `(−${Math.abs(a)})` : String(a);
        const bs = b < 0 ? `(−${Math.abs(b)})` : String(b);
        return { prompt: `Evaluate:&nbsp; ${as} × ${bs}`, answer: a * b, answerDisplay: String(a * b) };
      } else {
        const b = nonZero(-12, 12), q = nonZero(-12, 12), a = b * q;
        const as = a < 0 ? `(−${Math.abs(a)})` : String(a);
        const bs = b < 0 ? `(−${Math.abs(b)})` : String(b);
        return { prompt: `Evaluate:&nbsp; ${as} ÷ ${bs}`, answer: q, answerDisplay: String(q) };
      }
    }
  },
  {
    key: 'one-step-pos', grade: '7th Grade', topic: 'One-Step Equations', name: 'All positive numbers',
    answerType: 'numeric',
    gen() {
      if (Math.random() < 0.5) {
        const x = ri(1, 15), a = ri(1, 20);
        return { prompt: `Solve for x:&nbsp; x + ${a} = ${x + a}`, answer: x, answerDisplay: `x = ${x}` };
      } else {
        const x = ri(2, 12), a = ri(2, 12);
        return { prompt: `Solve for x:&nbsp; ${a}x = ${a * x}`, answer: x, answerDisplay: `x = ${x}` };
      }
    }
  },
  {
    key: 'one-step-int', grade: '7th Grade', topic: 'One-Step Equations', name: 'Integers (negatives allowed)',
    answerType: 'numeric',
    gen() {
      if (Math.random() < 0.5) {
        const x = nonZero(-15, 15), a = nonZero(-15, 15);
        const rhs = x + a;
        return { prompt: `Solve for x:&nbsp; x${signedTerm(a, false)} = ${rhs < 0 ? '−' + Math.abs(rhs) : rhs}`, answer: x, answerDisplay: `x = ${x}` };
      } else {
        const x = nonZero(-12, 12), a = pick([-9, -8, -7, -6, -5, -4, -3, -2, 2, 3, 4, 5, 6, 7, 8, 9]);
        const rhs = a * x;
        return { prompt: `Solve for x:&nbsp; ${coef(a)}x = ${rhs < 0 ? '−' + Math.abs(rhs) : rhs}`, answer: x, answerDisplay: `x = ${x}` };
      }
    }
  },
  {
    key: 'proportion', grade: '7th Grade', topic: 'Proportions & Percents', name: 'Solving proportions',
    answerType: 'numeric',
    gen() {
      let b = ri(2, 9), a = ri(2, 9);
      while (a % b === 0 || b % a === 0) { a = ri(2, 9); b = ri(3, 9); }
      const t = ri(2, 6);
      const x = b * t, c = a * t; // a/b = c/x  ->  x = b*c/a
      return {
        prompt: `Solve for x:&nbsp; ${fracHTML(a, b)} = <span class="frac"><span>${c}</span><span>x</span></span>`,
        answer: x, answerDisplay: `x = ${x}`
      };
    }
  },
  {
    key: 'percent-of', grade: '7th Grade', topic: 'Proportions & Percents', name: 'Percent of a number',
    answerType: 'numeric',
    gen() {
      const p = pick([5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 80, 90]);
      const base = ri(2, 40) * 10;
      const ans = p * base / 100;
      return { prompt: `What is ${p}% of ${base}?`, answer: ans, answerDisplay: String(ans) };
    }
  },
  {
    key: 'unit-rate', grade: '7th Grade', topic: 'Proportions & Percents', name: 'Unit rates',
    answerType: 'numeric',
    gen() {
      const qty = pick([2, 4, 5, 8, 10]);
      const per = pick([0.75, 1.25, 1.5, 2.25, 2.5, 3.5, 4.25]);
      const total = +(qty * per).toFixed(2);
      const item = pick(['pounds of apples', 'gallons of gas', 'notebooks', 'pounds of grapes', 'movie tickets']);
      return {
        prompt: `${qty} ${item} cost $${total.toFixed(2)}. What is the cost of 1 ${item.replace(/^pounds/, 'pound').replace(/s$/, '')}, in dollars?`,
        answer: per, answerDisplay: `$${per.toFixed(2)}`
      };
    }
  },
  // ---------------- 8TH GRADE ----------------
  {
    key: 'two-step-pos', grade: '8th Grade', topic: 'Two-Step Equations', name: 'All positive numbers',
    answerType: 'numeric',
    gen() {
      const a = ri(2, 9), x = ri(1, 12), b = ri(1, 20);
      return { prompt: `Solve for x:&nbsp; ${a}x + ${b} = ${a * x + b}`, answer: x, answerDisplay: `x = ${x}` };
    }
  },
  {
    key: 'two-step-int', grade: '8th Grade', topic: 'Two-Step Equations', name: 'All integers',
    answerType: 'numeric',
    gen() {
      const a = pick([-9, -8, -7, -6, -5, -4, -3, -2, 2, 3, 4, 5, 6, 7, 8, 9]);
      const x = nonZero(-10, 10), b = nonZero(-15, 15);
      const rhs = a * x + b;
      return {
        prompt: `Solve for x:&nbsp; ${coef(a)}x${signedTerm(b, false)} = ${rhs < 0 ? '−' + Math.abs(rhs) : rhs}`,
        answer: x, answerDisplay: `x = ${x}`
      };
    }
  },
  {
    key: 'two-step-frac', grade: '8th Grade', topic: 'Two-Step Equations', name: 'Fractional coefficients',
    answerType: 'numeric',
    gen() {
      const den = pick([2, 3, 4, 5]);
      let num = nonZero(-5, 5);
      if (Math.abs(num) === den) num = num > 0 ? num + 1 : num - 1;
      const g = gcd(num, den), n2 = num / g, d2 = den / g;
      const x = ri(1, 6) * d2 * pick([-1, 1]);
      const b = nonZero(-12, 12);
      const rhs = (n2 * x) / d2 + b;
      return {
        prompt: `Solve for x:&nbsp; ${fracHTML(n2, d2)}x${signedTerm(b, false)} = ${rhs < 0 ? '−' + Math.abs(rhs) : rhs}`,
        answer: x, answerDisplay: `x = ${x}`
      };
    }
  },
  {
    key: 'distribute-combine', grade: '8th Grade', topic: 'Expressions & Exponents', name: 'Distribute & combine like terms',
    answerType: 'mc',
    gen() {
      const a = pick([2, 3, 4, 5, -2, -3]), b = nonZero(-6, 6), c = nonZero(-8, 8), d = nonZero(-7, 7);
      // a(bx + c) + dx  ->  (ab+d)x + ac
      const X = a * b + d, C = a * c;
      const fmt = (xc, k) => {
        if (xc === 0) return String(k);
        let s = xc === 1 ? 'x' : xc === -1 ? '−x' : `${xc < 0 ? '−' + Math.abs(xc) : xc}x`;
        if (k !== 0) s += k < 0 ? ` − ${Math.abs(k)}` : ` + ${k}`;
        return s;
      };
      const correct = fmt(X, C);
      const wrongSet = new Set();
      const cands = [fmt(a * b, C + d), fmt(X, c), fmt(a * b + d, a + c), fmt(X, -C || 3), fmt(X + a, C)];
      for (const w of cands) { if (w !== correct) wrongSet.add(w); if (wrongSet.size === 3) break; }
      while (wrongSet.size < 3) { const w = fmt(X + ri(1, 4), C + ri(1, 5)); if (w !== correct) wrongSet.add(w); }
      const { choices, answer } = shuffleWithAnswer(correct, [...wrongSet]);
      const inner = `${coef(b)}x${signedTerm(c, false)}`;
      return {
        prompt: `Simplify:&nbsp; ${coef(a)}(${inner})${d < 0 ? ' − ' + Math.abs(d) : ' + ' + d}x`,
        choices, answer, answerDisplay: correct
      };
    }
  },
  {
    key: 'exponent-product', grade: '8th Grade', topic: 'Expressions & Exponents', name: 'Product rule for exponents',
    answerType: 'mc',
    gen() {
      const a = ri(2, 7), b = ri(2, 7);
      const correct = `x<sup>${a + b}</sup>`;
      const wrongSet = new Set([`x<sup>${a * b}</sup>`, `${a + b}x`, `x<sup>${Math.abs(a - b)}</sup>`, `x<sup>${a + b + 1}</sup>`, `x<sup>${a + b - 1}</sup>`]);
      wrongSet.delete(correct); wrongSet.delete('x<sup>0</sup>');
      const { choices, answer } = shuffleWithAnswer(correct, [...wrongSet].slice(0, 3));
      return { prompt: `Simplify:&nbsp; x<sup>${a}</sup> · x<sup>${b}</sup>`, choices, answer, answerDisplay: correct };
    }
  },
  {
    key: 'slope-two-points', grade: '8th Grade', topic: 'Slope & Linear Relationships', name: 'Slope from two points',
    answerType: 'numeric',
    gen() {
      const x1 = ri(-8, 8); let x2 = ri(-8, 8); while (x2 === x1) x2 = ri(-8, 8);
      const y1 = ri(-8, 8), y2 = ri(-8, 8);
      const num = y2 - y1, den = x2 - x1;
      return {
        prompt: `Find the slope of the line through (${x1}, ${y1}) and (${x2}, ${y2}). Enter as an integer, decimal, or fraction.`,
        answer: num / den, answerDisplay: `m = ${fracStr(num, den)}`
      };
    }
  },
  {
    key: 'slope-intercept-identify', grade: '8th Grade', topic: 'Slope & Linear Relationships', name: 'Identify slope & y-intercept',
    answerType: 'mc',
    gen() {
      const m = pick(['2', '3', '−2', '−4', '1/2', '−1/3', '3/4', '5']);
      const b = nonZero(-9, 9);
      const mHTML = m.includes('/') ? fracHTML(...m.replace('−', '-').split('/').map(Number)) : m;
      const eq = `y = ${mHTML}x${signedTerm(b, false)}`;
      const correct = `slope ${m}, y-intercept ${b}`;
      const negM = m.startsWith('−') ? m.slice(1) : '−' + m;
      const wrongSet = new Set([`slope ${b}, y-intercept ${m}`, `slope ${m}, y-intercept ${-b}`, `slope ${negM}, y-intercept ${b}`, `slope ${negM}, y-intercept ${-b}`]);
      wrongSet.delete(correct);
      const { choices, answer } = shuffleWithAnswer(correct, [...wrongSet].slice(0, 3));
      return { prompt: `For the line ${eq}, identify the slope and y-intercept.`, choices, answer, answerDisplay: correct };
    }
  },
  {
    key: 'pythagorean', grade: '8th Grade', topic: 'Pythagorean Theorem', name: 'Find a missing side (whole numbers)',
    answerType: 'numeric',
    gen() {
      const triples = [[3, 4, 5], [6, 8, 10], [5, 12, 13], [9, 12, 15], [8, 15, 17], [7, 24, 25], [12, 16, 20], [20, 21, 29], [9, 40, 41], [10, 24, 26]];
      const [a, b, c] = pick(triples);
      if (Math.random() < 0.5) {
        return { prompt: `A right triangle has legs of length ${a} and ${b}. Find the length of the hypotenuse.`, answer: c, answerDisplay: String(c) };
      }
      return { prompt: `A right triangle has a hypotenuse of length ${c} and one leg of length ${a}. Find the length of the other leg.`, answer: b, answerDisplay: String(b) };
    }
  },
  // ---------------- ALGEBRA 1 ----------------
  {
    key: 'multi-step-both-sides', grade: 'Algebra 1', topic: 'Multi-Step Equations', name: 'Variables on both sides',
    answerType: 'numeric',
    gen() {
      let a = nonZero(-8, 8), c = nonZero(-8, 8);
      while (a === c) c = nonZero(-8, 8);
      const x = nonZero(-9, 9), b = nonZero(-12, 12);
      const d = (a - c) * x + b;
      return {
        prompt: `Solve for x:&nbsp; ${coef(a)}x${signedTerm(b, false)} = ${coef(c)}x${signedTerm(d, false)}`,
        answer: x, answerDisplay: `x = ${x}`
      };
    }
  },
  {
    key: 'multi-step-distribute', grade: 'Algebra 1', topic: 'Multi-Step Equations', name: 'With distributing',
    answerType: 'numeric',
    gen() {
      const a = pick([2, 3, 4, 5, -2, -3]), bb = nonZero(-6, 6), x = nonZero(-8, 8), c = nonZero(-10, 10);
      // a(x + bb) + c = rhs
      const rhs = a * (x + bb) + c;
      return {
        prompt: `Solve for x:&nbsp; ${coef(a)}(x${signedTerm(bb, false)})${signedTerm(c, false)} = ${rhs < 0 ? '−' + Math.abs(rhs) : rhs}`,
        answer: x, answerDisplay: `x = ${x}`
      };
    }
  },
  {
    key: 'two-step-inequality', grade: 'Algebra 1', topic: 'Inequalities', name: 'Two-step inequalities',
    answerType: 'mc',
    gen() {
      const a = pick([-6, -5, -4, -3, -2, 2, 3, 4, 5, 6]);
      const x = nonZero(-8, 8), b = nonZero(-10, 10);
      const rhs = a * x + b;
      const sym = pick(['<', '>', '≤', '≥']);
      const flip = { '<': '>', '>': '<', '≤': '≥', '≥': '≤' };
      const resSym = a < 0 ? flip[sym] : sym;
      const correct = `x ${resSym} ${x}`;
      const wrongs = [`x ${flip[resSym]} ${x}`, `x ${resSym} ${-x || x + 1}`, `x ${flip[resSym]} ${-x || x - 1}`];
      const { choices, answer } = shuffleWithAnswer(correct, [...new Set(wrongs)].filter(w => w !== correct).slice(0, 3));
      return {
        prompt: `Solve the inequality:&nbsp; ${coef(a)}x${signedTerm(b, false)} ${sym} ${rhs < 0 ? '−' + Math.abs(rhs) : rhs}`,
        choices, answer, answerDisplay: correct
      };
    }
  },
  {
    key: 'system-substitution', grade: 'Algebra 1', topic: 'Systems of Equations', name: 'Substitution (y = ... given)',
    answerType: 'pair',
    gen() {
      const m = pick([-4, -3, -2, -1, 1, 2, 3, 4]), b = nonZero(-8, 8);
      const x = nonZero(-6, 6), y = m * x + b;
      let c = nonZero(-5, 5), d = nonZero(-5, 5);
      const e = c * x + d * y;
      return {
        prompt: `Solve the system. Enter your answer as an ordered pair (x, y).<br>y = ${coef(m)}x${signedTerm(b, false)}<br>${coef(c)}x${d < 0 ? ' − ' + (Math.abs(d) === 1 ? '' : Math.abs(d)) : ' + ' + (d === 1 ? '' : d)}y = ${e < 0 ? '−' + Math.abs(e) : e}`,
        answer: [x, y], answerDisplay: `(${x}, ${y})`
      };
    }
  },
  {
    key: 'factor-trinomial', grade: 'Algebra 1', topic: 'Factoring', name: 'Trinomials with a = 1',
    answerType: 'mc',
    gen() {
      let p = nonZero(-8, 8), q = nonZero(-8, 8);
      while (p === -q) q = nonZero(-8, 8); // avoid b = 0
      const b = p + q, c = p * q;
      const f = (r, s) => `(x${signedTerm(r, false).replace(/\s/g, ' ')})(x${signedTerm(s, false).replace(/\s/g, ' ')})`;
      const correct = f(Math.max(p, q), Math.min(p, q));
      const wrongSet = new Set([f(-p, -q), f(p, -q), f(-p, q)].map(s => s));
      wrongSet.delete(correct);
      while (wrongSet.size < 3) { const w = f(p + pick([-2, -1, 1, 2]), q + pick([-1, 1])); if (w !== correct) wrongSet.add(w); }
      const { choices, answer } = shuffleWithAnswer(correct, [...wrongSet].slice(0, 3));
      const bTerm = b === 1 ? ' + x' : b === -1 ? ' − x' : (b < 0 ? ` − ${Math.abs(b)}x` : ` + ${b}x`);
      return {
        prompt: `Factor completely:&nbsp; x<sup>2</sup>${bTerm}${signedTerm(c, false)}`,
        choices, answer, answerDisplay: correct
      };
    }
  },
  {
    key: 'evaluate-function', grade: 'Algebra 1', topic: 'Functions', name: 'Evaluating linear functions',
    answerType: 'numeric',
    gen() {
      const m = nonZero(-7, 7), b = nonZero(-10, 10), n = nonZero(-9, 9);
      return {
        prompt: `If f(x) = ${coef(m)}x${signedTerm(b, false)}, find f(${n < 0 ? '−' + Math.abs(n) : n}).`,
        answer: m * n + b, answerDisplay: `f(${n}) = ${m * n + b}`
      };
    }
  },
];

const byKey = Object.fromEntries(SUBTYPES.map(s => [s.key, s]));

function generate(key) {
  const s = byKey[key];
  if (!s) throw new Error('Unknown subtype: ' + key);
  const p = s.gen();
  return { subtype: key, answerType: s.answerType, ...p };
}

// ---- Answer checking ----
function parseNumeric(str) {
  if (typeof str !== 'string') return null;
  let s = str.trim().replace(/\s+/g, '').replace(/−/g, '-').replace(/^\$/, '').replace(/^x=/i, '');
  if (!s) return null;
  const fracMatch = s.match(/^(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)$/);
  if (fracMatch) {
    const den = parseFloat(fracMatch[2]);
    if (den === 0) return null;
    return parseFloat(fracMatch[1]) / den;
  }
  const mixed = s.match(/^(-?)(\d+)[ _](\d+)\/(\d+)$/);
  if (mixed) {
    const sign = mixed[1] === '-' ? -1 : 1;
    return sign * (parseInt(mixed[2]) + parseInt(mixed[3]) / parseInt(mixed[4]));
  }
  const n = parseFloat(s);
  return Number.isFinite(n) && /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? n : null;
}

function checkAnswer(problem, studentAnswer) {
  if (problem.answerType === 'mc') {
    return parseInt(studentAnswer, 10) === problem.answer;
  }
  if (problem.answerType === 'pair') {
    if (typeof studentAnswer !== 'string') return false;
    const m = studentAnswer.replace(/−/g, '-').match(/^\s*\(?\s*(-?\d+(?:\.\d+)?(?:\/\d+)?)\s*,\s*(-?\d+(?:\.\d+)?(?:\/\d+)?)\s*\)?\s*$/);
    if (!m) return false;
    const x = parseNumeric(m[1]), y = parseNumeric(m[2]);
    return x !== null && y !== null &&
      Math.abs(x - problem.answer[0]) < 1e-6 && Math.abs(y - problem.answer[1]) < 1e-6;
  }
  const v = parseNumeric(String(studentAnswer));
  return v !== null && Math.abs(v - problem.answer) < 1e-4;
}

module.exports = { SUBTYPES, byKey, generate, checkAnswer };
