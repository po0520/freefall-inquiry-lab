export const minimumTrials = 5;
export const gravityValue = value => value.toFixed(3);

export function gravityResult(rows) {
  const trials = rows.map(trial => {
    const distance = Number(trial.distance), time = Number(trial.time);
    const value = 2 * (distance / time) / time;
    const valid = distance > 0 && time > 0 && Number.isFinite(value) && value > 0;
    return {...trial, g: valid ? value : null};
  });
  let count = 0, mean = 0;
  for (const {g, excluded} of trials) {
    if (g !== null && !excluded) mean += (g - mean) / ++count;
  }
  return {trials, count, average: count >= minimumTrials ? mean : null};
}

export function gravitySummary({count, average}) {
  if (average === null) return '有效試次 ' + count + ' 次，還需要 ' + (minimumTrials - count) + ' 次才可計算平均 g 值。';
  return '有效試次 ' + count + ' 次，平均 g = ' + gravityValue(average) + ' m/s²。';
}
