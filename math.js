export function analyze(points) {
  const n = points.length;
  if (n < 2) return {};
  const mean = index => points.reduce((sum, p) => sum + p[index], 0) / n;
  const x0 = mean(0), y0 = mean(1);
  const scale = Math.max(...points.map(([x]) => Math.abs(x - x0)));
  if (!scale) return {};
  const z = points.map(([x]) => (x - x0) / scale);
  const dy = points.map(([, y]) => y - y0);
  const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
  const zz = dot(z, z), yy = dot(dy, dy), zy = dot(z, dy);
  const linearSlope = zy / zz;
  function result(a, b, c) {
    const predict = x => {
      const u = (x - x0) / scale;
      return (a * u + b) * u + c;
    };
    const errors = points.map(([x, y]) => y - predict(x));
    return {
      predict,
      r2: yy > 0 ? Math.max(0, Math.min(1, 1 - dot(errors, errors) / yy)) : null,
      coefficients: [a / scale ** 2, b / scale - 2 * a * x0 / scale ** 2,
        c - b * x0 / scale + a * (x0 / scale) ** 2]
    };
  }
  const output = { r: yy > 0 ? zy / Math.sqrt(zz * yy) : null,
    linear: result(0, linearSlope, y0) };
  if (new Set(points.map(([x]) => x)).size < 3) return output;
  const square = z.map(x => x * x);
  const meanSquare = zz / n, projection = dot(z, square) / zz;
  const residual = square.map((v, i) => v - meanSquare - projection * z[i]);
  const norm = dot(residual, residual);
  if (norm > 1e-24) {
    const a = dot(residual, dy) / norm;
    output.quadratic = result(a, linearSlope - a * projection, y0 - a * meanSquare);
  }
  return output;
}

export const number = value => value == null ? '無法計算' : Number(value.toPrecision(5)).toString();

export function describe(key, model) {
  const label = key === 'linear' ? '一次函數' : '二次函數';
  if (!model) return label + '｜至少需要 ' + (key === 'linear' ? 2 : 3) + ' 個相異時間或可穩定擬合的資料';
  const [a, b, c] = model.coefficients;
  const signed = (value, term = '') => (value < 0 ? ' − ' : ' + ') + number(Math.abs(value)) + term;
  const eq = key === 'linear' ? number(b) + 't' + signed(c)
    : number(a) + 't²' + signed(b, 't') + signed(c);
  return label + '｜s = ' + eq + '　R² = ' + number(model.r2);
}

export function draw(canvas, points, fits, selection, extraPoints = []) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  const left = 86, right = width - 24, top = 24, bottom = height - 69;
  const allPoints = [...points,...extraPoints];
  const xMax = Math.max(0, ...allPoints.map(p => p[0])) || 1;
  const series = [['linear','#9a4b23'], ['quadratic','#2562a2']]
    .filter(([key]) => fits[key] && (selection === 'both' || selection === key))
    .map(([key,color]) => ({color, data: Array.from({length: 81}, (_, i) => {
      const first = Math.min(...points.map(p => p[0]));
      const x = first + (xMax - first) * i / 80;
      return [x, fits[key].predict(x)];
    })}));
  const ys = [...allPoints, ...series.flatMap(line => line.data)].map(p => p[1]);
  const yMin = Math.min(0, ...ys), yMax = Math.max(0, ...ys);
  const range = yMax - yMin || 1;
  const X = x => left + x / xMax * (right - left);
  const Y = y => bottom - (y - yMin) / range * (bottom - top);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, width, height);
  ctx.font = '17px sans-serif';
  for (let i = 0; i <= 5; i++) {
    const x = xMax * i / 5, y = yMin + range * i / 5;
    ctx.strokeStyle = '#dce4d9'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(X(x), top); ctx.lineTo(X(x), bottom);
    ctx.moveTo(left, Y(y)); ctx.lineTo(right, Y(y)); ctx.stroke();
    ctx.fillStyle = '#385247'; ctx.textAlign = 'center';
    ctx.fillText(Number(x.toPrecision(3)), X(x), bottom + 24);
    ctx.textAlign = 'right'; ctx.fillText(Number(y.toPrecision(3)), left - 7, Y(y) + 5);
  }
  ctx.strokeStyle = '#385247'; ctx.lineWidth = 2; ctx.strokeRect(left, top, right-left, bottom-top);
  ctx.textAlign = 'center'; ctx.fillText('下落時間 t（秒）', (right + left) / 2, height - 12);
  ctx.save(); ctx.translate(21, (top + bottom) / 2); ctx.rotate(-Math.PI / 2);
  ctx.fillText('下落距離 s（公尺）', 0, 0); ctx.restore();
  for (const line of series) {
    ctx.strokeStyle = line.color; ctx.lineWidth = 4; ctx.beginPath();
    line.data.forEach(([x,y], i) => i ? ctx.lineTo(X(x),Y(y)) : ctx.moveTo(X(x),Y(y)));
    ctx.stroke();
  }
  for (const [x,y] of points) {
    ctx.fillStyle = '#14623f'; ctx.beginPath(); ctx.arc(X(x),Y(y),5.5,0,Math.PI*2); ctx.fill();
  }
  for (const [x,y] of extraPoints) {
    ctx.strokeStyle = '#8c3c94'; ctx.lineWidth = 2;
    ctx.strokeRect(X(x)-6,Y(y)-6,12,12);
  }
  if (!allPoints.length) {
    ctx.fillStyle = '#496256'; ctx.fillText('輸入時間與距離後顯示測量點', (left + right) / 2, (top + bottom) / 2);
  }
}
