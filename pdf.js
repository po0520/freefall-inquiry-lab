import { compareTimings, timingMethods, minimumTimingTrials } from './timing.js';
import { gravitySummary, gravityValue } from './gravity.js';
import { describe, number } from './math.js';

export async function report(values, groups, media, timings, charts, comparisonChart, setupPhoto, gravity) {
  const W = 1190, H = 1684, margin = 96;
  const pages = [];
  const font = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
  let ctx, y;
  function page() {
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    pages.push(canvas);
    ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0,0,W,H);
    ctx.fillStyle = '#14623f'; ctx.fillRect(0,0,W,16);
    ctx.font = '25px ' + font; ctx.fillText('自由落體探究實驗室　／　' + pages.length,margin,H-53);
    y = margin;
  }
  function room(height) {
    if (y + height > H - margin) page();
  }
  function write(value, size = 31, bold = false, color = '#172820') {
    const fontStyle = (bold ? '700 ' : '') + size + 'px ' + font;
    const step = size * 1.48;
    function line(text) {
      room(step);
      ctx.font = fontStyle; ctx.fillStyle = color;
      ctx.fillText(text, margin, y + size);
      y += step;
    }
    for (const paragraph of String(value).split('\n')) {
      let buffer = '';
      for (const char of paragraph) {
        ctx.font = fontStyle;
        if (buffer && ctx.measureText(buffer + char).width > W - margin * 2) {
          line(buffer); buffer = '';
        }
        buffer += char;
      }
      line(buffer);
    }
  }
  function section(title) {
    room(150); y += 17;
    write(title,42,true,'#14623f'); y += 12;
  }
  function fields(entries) {
    for (const [key,label] of entries) {
      room(110);
      write(label,29,true);
      write(values[key]?.trim() || '尚未填寫');
      y += 14;
    }
  }
  function figure(image, width, height) {
    const scale = Math.min((W - margin * 2) / width, 880 / height);
    room(height * scale + 20);
    ctx.drawImage(image,margin,y,width * scale,height * scale);
    y += height * scale + 20;
  }
  async function photo(file) {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      figure(image,image.naturalWidth,image.naturalHeight);
    } catch { write('這張圖片無法在此裝置上嵌入 PDF。'); }
    finally { URL.revokeObjectURL(url); }
  }
  page();
  write('自由落體探究歷程',57,true);
  write('班級　' + (values.classroom || '尚未填寫') + '　｜　座號或組別　' + (values.group || '尚未填寫'));
  write('姓名　' + (values.studentName?.trim() || '尚未填寫'));
  write('匯出日期　' + new Date().toLocaleDateString('zh-TW'));
  section('第一階段｜觀察下落');
  fields([...groups.observe,['verdict','你的判斷'],...groups.conclusion]);
  for (const item of media) {
    write(item.name,27,true);
    if (item.file.type.startsWith('image/')) {
      await photo(item.file);
    } else {
      write('影片證據。關鍵片段請參照上方證據說明。',27);
    }
  }
  section('第二階段｜比較兩種碼錶');
  for (const [key,{label}] of Object.entries(timingMethods)) {
    room(140);
    write(label,34,true);
    fields(groups[key + '-observation']);
    const {rows,points,fits} = timings[key];
    write('有效試次 ' + points.length + ' 次／至少 ' + minimumTimingTrials + ' 次',27);
    write('測量原始數據　時間 t（秒）　下落距離 s（公尺）',29,true);
    let hasEntries = false;
    rows.forEach(([t,distance,note,excluded],i) => {
      if (!t && !distance && !note && !excluded) return;
      hasEntries = true;
      write((i+1) + '　｜　' + (t || '—') + '　｜　' + (distance || '—') + (excluded ? '（已排除）' : ''),27);
      if (note?.trim()) write(note,27);
    });
    if (!hasEntries) write('尚未填寫');
    const chart = charts[key];
    figure(chart,chart.width,chart.height);
    write('橘色：一次函數　藍色：二次函數　綠點：測量值',27);
    write('皮爾森相關係數 r = ' + number(fits.r));
    write(describe('linear',fits.linear));
    write(describe('quadratic',fits.quadratic));
  }
  write('兩種碼錶的散佈點比較',29,true);
  figure(comparisonChart,comparisonChart.width,comparisonChart.height);
  write('綠色圓點：傳統碼錶　紫色方框：聲學碼錶',27);
  write('相同高度的計時比較',29,true);
  const comparisons = compareTimings(timings);
  if (!comparisons.length) write('尚未有兩組在相同高度的有效紀錄。');
  comparisons.forEach(line => write(line,27));
  fields([['model','我選擇的模型（傳統碼錶）'],['acousticModel','我選擇的模型（聲學碼錶）'],...groups['analysis-fields']]);
  section('第三階段｜AI 協作與 g 值實測');
  fields(groups.ai);
  fields(groups.procedure);
  write('實驗裝置照片',29,true);
  if (setupPhoto) await photo(setupPhoto.file);
  else write('尚未加入照片');
  write('逐次量測結果',29,true);
  for (const [index, trial] of gravity.trials.entries()) {
    const g = trial.g === null ? '—' : gravityValue(trial.g) + ' m/s²';
    write('第 ' + (index + 1) + ' 次　距離 ' + (trial.distance || '—') + ' m　時間 ' + (trial.time || '—') + ' s　g = ' + g + (trial.excluded ? '（已排除）' : ''), 27);
    if (trial.note.trim()) write(trial.note,27);
  }
  write(gravitySummary(gravity),29,true);
  fields(groups.experiment);

  const images = await Promise.all(pages.map(canvas => new Promise((resolve,reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Canvas export failed')), 'image/jpeg', .88);
  })));
  return encodePdf(images,W,H);
}

function encodePdf(images,width,height) {
  const parts = [], offsets = [0];
  const encoder = new TextEncoder();
  let pos = 0;
  function add(item) {
    const bytes = typeof item === 'string' ? encoder.encode(item) : item;
    parts.push(bytes);
    pos += bytes.size ?? bytes.length;
  }
  function object(body, binary) {
    const id = offsets.length;
    offsets.push(pos);
    add(id + ' 0 obj\n' + body);
    if (binary) { add('\nstream\n'); add(binary); add('\nendstream'); }
    add('\nendobj\n');
  }
  add('%PDF-1.4\n');
  object('<< /Type /Catalog /Pages 2 0 R >>');
  object('<< /Type /Pages /Count ' + images.length + ' /Kids [' + images.map((_,i) => (3+3*i) + ' 0 R').join(' ') + '] >>');
  for (const [i,image] of images.entries()) {
    const base = 3 + 3*i;
    object('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /PageImage ' + (base+1) + ' 0 R >> >> /Contents ' + (base+2) + ' 0 R >>');
    object('<< /Type /XObject /Subtype /Image /Width ' + width + ' /Height ' + height + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + image.size + ' >>',image);
    const commands = encoder.encode('q\n595 0 0 842 0 0 cm\n/PageImage Do\nQ\n');
    object('<< /Length ' + commands.length + ' >>', commands);
  }
  const xref = pos;
  add('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n');
  offsets.slice(1).forEach(offset => add(String(offset).padStart(10,'0') + ' 00000 n \n'));
  add('trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
  return new Blob(parts,{type:'application/pdf'});
}
