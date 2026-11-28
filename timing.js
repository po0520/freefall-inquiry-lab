import { analyze, number } from './math.js';

export const minimumTimingTrials = 5;
export const timingMethods = {
  manual: {label:'傳統碼錶'},
  acoustic: {label:'聲學碼錶'}
};

export function timingResults(rows) {
  return Object.fromEntries(Object.entries(rows).map(([key, trials]) => {
    const points = trials.filter(([time, distance, , excluded]) => !excluded &&
      [time, distance].every(value => Number.isFinite(Number(value)) && Number(value) > 0))
      .map(([time, distance]) => [Number(time),Number(distance)]);
    return [key,{rows:trials, points, fits:analyze(points)}];
  }));
}

export function compareTimings(results) {
  const group = points => {
    const heights = new Map();
    for (const [time,height] of points) {
      if (!heights.has(height)) heights.set(height,[]);
      heights.get(height).push(time);
    }
    return heights;
  };
  const manual = group(results.manual.points), acoustic = group(results.acoustic.points);
  const summary = times => '平均 ' + number(times.reduce((sum,t) => sum+t/times.length,0)) +
    ' 秒（' + times.length + ' 次' + (times.length > 1 ? '，範圍 ' +
      number(Math.min(...times)) + '–' + number(Math.max(...times)) + ' 秒' : '') + '）';
  return [...manual.keys()].filter(height => acoustic.has(height)).sort((a,b) => a-b)
    .map(height => number(height) + ' 公尺｜傳統碼錶 ' + summary(manual.get(height)) +
      '；聲學碼錶 ' + summary(acoustic.get(height)));
}
