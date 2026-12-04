(function (global) {
  const SHEET_ID_STORAGE_KEY = 'kho_thep_sheet_id';
  const WRITE_API_URL_KEY = 'kho_thep_write_api_url';
  const UPDATE_BASE_URL_KEY = 'kho_thep_update_base_url';
  const DEFAULT_SPREADSHEET_ID = '17qHm5WkscBofYR3y0k1lqn-NK-7GYO3y_gBMD-wrEwc';
  // URL Web App (/exec) cố định để tự động kết nối cho mọi người dùng:
  const DEFAULT_WRITE_API_URL = 'https://script.google.com/macros/s/AKfycby0Evi1ZJgjS6DkhmtXWAesP6vD4hp6TCjC8lSqtv2M6H-EYz-0DgP3fnCGxywNDUMBlA/exec';
  // Có thể dán sẵn link GitHub Raw / GitHub Pages / thư mục mạng LAN vào đây để mọi máy tự nhận:
  const DEFAULT_UPDATE_BASE_URL = 'https://raw.githubusercontent.com/KietAnh1607/Kho-Thep/main/';

  const IDB_NAME = 'kho_thep_direct_cache_db';
  const IDB_STORE = 'cache';
  const IDB_KEY = 'steelData';

  const SHEET_GIDS = {
    TRANSACTIONS: 0,       // Tab 1: Nhật ký, Tiến độ cấp thép, KH nhập hàng
    INVENTORY: 1647974832, // Tab 2 / Master Items: Tồn kho & Điều chuyển
    Z93: 1908215423,       // Điều chuyển Z93
    INCOMING: 1287302162,  // Kế hoạch hàng về
    ACTUAL_INV: 1298257232 // Tồn kho thực tế
  };

  let sheetConfigModalInstance = null;
  let jsonpSeq = 0;

  function getSpreadsheetId() {
    const saved = (localStorage.getItem(SHEET_ID_STORAGE_KEY) || '').trim();
    return saved || DEFAULT_SPREADSHEET_ID;
  }

  function setSpreadsheetId(id) {
    const clean = (id || '').trim();
    if (clean) {
      localStorage.setItem(SHEET_ID_STORAGE_KEY, clean);
    } else {
      localStorage.removeItem(SHEET_ID_STORAGE_KEY);
    }
  }

  function getWriteApiUrl() {
    const saved = (localStorage.getItem(WRITE_API_URL_KEY) || '').trim();
    return saved || DEFAULT_WRITE_API_URL;
  }

  function setWriteApiUrl(url) {
    const clean = (url || '').trim();
    if (clean) {
      localStorage.setItem(WRITE_API_URL_KEY, clean);
    } else {
      localStorage.removeItem(WRITE_API_URL_KEY);
    }
  }

  function updateApiStatus(state, text) {
    const dot = document.getElementById('apiStatusDot');
    const lbl = document.getElementById('apiStatusText');
    if (dot) {
      dot.className = 'api-dot me-1 ' + (state || 'offline');
    }
    if (lbl && text) {
      lbl.textContent = text;
    }
  }

  function openCacheDb() {
    return new Promise((resolve, reject) => {
      if (!global.indexedDB) {
        reject(new Error('IndexedDB not supported'));
        return;
      }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function getCachedData() {
    try {
      const db = await openCacheDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch (e) {
      return null;
    }
  }

  async function setCachedData(data) {
    try {
      const db = await openCacheDb();
      await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put({ data: data, savedAt: Date.now() }, IDB_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch (e) {
      // Ignore cache write errors
    }
  }

  async function clearCachedData() {
    try {
      const db = await openCacheDb();
      await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(IDB_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch (e) {
      // Ignore
    }
  }

  function fetchGvizJsonp(spreadsheetId, targetParam, timeoutMs = 30000) {
    return new Promise((resolve, reject) => {
      const cbName = '__gvizCb_' + (++jsonpSeq) + '_' + Date.now();
      const script = document.createElement('script');
      let timer = null;

      function cleanup() {
        if (timer) clearTimeout(timer);
        if (script.parentNode) script.parentNode.removeChild(script);
        try {
          delete global[cbName];
        } catch (e) {
          global[cbName] = undefined;
        }
      }

      global[cbName] = function (resp) {
        cleanup();
        if (!resp || resp.status === 'error') {
          const msg = resp && resp.errors && resp.errors[0]
            ? (resp.errors[0].detailed_message || resp.errors[0].message)
            : 'Không thể đọc Google Sheet';
          reject(new Error(msg));
          return;
        }
        resolve(resp.table);
      };

      script.onerror = function () {
        cleanup();
        reject(new Error('Lỗi tải dữ liệu từ Google Sheet (kiểm tra quyền chia sẻ công khai)'));
      };

      timer = setTimeout(() => {
        cleanup();
        reject(new Error('Hết thời gian chờ phản hồi từ Google Sheet'));
      }, timeoutMs);

      const tqx = encodeURIComponent('out:json;responseHandler:' + cbName);
      script.src = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/gviz/tq?tqx=${tqx}&${targetParam}&_=${Date.now()}`;
      document.head.appendChild(script);
    });
  }

  async function fetchSheetMatrices(spreadsheetId, targetParam, optional = false) {
    try {
      const table = await fetchGvizJsonp(spreadsheetId, targetParam);
      const cols = table.cols || [];
      const rows = table.rows || [];

      const headerRow = cols.map((c) => (c && c.label ? String(c.label) : ''));
      const displayRows = [headerRow];
      const rawRows = [headerRow];

      for (let i = 0; i < rows.length; i++) {
        const cells = (rows[i] && rows[i].c) || [];
        const dRow = new Array(cols.length);
        const rRow = new Array(cols.length);
        for (let j = 0; j < cols.length; j++) {
          const cell = cells[j];
          if (!cell) {
            dRow[j] = '';
            rRow[j] = '';
          } else {
            dRow[j] = (cell.f !== undefined && cell.f !== null)
              ? String(cell.f)
              : (cell.v !== undefined && cell.v !== null ? String(cell.v) : '');
            rRow[j] = (cell.v !== undefined && cell.v !== null) ? cell.v : '';
          }
        }
        displayRows.push(dRow);
        rawRows.push(rRow);
      }

      return { displayRows, rawRows };
    } catch (err) {
      if (optional) {
        return { displayRows: [], rawRows: [] };
      }
      throw err;
    }
  }

  function simplifyProjectName(rawName, skipGrouping = false) {
    if (!rawName) return 'Kho Chung';
    let name = String(rawName).trim().toUpperCase();

    if (!skipGrouping) {
      if (name.includes('APEC S2')) return 'DG TN APEC S2 (Tổng Hợp)';
      if (name.includes('SÂN VẬN ĐỘNG HÙNG VƯƠNG') || name.includes('SVĐ HÙNG VƯƠNG')) return 'DG TN SVĐ HÙNG VƯƠNG';
      if (name.includes('SÂN BAY PHÚ QUỐC') || name.includes('CẢNG HÀNG KHÔNG QT PHÚ QUỐC')) return 'DG TN SÂN BAY PHÚ QUỐC';
      if (name.includes('MOMBASA')) return 'DG XK MOMBASA PORT';
    }

    const dgIndex = name.indexOf('DG');
    if (dgIndex !== -1) name = name.substring(dgIndex);
    name = name.replace(/\s+/g, ' ').trim();

    if (name.length > 60) return name.substring(0, 57) + '...';
    return name;
  }

  function parseNum(val) {
    if (typeof val === 'number') return isNaN(val) ? 0 : val;
    const s = String(val || '').replace(/,/g, '').trim();
    const n = parseFloat(s);
    return isNaN(n) ? 0 : n;
  }

  async function loadSteelDataDirect() {
    const ssId = getSpreadsheetId();

    const [
      trackingRes,
      importPlanRes,
      z93DbRes,
      incDbRes,
      transDbRes,
      sheet1Res,
      sheet2Res,
      z93RawRes,
      incomingRawRes,
      actualInvRes
    ] = await Promise.all([
      fetchSheetMatrices(ssId, 'sheet=' + encodeURIComponent('TienDo_DB'), true),
      fetchSheetMatrices(ssId, 'sheet=' + encodeURIComponent('TienDoNhap_DB'), true),
      fetchSheetMatrices(ssId, 'sheet=' + encodeURIComponent('Z93_DB'), true),
      fetchSheetMatrices(ssId, 'sheet=' + encodeURIComponent('Incoming_DB'), true),
      fetchSheetMatrices(ssId, 'sheet=' + encodeURIComponent('Transfer_DB'), true),
      fetchSheetMatrices(ssId, 'gid=' + SHEET_GIDS.TRANSACTIONS, false),
      fetchSheetMatrices(ssId, 'gid=' + SHEET_GIDS.INVENTORY, false),
      fetchSheetMatrices(ssId, 'gid=' + SHEET_GIDS.Z93, true),
      fetchSheetMatrices(ssId, 'gid=' + SHEET_GIDS.INCOMING, true),
      fetchSheetMatrices(ssId, 'gid=' + SHEET_GIDS.ACTUAL_INV, true)
    ]);

    // 1. TienDo_DB
    const trackingData = trackingRes.displayRows;
    const trackingGrouped = {};
    for (let i = 1; i < trackingData.length; i++) {
      const rawKey = String(trackingData[i][0] || '');
      const dupIdx = rawKey.indexOf('_DUP');
      const baseKey = dupIdx !== -1 ? rawKey.substring(0, dupIdx) : rawKey;
      const logs = trackingData[i].slice(10).filter((val) => String(val).trim() !== '');

      if (!trackingGrouped[baseKey]) {
        trackingGrouped[baseKey] = {
          progQty: 0,
          colO_arr: [],
          colP_arr: [],
          lastUpdated: '',
          manualQty: null,
          historyLogs: []
        };
      }
      const grp = trackingGrouped[baseKey];
      grp.progQty += parseNum(trackingData[i][5]);
      if (trackingData[i][6]) grp.colO_arr.push(trackingData[i][6]);
      if (trackingData[i][7]) grp.colP_arr.push(trackingData[i][7]);
      if (trackingData[i][8]) grp.lastUpdated = trackingData[i][8];
      const manQ = parseNum(trackingData[i][9]) || null;
      if (manQ) grp.manualQty = manQ;
      if (logs.length > 0) grp.historyLogs = grp.historyLogs.concat(logs);
    }

    // 1.1 TienDoNhap_DB
    const importPlanData = importPlanRes.displayRows;
    const importPlanGrouped = {};
    for (let i = 1; i < importPlanData.length; i++) {
      const rawKey = String(importPlanData[i][0] || '');
      const dupIdx = rawKey.indexOf('_DUP');
      const baseKey = dupIdx !== -1 ? rawKey.substring(0, dupIdx) : rawKey;
      if (!importPlanGrouped[baseKey]) {
        importPlanGrouped[baseKey] = { progQty: 0, colO_arr: [], colP_arr: [] };
      }
      const grp = importPlanGrouped[baseKey];
      grp.progQty += parseNum(importPlanData[i][5]);
      if (importPlanData[i][6]) grp.colO_arr.push(importPlanData[i][6]);
      if (importPlanData[i][7]) grp.colP_arr.push(importPlanData[i][7]);
    }

    // 1.5 Z93_DB
    const z93DataDB = z93DbRes.displayRows;
    const z93Map = {};
    for (let i = 1; i < z93DataDB.length; i++) {
      const key = z93DataDB[i][0];
      z93Map[key] = {
        progQty: parseNum(z93DataDB[i][4]),
        colO: z93DataDB[i][5] || '',
        colP: z93DataDB[i][6] || ''
      };
    }

    // 1.6 Incoming_DB
    const incTrackingData = incDbRes.rawRows;
    const incTrackingMap = {};
    for (let i = 1; i < incTrackingData.length; i++) {
      incTrackingMap[incTrackingData[i][0]] = parseNum(incTrackingData[i][5]);
    }

    // 1.7 Transfer_DB
    const transTrackingData = transDbRes.rawRows;
    const transTrackingMap = {};
    for (let i = 1; i < transTrackingData.length; i++) {
      transTrackingMap[transTrackingData[i][0]] = parseNum(transTrackingData[i][3]);
    }

    // 2. Tab 1 (Transactions + Progress + Import Plan)
    const data1 = sheet1Res.displayRows;
    const raw1 = sheet1Res.rawRows;
    let transData = [];
    const progressArr = [];
    const importPlanArr = [];

    if (data1.length > 1) {
      const validIndices = [];
      for (let i = 1; i < data1.length; i++) {
        if (data1[i][5] && String(data1[i][5]).trim() !== '') {
          validIndices.push(i);
        }
      }

      transData = validIndices.map((i) => {
        const r = data1[i];
        const rRaw = raw1[i] || [];
        const qty = parseNum(rRaw[6] !== '' ? rRaw[6] : r[6]);
        let altQty = parseNum(rRaw[8] !== '' ? rRaw[8] : r[8]);
        const altUnit = r[9] ? r[9].trim() : 'Tấm';
        const altUnitCheck = altUnit.toLowerCase();

        if (Math.abs(altQty) >= 1000 && altQty % 1000 === 0 && (altUnitCheck === 'tấm' || altUnitCheck === 'cây')) {
          altQty = altQty / 1000;
        }

        const typeText = r[2] ? r[2].trim().toUpperCase() : '';
        let type = 'Nhập';
        if (typeText.includes('XUẤT') || typeText.includes('XUA')) type = 'Xuất';
        else if (typeText.includes('ĐIỀU CHUYỂN')) type = 'Điều chuyển';

        return {
          date: r[5] ? r[5].trim() : '',
          project: simplifyProjectName(r[10]),
          plant: r[10] ? String(r[10]).trim().substring(0, 4) : '',
          code: r[1] ? r[1].trim() : '',
          name: r[3] ? r[3].trim() : '',
          spec: r[4] ? r[4].trim() : '',
          type: type,
          qty: qty,
          unit: r[7] ? r[7].trim() : 'KG',
          altQty: altQty,
          altUnit: altUnit
        };
      });

      const progressMap = {};
      const importMap = {};

      validIndices.forEach((i) => {
        const r = data1[i];
        const rRaw = raw1[i] || [];

        const colL = r[11] ? String(r[11]).trim() : '';
        const colM = r[12] ? String(r[12]).trim() : '';
        const isHeader = colL.toLowerCase().includes('material') || colL.toLowerCase().includes('phiếu');
        if (isHeader || (colL === '' && colM === '')) return;

        const code = r[1] ? String(r[1]).trim() : '';
        const spec = r[4] ? String(r[4]).trim() : '';
        const typeText = r[2] ? r[2].trim().toUpperCase() : '';

        const originalQtyKG = parseNum(rRaw[6] !== '' ? rRaw[6] : r[6]);
        let originalQty = parseNum(rRaw[8] !== '' ? rRaw[8] : r[8]);
        const unitCheck = r[9] ? String(r[9]).trim().toLowerCase() : 'tấm';

        if (Math.abs(originalQty) >= 1000 && originalQty % 1000 === 0 && (unitCheck === 'tấm' || unitCheck === 'cây')) {
          originalQty = originalQty / 1000;
        }
        if (originalQty === 0 && originalQtyKG === 0) return;

        const qty = Math.abs(originalQty);
        const qtyKG = Math.abs(originalQtyKG);
        const safeSpec = spec.replace(/[^a-zA-Z0-9]/g, '_');
        const uniqueKey = colL + '_' + colM + '_' + code + '_' + safeSpec;

        let isNhap = false;
        if (originalQty > 0 || originalQtyKG > 0) {
          isNhap = true;
        } else if (originalQty < 0 || originalQtyKG < 0) {
          isNhap = false;
        } else {
          const cleanTypeText = typeText.replace('XUẤT XỨ', '').trim();
          if (cleanTypeText.includes('NHẬP') || cleanTypeText.includes('NHA') || cleanTypeText.includes('ĐIỀU CHUYỂN') || cleanTypeText.includes('CHUYỂN BATCH')) {
            isNhap = true;
          } else if (cleanTypeText.includes('XUẤT') || cleanTypeText.includes('XUA')) {
            isNhap = false;
          } else {
            isNhap = true;
          }
        }

        const itemData = {
          uniqueKey: uniqueKey,
          category: r[0] ? String(r[0]).trim() : '',
          date: r[5] ? r[5].trim() : '',
          code: code,
          name: r[3] ? r[3].trim() : '',
          spec: spec,
          qty: qty,
          qtyKG: qtyKG,
          hsqd: 0,
          unit: r[9] ? r[9].trim() : (r[7] ? r[7].trim() : 'KG'),
          altUnit: r[9] ? r[9].trim() : 'Tấm',
          colL: colL,
          colM: colM,
          project: simplifyProjectName(r[10]),
          plant: r[10] ? String(r[10]).trim().substring(0, 4) : '',
          transType: isNhap ? 'NHAP' : 'XUAT'
        };

        if (isNhap) {
          if (!importMap[uniqueKey]) importMap[uniqueKey] = itemData;
          else { importMap[uniqueKey].qty += qty; importMap[uniqueKey].qtyKG += qtyKG; }
        } else {
          if (!progressMap[uniqueKey]) progressMap[uniqueKey] = itemData;
          else { progressMap[uniqueKey].qty += qty; progressMap[uniqueKey].qtyKG += qtyKG; }
        }
      });

      Object.values(importMap).forEach((item) => {
        item.hsqd = item.qty > 0 ? item.qtyKG / item.qty : 0;
        const grp = importPlanGrouped[item.uniqueKey];
        if (grp) {
          item.progQty = grp.progQty;
          item.colO = grp.colO_arr.filter(Boolean).join(' | ');
          item.colP = grp.colP_arr.filter(Boolean).join(' | ');
        } else {
          item.progQty = 0;
          item.colO = '';
          item.colP = '';
        }
        importPlanArr.push(item);
      });

      Object.values(progressMap).forEach((item) => {
        item.hsqd = item.qty > 0 ? item.qtyKG / item.qty : 0;
        const grp = trackingGrouped[item.uniqueKey];
        if (grp) {
          item.progQty = Math.round(grp.progQty * 1000) / 1000;
          item.colO = grp.colO_arr.filter(Boolean).join(' | ');
          item.colP = grp.colP_arr.filter(Boolean).join(' | ');
          item.lastUpdated = grp.lastUpdated;
          item.manualQty = grp.manualQty;
          item.historyLogs = grp.historyLogs;
        } else {
          item.progQty = 0;
          item.colO = '';
          item.colP = '';
          item.lastUpdated = '';
          item.manualQty = null;
          item.historyLogs = [];
        }
        progressArr.push(item);
      });
    }

    // 3. Z93 (gid = 1908215423)
    const z93Arr = [];
    const z93RawData = z93RawRes.displayRows;
    if (z93RawData.length > 1) {
      const seenRows = new Set();
      for (let idx = 1; idx < z93RawData.length; idx++) {
        const r = z93RawData[idx];
        const isHeader = String(r[12] || '').toLowerCase().includes('material') || String(r[12] || '').toLowerCase().includes('phiếu');
        if (isHeader) continue;

        const colM_Z93 = r[12] ? String(r[12]).trim() : '';
        const colO_Z93 = r[14] ? String(r[14]).trim() : '';
        if (colM_Z93 === '' && colO_Z93 === '') continue;

        const code = r[1] ? String(r[1]).trim() : '';
        const name = r[4] ? String(r[4]).trim() : (r[3] ? r[3].trim() : '');
        const spec = r[5] ? String(r[5]).trim() : '';

        const qty = parseNum(r[17] || r[6]);
        const altQty = parseNum(r[22] || r[8]);
        const unit = r[18] ? String(r[18]).trim() : 'KG';
        const altUnit = r[26] ? String(r[26]).trim() : 'Tấm';
        const dateVal = r[16] ? String(r[16]).trim() : (r[3] ? String(r[3]).trim() : (r[5] ? String(r[5]).trim() : ''));
        const projVal = simplifyProjectName(r[28] || r[10] || '', true);
        const sign = qty > 0 ? 'POS' : 'NEG';

        const safeSpecZ93 = spec.replace(/[^a-zA-Z0-9]/g, '_');
        const uniqueKeyZ93 = 'Z93_' + colM_Z93 + '_' + colO_Z93 + '_' + code + '_' + safeSpecZ93 + '_' + sign;
        if (seenRows.has(uniqueKeyZ93)) continue;
        seenRows.add(uniqueKeyZ93);

        const trackedRecord = z93Map[uniqueKeyZ93] || { progQty: 0, colO: '', colP: '' };
        z93Arr.push({
          uniqueKey: uniqueKeyZ93,
          date: dateVal,
          code: code,
          name: name,
          spec: spec,
          qty: qty,
          altQty: altQty,
          altUnit: altUnit,
          progQty: trackedRecord.progQty,
          colO_val: trackedRecord.colO,
          colP_val: trackedRecord.colP,
          unit: unit,
          colL: colM_Z93,
          colN: colO_Z93,
          project: projVal
        });
      }
    }

    // 4. Tồn kho & Điều chuyển (gid = 1647974832)
    const data2 = sheet2Res.displayRows;
    const invData = [];
    const transferArr = [];
    const masterItemsArr = [];

    for (let idx = 1; idx < data2.length; idx++) {
      const r = data2[idx];
      if (!r[1] || r[1].trim() === '') continue;

      const category = r[0] ? r[0].trim() : '';
      const code = r[1] ? r[1].trim() : '';
      const rawName = r[2] ? r[2].trim() : '';
      let name = rawName;
      const batch = r[3] ? r[3].trim() : '';
      const qty = parseNum(r[5]);
      const blockQty = parseNum(r[4]);
      const altQty = parseNum(r[7]);
      const altUnit = r[8] ? r[8].trim() : 'Tấm';
      const project = simplifyProjectName(r[9]);
      const plant = r[10] ? String(r[10]).trim() : '';
      const sloc = r[11] ? String(r[11]).trim() : '';

      masterItemsArr.push({ code, name: rawName, batch, project });

      const plantCode = plant.substring(0, 4);
      if (plantCode.endsWith('09') && sloc === '3705' && !name.toLowerCase().includes('k.gửi')) {
        name = name + ' (K.gửi)';
      }

      invData.push({
        category, code, name, batch, qty,
        unit: 'KG', altQty, altUnit, project, plant
      });

      if (blockQty > 0) {
        const totalWeight = blockQty + qty;
        let blockAltQty = 0;
        if (totalWeight > 0 && altQty > 0) {
          const heSo = totalWeight / altQty;
          blockAltQty = Math.round((blockQty / heSo) * 100) / 100;
        }
        const safeBatch = batch.replace(/[^a-zA-Z0-9]/g, '_');
        const uniqueKeyTrans = 'TRANS_' + code + '_' + safeBatch + '_' + project.replace(/[\s\W]/g, '');
        const rcvQty = transTrackingMap[uniqueKeyTrans] || 0;

        transferArr.push({
          uniqueKey: uniqueKeyTrans,
          code, name, batch,
          qty: blockAltQty,
          rcvQty,
          unit: altUnit,
          altQty: blockQty,
          altUnit,
          project
        });
      }
    }

    // 5. Kế hoạch hàng về (gid = 1287302162)
    let incomingArr = [];
    const incomingRawData = incomingRawRes.displayRows;
    if (incomingRawData.length > 1) {
      const incMap = {};
      for (let idx = 1; idx < incomingRawData.length; idx++) {
        const r = incomingRawData[idx];
        const dateVal = r[0] ? String(r[0]).trim() : '';
        const ib = r[1] ? String(r[1]).trim() : '';
        const code = r[6] ? String(r[6]).trim() : '';
        const batch = r[10] ? String(r[10]).trim() : '';
        const po = r[16] ? String(r[16]).trim() : '';
        if (!dateVal && !code && !po) continue;

        const safeBatch = batch.replace(/[^a-zA-Z0-9]/g, '_');
        const uniqueKeyInc = ib + '_' + code + '_' + safeBatch + '_' + po;
        const qty = parseNum(r[8]);

        if (!incMap[uniqueKeyInc]) {
          incMap[uniqueKeyInc] = {
            uniqueKey: uniqueKeyInc,
            date: dateVal,
            ib: ib,
            supplier: r[2] ? String(r[2]).trim() : '',
            receiver: r[4] ? String(r[4]).trim() : '',
            code: code,
            name: r[7] ? String(r[7]).trim() : '',
            qty: 0,
            rcvQty: incTrackingMap[uniqueKeyInc] || 0,
            unit: r[9] ? String(r[9]).trim() : 'KG',
            batch: batch,
            po: po,
            project: simplifyProjectName(r[15])
          };
        }
        incMap[uniqueKeyInc].qty += qty;
      }
      incomingArr = Object.values(incMap);
    }

    // 6. Tồn kho thực tế (gid = 1298257232)
    const actualInvArr = [];
    const actualInvRaw = actualInvRes.rawRows;
    const actualInvDisp = actualInvRes.displayRows;
    for (let idx = 1; idx < actualInvDisp.length; idx++) {
      const rDisp = actualInvDisp[idx];
      const rRaw = actualInvRaw[idx] || [];
      const location = rDisp[0] ? String(rDisp[0]).trim() : '';
      if (!location) continue;
      const qty = parseNum(rRaw[5] !== '' ? rRaw[5] : rDisp[5]);
      actualInvArr.push({
        location,
        code: rDisp[1] ? String(rDisp[1]).trim() : '',
        name: rDisp[2] ? String(rDisp[2]).trim() : '',
        project: simplifyProjectName(rDisp[3]),
        batch: rDisp[4] ? String(rDisp[4]).trim() : '',
        qty
      });
    }

    return {
      transactions: transData,
      inventory: invData,
      progress: progressArr,
      importPlan: importPlanArr,
      z93: z93Arr,
      incoming: incomingArr,
      transfer: transferArr,
      actualInv: actualInvArr,
      masterItems: masterItemsArr
    };
  }

  async function requestPost(action, payload) {
    const writeUrl = getWriteApiUrl();
    if (!writeUrl) {
      if (typeof global.openApiConfigModal === 'function') {
        global.openApiConfigModal();
      }
      throw new Error('Chưa nhập URL Apps Script Web App (/exec) để lưu dữ liệu. Vui lòng dán URL vào mục "Kết nối Sheet".');
    }
    // Dùng text/plain để tránh CORS preflight (OPTIONS) trên Google Apps Script
    const resp = await fetch(writeUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify({ action: action, payload: payload })
    });
    if (!resp.ok) {
      throw new Error('HTTP ' + resp.status);
    }
    const json = await resp.json();
    if (!json || json.ok === false) {
      throw new Error((json && json.error) || 'Lỗi lưu dữ liệu lên Google Sheet');
    }
    return json.result;
  }

  const KhoThepAPI = {
    getSpreadsheetId,
    setSpreadsheetId,
    getWriteApiUrl,
    setWriteApiUrl,
    updateApiStatus,
    getCachedData,
    setCachedData,
    clearCachedData,
    hasApiConfigured() {
      return Boolean(getSpreadsheetId());
    },
    hasWriteConfigured() {
      return Boolean(getWriteApiUrl());
    },
    async ping(overrideSheetId, overrideWriteUrl) {
      const id = (overrideSheetId || getSpreadsheetId()).trim();
      await fetchGvizJsonp(id, 'gid=' + SHEET_GIDS.TRANSACTIONS + '&tq=' + encodeURIComponent('limit 1'));
      let writeOk = null;
      const wUrl = (overrideWriteUrl || '').trim();
      if (wUrl) {
        const u = new URL(wUrl);
        u.searchParams.set('action', 'ping');
        const r = await fetch(u.toString(), { method: 'GET', redirect: 'follow' });
        if (!r.ok) throw new Error('API Ghi HTTP ' + r.status);
        const j = await r.json();
        if (!j || j.ok === false) throw new Error((j && j.error) || 'API Ghi lỗi');
        writeOk = true;
      }
      return { ok: true, spreadsheetId: id, writeOk: writeOk };
    },
    async getSteelData() {
      const data = await loadSteelDataDirect();
      await setCachedData(data);
      return data;
    },
    async saveProgressToSheet(updates) {
      const res = await requestPost('saveProgressToSheet', updates);
      await clearCachedData();
      return res;
    },
    async saveImportPlanToSheet(updates) {
      const res = await requestPost('saveImportPlanToSheet', updates);
      await clearCachedData();
      return res;
    },
    async saveIncomingToSheet(updates) {
      const res = await requestPost('saveIncomingToSheet', updates);
      await clearCachedData();
      return res;
    },
    async saveTransferToSheet(updates) {
      const res = await requestPost('saveTransferToSheet', updates);
      await clearCachedData();
      return res;
    },
    async saveZ93ToSheet(updates) {
      const res = await requestPost('saveZ93ToSheet', updates);
      await clearCachedData();
      return res;
    },
    async exportToTempSheet(spreadsheetId, data2D) {
      return await requestPost('exportToTempSheet', { spreadsheetId, data2D });
    }
  };

  global.KhoThepAPI = KhoThepAPI;

  global.openApiConfigModal = function () {
    const el = document.getElementById('apiConfigModal');
    if (!el) return;
    if (!sheetConfigModalInstance) {
      sheetConfigModalInstance = new bootstrap.Modal(el);
    }
    const input = document.getElementById('apiUrlInput');
    const writeInput = document.getElementById('writeApiUrlInput');
    const resEl = document.getElementById('apiTestResult');
    if (input) input.value = getSpreadsheetId();
    if (writeInput) writeInput.value = getWriteApiUrl();
    if (resEl) resEl.innerHTML = '';
    sheetConfigModalInstance.show();
  };

  global.testApiConnectionFromModal = async function () {
    const input = document.getElementById('apiUrlInput');
    const writeInput = document.getElementById('writeApiUrlInput');
    const resEl = document.getElementById('apiTestResult');
    const raw = (input ? input.value : '').trim();
    const match = raw.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    const id = match ? match[1] : raw;
    const writeUrl = (writeInput ? writeInput.value : '').trim();
    if (!id) {
      if (resEl) resEl.innerHTML = '<span class="text-danger">Vui lòng nhập ID hoặc Link Google Sheet.</span>';
      return;
    }
    if (resEl) resEl.innerHTML = '<span class="text-muted"><i class="fa-solid fa-spinner fa-spin me-1"></i>Đang kiểm tra kết nối...</span>';
    try {
      const info = await KhoThepAPI.ping(id, writeUrl);
      const writeMsg = info.writeOk
        ? ' | API Ghi: <span class="text-success">OK</span>'
        : ' | API Ghi: <span class="text-warning">Chưa nhập URL /exec (chỉ đọc)</span>';
      if (resEl) {
        resEl.innerHTML = `<span class="text-success fw-bold"><i class="fa-solid fa-circle-check me-1"></i>Đọc trực tiếp OK!</span>${writeMsg}`;
      }
    } catch (err) {
      if (resEl) {
        resEl.innerHTML = `<span class="text-danger"><i class="fa-solid fa-triangle-exclamation me-1"></i>Lỗi kết nối: ${err.message}</span>`;
      }
    }
  };

  global.saveApiConfigFromModal = async function () {
    const input = document.getElementById('apiUrlInput');
    const writeInput = document.getElementById('writeApiUrlInput');
    const raw = (input ? input.value : '').trim();
    const match = raw.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    const id = match ? match[1] : raw;
    setSpreadsheetId(id);
    setWriteApiUrl(writeInput ? writeInput.value : '');
    await clearCachedData();
    if (sheetConfigModalInstance) sheetConfigModalInstance.hide();
    if (typeof global.refreshData === 'function') {
      global.refreshData(true);
    }
  };

  // --- AUTO-UPDATE BRIDGE CHO KHOTHEP.EXE ---
  let updateAppModalInstance = null;

  function getUpdateBaseUrl() {
    const saved = (localStorage.getItem(UPDATE_BASE_URL_KEY) || '').trim();
    return saved || DEFAULT_UPDATE_BASE_URL;
  }

  function setUpdateBaseUrl(url) {
    const clean = (url || '').trim();
    if (clean) localStorage.setItem(UPDATE_BASE_URL_KEY, clean);
    else localStorage.removeItem(UPDATE_BASE_URL_KEY);
  }

  global.openUpdateAppModal = function () {
    const el = document.getElementById('updateAppModal');
    if (!el) return;
    if (!updateAppModalInstance) {
      updateAppModalInstance = new bootstrap.Modal(el);
    }
    const input = document.getElementById('updateBaseUrlInput');
    const statusEl = document.getElementById('updateAppStatus');
    const wrap = document.getElementById('updateProgressWrap');
    if (wrap) wrap.classList.add('d-none');
    if (input) input.value = getUpdateBaseUrl();
    if (statusEl) {
      if (global.chrome && global.chrome.webview) {
        statusEl.innerHTML = '<span class="text-muted">Sẵn sàng cập nhật trực tiếp trong <code>KhoThep.exe</code>.</span>';
      } else {
        statusEl.innerHTML = '<span class="text-warning">Bạn đang mở trên trình duyệt web thông thường — chỉ cần nhấn F5/Ctrl+F5 để tải bản mới. Tính năng này dùng cho app <code>KhoThep.exe</code>.</span>';
      }
    }
    updateAppModalInstance.show();
  };

  global.runAppUpdateFromModal = function () {
    const input = document.getElementById('updateBaseUrlInput');
    const statusEl = document.getElementById('updateAppStatus');
    const btn = document.getElementById('btnRunUpdate');
    const baseUrl = (input ? input.value : '').trim();

    if (!baseUrl) {
      if (statusEl) statusEl.innerHTML = '<span class="text-danger">Vui lòng nhập link nguồn cập nhật (GitHub Raw, GitHub Pages hoặc đường dẫn thư mục mạng).</span>';
      return;
    }
    setUpdateBaseUrl(baseUrl);

    if (!(global.chrome && global.chrome.webview)) {
      if (statusEl) statusEl.innerHTML = '<span class="text-warning">Chỉ hỗ trợ cập nhật trực tiếp khi chạy bằng file <code>KhoThep.exe</code>.</span>';
      return;
    }

    if (btn) btn.disabled = true;
    const wrap = document.getElementById('updateProgressWrap');
    const bar = document.getElementById('updateProgressBar');
    const pctEl = document.getElementById('updateProgressPercent');
    const lblEl = document.getElementById('updateProgressLabel');
    if (wrap) wrap.classList.remove('d-none');
    if (bar) {
      bar.className = 'progress-bar progress-bar-striped progress-bar-animated bg-primary';
      bar.style.width = '5%';
    }
    if (pctEl) pctEl.textContent = '5%';
    if (lblEl) lblEl.textContent = 'Đang kết nối nguồn cập nhật...';
    if (statusEl) statusEl.innerHTML = '';
    global.chrome.webview.postMessage({ type: 'CHECK_AND_UPDATE', baseUrl: baseUrl });
  };

  global.restoreBundledAppFromModal = function () {
    const statusEl = document.getElementById('updateAppStatus');
    if (!(global.chrome && global.chrome.webview)) {
      if (statusEl) statusEl.innerHTML = '<span class="text-warning">Chỉ hỗ trợ khi chạy bằng file <code>KhoThep.exe</code>.</span>';
      return;
    }
    if (statusEl) statusEl.innerHTML = '<span class="text-muted"><i class="fa-solid fa-spinner fa-spin me-1"></i>Đang khôi phục bản gốc...</span>';
    global.chrome.webview.postMessage({ type: 'RESTORE_BUNDLE' });
  };

  if (global.chrome && global.chrome.webview) {
    global.chrome.webview.addEventListener('message', function (event) {
      const msg = event && event.data ? event.data : {};
      const statusEl = document.getElementById('updateAppStatus');
      const btn = document.getElementById('btnRunUpdate');
      const wrap = document.getElementById('updateProgressWrap');
      const bar = document.getElementById('updateProgressBar');
      const pctEl = document.getElementById('updateProgressPercent');
      const lblEl = document.getElementById('updateProgressLabel');

      if (msg.type === 'UPDATE_PROGRESS') {
        const pct = Math.max(0, Math.min(100, Number(msg.percent) || 0));
        if (wrap) wrap.classList.remove('d-none');
        if (bar) bar.style.width = pct + '%';
        if (pctEl) pctEl.textContent = pct + '%';
        if (lblEl && msg.message) lblEl.textContent = msg.message;
        return;
      }

      if (btn) btn.disabled = false;

      if (msg.type === 'UPDATE_RESULT') {
        if (msg.ok) {
          if (bar) {
            bar.className = 'progress-bar bg-success';
            bar.style.width = '100%';
          }
          if (pctEl) pctEl.textContent = '100%';
          if (lblEl) lblEl.textContent = 'Hoàn tất!';
          if (statusEl) {
            statusEl.innerHTML = `<span class="text-success fw-bold"><i class="fa-solid fa-circle-check me-1"></i>${msg.message || 'Cập nhật thành công! Đang tải lại...'}</span>`;
          }
          setTimeout(() => {
            global.location.reload();
          }, 900);
        } else {
          if (bar) {
            bar.className = 'progress-bar bg-danger';
          }
          if (lblEl) lblEl.textContent = 'Cập nhật thất bại';
          if (statusEl) {
            statusEl.innerHTML = `<span class="text-danger"><i class="fa-solid fa-triangle-exclamation me-1"></i>Lỗi cập nhật: ${msg.error || 'Không xác định'}</span>`;
          }
        }
      }
    });
  }
})(window);
