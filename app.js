import { analyze, describe, draw, number } from './math.js';
import { gravityResult, gravityValue, gravitySummary, minimumTrials } from './gravity.js';
import { report } from './pdf.js';
import { submissionForm, submissionReady } from './config.js';

const groups = {
  observe: [['prediction','你的預測與理由'],['method','你打算測量什麼？怎麼測量與比較？'],['criteria','哪些結果會支持你的判斷？']],
  conclusion: [['evidence','哪張圖片、哪一段影片或哪組數據支持你的判斷？'],['conclusion','根據你的證據，寫下觀察與結論。']],
  'analysis-fields': [['reason','我選擇此圖形的理由是什麼？請引用散佈圖、偏離情形或 R² 說明。'],['consensus','在選擇過程中，同學是否有其他想法？你們如何取得共識？'],['acceleration','加速度估計（m/s²）。若採用二次函數，寫出 2A 的計算。']],
  ai: [['idea','問 AI 之前，你原本想怎麼測？最不確定的是哪一步？'],['prompt','貼上你第一次問 AI 時使用的完整提示詞。'],['followup','貼上一次追問，並說明想釐清什麼。'],['feedback','貼上或摘錄最有影響的一段 AI 回饋。'],['decision','你採用或修改了哪項建議？為什麼？'],['verify','你怎麼驗證 AI 的建議？若用聲學碼錶，哪兩個聲音對應物體釋放和落地？']],
  procedure: [['procedure','器材配置與實驗步驟']],
  experiment: [['calculation','說明量測結果與納入或排除試次的理由。'],['error','可能的誤差與改進方式']]
};
const $ = id => document.getElementById(id);
const create = (tag, text) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
};
const storageKey = 'freefall-inquiry-v1';
let draft = {values:{}, rows:[], fit:'both', tab:0};
try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (saved) draft = saved;
} catch {}
const emptyTrial = () => ({distance:'', time:'', excluded:false, note:''});
draft.gravityRows ??= Array.from({length:minimumTrials}, emptyTrial);
for (const [key, label] of [['trials','先前填寫的量測紀錄'],['gravity','先前填寫的 g 值']]) {
  if (draft.values[key]?.trim()) groups.experiment.push([key,label]);
}
function save() {
  try { localStorage.setItem(storageKey, JSON.stringify(draft)); }
  catch { $('save').textContent = '這台裝置無法儲存草稿，請先匯出報告。'; }
}

for (const [id, fields] of Object.entries(groups)) {
  for (const [key, caption] of fields) {
    const label = create('label', caption);
    const input = create('textarea');
    input.dataset.key = key;
    label.append(input);
    $(id).append(label);
  }
}
document.querySelectorAll('[data-key]').forEach(input => {
  input.value = draft.values[input.dataset.key] ?? '';
  input.addEventListener('input', () => {
    draft.values[input.dataset.key] = input.value;
    save();
  });
});
function show(index, scroll = false) {
  draft.tab = index;
  document.querySelectorAll('[data-tab]').forEach((button, i) => {
    $('step' + i).hidden = i !== index;
    if (i === index) button.setAttribute('aria-current','step');
    else button.removeAttribute('aria-current');
  });
  if (scroll) document.querySelector('nav').scrollIntoView({block:'start'});
  save();
}
document.querySelectorAll('[data-tab],[data-go]').forEach(button => {
  button.onclick = () => show(Number(button.dataset.tab ?? button.dataset.go), Boolean(button.dataset.go));
});
show(draft.tab);

const db = new Promise((resolve, reject) => {
  const open = indexedDB.open(storageKey, 1);
  open.onupgradeneeded = () => open.result.createObjectStore('media', {keyPath:'id',autoIncrement:true});
  open.onsuccess = () => resolve(open.result);
  open.onerror = () => reject(open.error);
});
async function transact(mode, run) {
  const connection = await db;
  return new Promise((resolve,reject) => {
    const tx = connection.transaction('media',mode);
    const result = run(tx.objectStore('media'));
    tx.oncomplete = () => resolve(result.result);
    tx.onabort = tx.onerror = () => reject(tx.error);
  });
}
const setupId = 'experiment-setup-photo';
let media = [], urls = [], setupPhoto, setupUrl;
function renderSetup() {
  if (setupUrl) URL.revokeObjectURL(setupUrl);
  $('setup-photo').replaceChildren();
  refreshSubmission();
  if (!setupPhoto) return;
  const picture = create('img');
  setupUrl = URL.createObjectURL(setupPhoto.file);
  picture.src = setupUrl; picture.alt = '實驗裝置照片';
  const remove = create('button','移除照片');
  remove.onclick = async () => {
    try {
      await transact('readwrite', store => store.delete(setupId));
      setupPhoto = undefined;
      renderSetup();
      $('setup-status').textContent = '照片已移除。';
    } catch { $('setup-status').textContent = '無法移除照片，請再試一次。'; }
  };
  $('setup-photo').append(picture,remove);
}
function showMedia() {
  for (const url of urls) URL.revokeObjectURL(url);
  urls = [];
  $('attachments').replaceChildren();
  for (const item of media) {
    const card = create('div');
    card.className = 'attachment';
    const preview = create(item.file.type.startsWith('image/') ? 'img' : 'video');
    preview.src = URL.createObjectURL(item.file);
    urls.push(preview.src);
    preview.alt = item.name;
    if (preview.tagName === 'VIDEO') preview.controls = true;
    const remove = create('button','移除 ' + item.name);
    remove.onclick = async () => {
      try {
        await transact('readwrite', store => store.delete(item.id));
        media = media.filter(entry => entry.id !== item.id);
        showMedia();
      } catch { $('media-status').textContent = '無法移除這個檔案。'; }
    };
    card.append(create('strong',item.name), preview, remove);
    $('attachments').append(card);
  }
}
const mediaReady = transact('readonly', store => store.getAll()).then(items => {
  setupPhoto = items.find(item => item.id === setupId);
  media = items.filter(item => item.id !== setupId);
  renderSetup();
  showMedia();
}).catch(() => { $('media-status').textContent = '無法讀取這台裝置的影像紀錄。'; });
async function addMedia(files) {
  await mediaReady;
  const failures = [];
  for (const file of files) {
    if (!/^(image|video)\//.test(file.type)) { failures.push(file.name); continue; }
    const item = {file, name:file.name || '剪貼簿圖片'};
    try {
      item.id = await transact('readwrite', store => store.add(item));
      media.push(item);
    } catch { failures.push(item.name); }
  }
  showMedia();
  $('media-status').textContent = failures.length ? '無法加入：' + failures.join('、') : '影像已儲存於這台裝置。';
}
$('media').onchange = event => {
  addMedia([...event.target.files]);
  event.target.value = '';
};
$('paste').onpaste = event => {
  const images = [...event.clipboardData.items].filter(item => item.type.startsWith('image/'))
    .map(item => item.getAsFile()).filter(Boolean);
  if (!images.length) { $('media-status').textContent = '剪貼簿中沒有圖片，亦可從相簿選擇。'; return; }
  event.preventDefault();
  addMedia(images);
};

for (const id of ['capture-setup','choose-setup']) {
  $(id).onchange = async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      $('setup-status').textContent = '請選擇圖片檔。';
      return;
    }
    try {
      await mediaReady;
      const photo = {id:setupId, file, name:file.name};
      await transact('readwrite', store => store.put(photo));
      setupPhoto = photo;
      renderSetup();
      $('setup-status').textContent = '照片已儲存於這台裝置。';
    } catch { $('setup-status').textContent = '無法儲存照片，請再試一次。'; }
  };
}

function refreshGravity() {
  const result = gravityResult(draft.gravityRows);
  $('gravity-summary').textContent = gravitySummary(result);
  refreshSubmission();
  result.trials.forEach(({g}, i) => {
    $('gravity-rows').rows[i].querySelector('output').textContent = g === null ? '—' : gravityValue(g);
  });
}
function showGravityRows() {
  $('gravity-rows').replaceChildren();
  draft.gravityRows.forEach((trial, index) => {
    const tr = create('tr');
    const caption = create('th', String(index + 1));
    caption.scope = 'row';
    tr.append(caption);
    function cell(key, label, input) {
      input.setAttribute('aria-label', '試次 ' + (index + 1) + ' ' + label);
      if (input.type === 'checkbox') input.checked = trial[key];
      else input.value = trial[key];
      input.oninput = () => {
        trial[key] = input.type === 'checkbox' ? input.checked : input.value;
        save();
        refreshGravity();
      };
      const td = create('td');
      td.append(input);
      tr.append(td);
    }
    for (const [key,label] of [['distance','距離（公尺）'],['time','時間（秒）']]) {
      const input = create('input');
      input.type = 'number'; input.step = 'any'; input.min = '0'; input.inputMode = 'decimal';
      cell(key,label,input);
    }
    const calculated = create('td');
    calculated.append(create('output'));
    tr.append(calculated);
    const excluded = create('input');
    excluded.type = 'checkbox';
    cell('excluded','排除此試次',excluded);
    cell('note','觀察或排除原因',create('input'));
    $('gravity-rows').append(tr);
  });
  refreshGravity();
}
$('add-gravity').onclick = () => {
  draft.gravityRows.push(emptyTrial());
  save();
  showGravityRows();
  $('gravity-rows').lastElementChild.querySelector('input').focus();
};
showGravityRows();

if (!draft.rows.length) draft.rows = [['',''],['',''],['','']];
function showRows() {
  $('data').replaceChildren();
  draft.rows.forEach((row, index) => {
    const tr = create('tr');
    row.forEach((value, col) => {
      const td = create('td'), input = create('input');
      input.type = 'number'; input.step = 'any'; input.min = '0'; input.inputMode = 'decimal';
      input.setAttribute('aria-label', '第 ' + (index + 1) + ' 筆' + (col === 0 ? '時間（秒）' : '距離（公尺）'));
      input.value = value;
      input.addEventListener('input', () => {
        row[col] = input.value;
        save();
        refresh();
      });
      td.append(input); tr.append(td);
    });
    const action = create('td'), remove = create('button','×');
    remove.setAttribute('aria-label','刪除第 ' + (index + 1) + ' 筆測量');
    remove.onclick = () => {
      draft.rows.splice(index, 1); save(); showRows(); refresh();
    };
    action.append(remove); tr.append(action); $('data').append(tr);
  });
}
function results() {
  const points = draft.rows.filter(row => row.every(v => v !== '' && Number.isFinite(+v) && +v >= 0)).map(row => row.map(Number));
  return { points, fits: analyze(points) };
}
function refresh() {
  const {points,fits} = results();
  draw($('chart'), points, fits, draft.fit);
  const incomplete = draft.rows.filter(row => row.some(v => v !== '') && !row.every(v => v !== '' && Number.isFinite(+v) && +v >= 0)).length;
  const models = draft.fit === 'both' ? ['linear','quadratic'] : [draft.fit];
  const notes = ['有效測量點 ' + points.length + ' 筆' + (incomplete ? '。另有 ' + incomplete + ' 筆未填完整或有負值。' : ''),
    '皮爾森相關係數 r（時間與距離） = ' + number(fits.r),
    ...models.map(key => describe(key, fits[key]))];
  if (points.length === 3 && fits.quadratic) notes.push('三個相異時間就能決定一條二次曲線，請多量幾筆再比較。');
  $('stats').replaceChildren(...notes.map(note => create('p', note)));
}
$('add').onclick = () => {
  draft.rows.push(['','']); save(); showRows(); refresh();
  $('data').lastElementChild.querySelector('input').focus();
};
$('fit').value = draft.fit;
$('fit').onchange = event => { draft.fit = event.target.value; save(); refresh(); };
showRows(); refresh();

$('download').onclick = async () => {
  const button = $('download');
  button.disabled = true;
  $('pdf-status').textContent = '正在產生 PDF…';
  try {
    await mediaReady;
    const {points,fits} = results();
    const chart = create('canvas');
    chart.width = 760; chart.height = 450;
    draw(chart,points,fits,'both');
    const values = {...draft.values};
    const file = await report(values, groups, media, draft.rows, chart, fits, setupPhoto, gravityResult(draft.gravityRows));
    const name = [values.classroom,values.group,'自由落體探究'].filter(Boolean).join('－').replace(/[\\/:*?"<>|]/g,'_');
    const url = URL.createObjectURL(file);
    const anchor = create('a');
    anchor.href = url;
    anchor.download = name + '.pdf';
    document.body.append(anchor); anchor.click(); anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    $('pdf-status').textContent = 'PDF 已產生。請在下載項目中查看 ' + anchor.download;
  } catch {
    $('pdf-status').textContent = 'PDF 產生失敗，請再試一次。';
  } finally { button.disabled = false; }
};
function refreshSubmission() {
  const link = $('submit-link');
  const status = $('drive-status');
  if (!submissionForm) {
    status.textContent = '教師尚未啟用雲端收件。你可以先下載並保留 PDF。';
    return;
  }
  link.href = submissionForm;
  link.hidden = false;
  link.textContent = submissionForm;
  link.setAttribute('aria-label', '開啟 Google 表單繳交 PDF');
  if (submissionReady && (!setupPhoto || gravityResult(draft.gravityRows).count < minimumTrials)) {
    status.textContent = '繳交前請在第三階段加入裝置照片、完成至少 5 次有效量測，再下載 PDF。';
    return;
  }
  status.textContent = submissionReady
    ? '下載 PDF 後，開啟表單選取檔案並送出。Google 表單會顯示繳交結果。'
    : '表單尚未開放 PDF 上傳。請先下載並保留報告。';
}
refreshSubmission();
