const SPREADSHEET_ID = "17qHm5WkscBofYR3y0k1lqn-NK-7GYO3y_gBMD-wrEwc";

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action) : "ping";
    if (action === "getSteelData") {
      var forceRefresh = e.parameter.forceRefresh === "1" || e.parameter.forceRefresh === "true";
      var data = getSteelData(forceRefresh);
      return jsonResponse_({ ok: true, data: data });
    }
    return jsonResponse_({
      ok: true,
      service: "Kho Thep API",
      spreadsheetId: SPREADSHEET_ID,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    var body = JSON.parse(raw);
    var action = body.action;
    var payload = body.payload;
    var result;

    switch (action) {
      case "saveProgressToSheet":
        result = saveProgressToSheet(payload);
        break;
      case "saveImportPlanToSheet":
        result = saveImportPlanToSheet(payload);
        break;
      case "saveIncomingToSheet":
        result = saveIncomingToSheet(payload);
        break;
      case "saveTransferToSheet":
        result = saveTransferToSheet(payload);
        break;
      case "saveZ93ToSheet":
        result = saveZ93ToSheet(payload);
        break;
      case "exportToTempSheet":
        result = exportToTempSheet(payload.spreadsheetId, payload.data2D);
        break;
      default:
        return jsonResponse_({ ok: false, error: "Unknown action: " + action });
    }
    return jsonResponse_({ ok: true, result: result });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

// ---> DÁN HÀM MỚI VÀO ĐÂY <---
function getSheetById(ss, gid) {
  const sheets = ss.getSheets();
  for (let i = 0; i < sheets.length; i++) {
    if (sheets[i].getSheetId() == gid) return sheets[i];
  }
  return null;
}

function simplifyProjectName(rawName, skipGrouping = false) {
  if (!rawName) return "Kho Chung";
  let name = rawName.toString().trim().toUpperCase();
  
  // Chỉ gộp nếu skipGrouping = false (áp dụng cho các bảng khác ngoài Z93)
  if (!skipGrouping) {
    if (name.includes("APEC S2")) return "DG TN APEC S2 (Tổng Hợp)";
    if (name.includes("SÂN VẬN ĐỘNG HÙNG VƯƠNG") || name.includes("SVĐ HÙNG VƯƠNG")) return "DG TN SVĐ HÙNG VƯƠNG";
    if (name.includes("SÂN BAY PHÚ QUỐC") || name.includes("CẢNG HÀNG KHÔNG QT PHÚ QUỐC")) return "DG TN SÂN BAY PHÚ QUỐC";
    if (name.includes("MOMBASA")) return "DG XK MOMBASA PORT";
  }
  
  let dgIndex = name.indexOf("DG");
  if (dgIndex !== -1) name = name.substring(dgIndex);
  name = name.replace(/\s+/g, ' ').trim();
  
  // Giữ nguyên 60 ký tự để tên Z93 (vốn dài) không bị cắt lẹm mất
  if (name.length > 60) return name.substring(0, 57) + "...";
  return name;
}

const CACHE_TTL_SEC = 180;
const CACHE_CHUNK_SIZE = 90000;

function getCachedSteelData_() {
  try {
    const cache = CacheService.getScriptCache();
    const metaRaw = cache.get("STEEL_DATA_META");
    if (!metaRaw) return null;
    const meta = JSON.parse(metaRaw);
    if (!meta || !meta.chunks) return null;
    const keys = [];
    for (let i = 0; i < meta.chunks; i++) keys.push("STEEL_DATA_" + i);
    const parts = cache.getAll(keys);
    let json = "";
    for (let i = 0; i < meta.chunks; i++) {
      if (!parts["STEEL_DATA_" + i]) return null;
      json += parts["STEEL_DATA_" + i];
    }
    return JSON.parse(json);
  } catch (e) {
    return null;
  }
}

function setCachedSteelData_(data) {
  try {
    const json = JSON.stringify(data);
    const chunks = Math.ceil(json.length / CACHE_CHUNK_SIZE);
    if (chunks > 20) return;
    const toPut = { "STEEL_DATA_META": JSON.stringify({ chunks: chunks }) };
    for (let i = 0; i < chunks; i++) {
      toPut["STEEL_DATA_" + i] = json.substr(i * CACHE_CHUNK_SIZE, CACHE_CHUNK_SIZE);
    }
    CacheService.getScriptCache().putAll(toPut, CACHE_TTL_SEC);
  } catch (e) {}
}

function clearSteelDataCache_() {
  try {
    const cache = CacheService.getScriptCache();
    const metaRaw = cache.get("STEEL_DATA_META");
    const keys = ["STEEL_DATA_META"];
    if (metaRaw) {
      const meta = JSON.parse(metaRaw);
      if (meta && meta.chunks) {
        for (let i = 0; i < meta.chunks; i++) keys.push("STEEL_DATA_" + i);
      }
    }
    cache.removeAll(keys);
  } catch (e) {}
}

function getSteelData(forceRefresh) {
  try {
    if (!forceRefresh) {
      const cached = getCachedSteelData_();
      if (cached) return cached;
    }

    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const allSheets = ss.getSheets();
    const sheetByGid = {};
    allSheets.forEach(s => { sheetByGid[s.getSheetId()] = s; });
    
    // ====================================================================
    // 1. LẤY DỮ LIỆU DATA TRACKING (TIẾN ĐỘ CẤP THÉP - TIẾN ĐỘ L&M)
    // ====================================================================
    // --- 1. DATA TRACKING TIẾN ĐỘ ---
    let trackingSheet = ss.getSheetByName("TienDo_DB");
    if (!trackingSheet) {
      trackingSheet = ss.insertSheet("TienDo_DB");
      trackingSheet.appendRow(["UniqueKey", "Số Phiếu", "Số Lệnh", "Mã VT", "Quy Cách (Batch)", "SL Đã Cấp", "Vị trí Xưởng", "Vị trí Xuất", "Lần cấp gần nhất", "SL Quy đổi"]);
      trackingSheet.getRange("A1:J1").setFontWeight("bold").setBackground("#f0b067");
    }
    const trackingData = trackingSheet.getDataRange().getDisplayValues();
    let trackingGrouped = {};
    if (trackingData.length > 1) {
      for (let i = 1; i < trackingData.length; i++) {
        let rawKey = String(trackingData[i][0] || "");
        let dupIdx = rawKey.indexOf("_DUP");
        let baseKey = dupIdx !== -1 ? rawKey.substring(0, dupIdx) : rawKey;
        // Lấy tất cả lịch sử từ cột thứ 11 (Index 10) trở đi, loại bỏ các ô trống
        let logs = trackingData[i].slice(10).filter(val => String(val).trim() !== "");
        
        if (!trackingGrouped[baseKey]) {
          trackingGrouped[baseKey] = {
            progQty: 0,
            colO_arr: [],
            colP_arr: [],
            lastUpdated: "",
            manualQty: null,
            historyLogs: []
          };
        }
        let grp = trackingGrouped[baseKey];
        grp.progQty += parseFloat(String(trackingData[i][5] || "").replace(/,/g, '')) || 0;
        if (trackingData[i][6]) grp.colO_arr.push(trackingData[i][6]);
        if (trackingData[i][7]) grp.colP_arr.push(trackingData[i][7]);
        if (trackingData[i][8]) grp.lastUpdated = trackingData[i][8];
        let manQ = parseFloat(trackingData[i][9]) || null;
        if (manQ) grp.manualQty = manQ;
        if (logs.length > 0) grp.historyLogs = grp.historyLogs.concat(logs);
      }
    }

    // ====================================================================
    // 1.1 LẤY DỮ LIỆU DATA TRACKING (KẾ HOẠCH NHẬP HÀNG TỪ PHIẾU XUẤT)
    // ====================================================================
    let importPlanSheet = ss.getSheetByName("TienDoNhap_DB");
    if (!importPlanSheet) {
      importPlanSheet = ss.insertSheet("TienDoNhap_DB");
      importPlanSheet.appendRow(["UniqueKey", "Số Phiếu", "Số Lệnh", "Mã VT", "Quy Cách (Batch)", "SL Đã Nhận", "Ghi Chú", "Người Nhận"]);
      importPlanSheet.getRange("A1:H1").setFontWeight("bold").setBackground("#0284c7");
    }
    const importPlanData = importPlanSheet.getDataRange().getDisplayValues();
    let importPlanGrouped = {};
    if (importPlanData.length > 1) {
      for (let i = 1; i < importPlanData.length; i++) {
        let rawKey = String(importPlanData[i][0] || "");
        let dupIdx = rawKey.indexOf("_DUP");
        let baseKey = dupIdx !== -1 ? rawKey.substring(0, dupIdx) : rawKey;
        if (!importPlanGrouped[baseKey]) {
          importPlanGrouped[baseKey] = { progQty: 0, colO_arr: [], colP_arr: [] };
        }
        let grp = importPlanGrouped[baseKey];
        grp.progQty += parseFloat(String(importPlanData[i][5] || "").replace(/,/g, '')) || 0;
        if (importPlanData[i][6]) grp.colO_arr.push(importPlanData[i][6]);
        if (importPlanData[i][7]) grp.colP_arr.push(importPlanData[i][7]);
      }
    }

    // ====================================================================
    // 1.5. LẤY DỮ LIỆU DATA TRACKING (Z93)
    // ====================================================================
    let z93Sheet = ss.getSheetByName("Z93_DB");
    if (!z93Sheet) {
      z93Sheet = ss.insertSheet("Z93_DB");
      z93Sheet.appendRow(["UniqueKey", "Số Phiếu (M)", "Số Lệnh (O)", "Mã VT", "SL Đã Xử Lý", "Vị trí Xưởng", "Vị trí Xuất"]);
      z93Sheet.getRange("A1:G1").setFontWeight("bold").setBackground("#9f7aea");
    }
    const z93DataDB = z93Sheet.getDataRange().getDisplayValues();
    let z93Map = {};
    if (z93DataDB.length > 1) {
      for (let i = 1; i < z93DataDB.length; i++) {
        let key = z93DataDB[i][0];
        z93Map[key] = {
          progQty: parseFloat(z93DataDB[i][4].replace(/,/g, '')) || 0,
          colO: z93DataDB[i][5] || "",
          colP: z93DataDB[i][6] || ""
        };
      }
    }

    // ====================================================================
    // 1.6. LẤY DỮ LIỆU DATA TRACKING (KẾ HOẠCH HÀNG VỀ TỪ NCC)
    // ====================================================================
    let incTrackingSheet = ss.getSheetByName("Incoming_DB");
    if (!incTrackingSheet) {
        incTrackingSheet = ss.insertSheet("Incoming_DB");
        incTrackingSheet.appendRow(["UniqueKey", "PO", "IB", "Mã VT", "Batch", "SL Đã Về"]);
        incTrackingSheet.getRange("A1:F1").setFontWeight("bold").setBackground("#10b981");
    }
    const incTrackingData = incTrackingSheet.getDataRange().getValues();
    let incTrackingMap = {};
    if (incTrackingData.length > 1) {
        for (let i = 1; i < incTrackingData.length; i++) {
            incTrackingMap[incTrackingData[i][0]] = parseFloat(incTrackingData[i][5]) || 0;
        }
    }

    // ====================================================================
    // 1.7. LẤY DỮ LIỆU DATA TRACKING (HÀNG ĐIỀU CHUYỂN BLOCKED STOCK)
    // ====================================================================
    let transTrackingSheet = ss.getSheetByName("Transfer_DB");
    if (!transTrackingSheet) {
        transTrackingSheet = ss.insertSheet("Transfer_DB");
        transTrackingSheet.appendRow(["UniqueKey", "Mã VT", "Batch", "SL Đã Nhận"]);
        transTrackingSheet.getRange("A1:D1").setFontWeight("bold").setBackground("#d97706");
    }
    const transTrackingData = transTrackingSheet.getDataRange().getValues();
    let transTrackingMap = {};
    if (transTrackingData.length > 1) {
        for (let i = 1; i < transTrackingData.length; i++) {
            transTrackingMap[transTrackingData[i][0]] = parseFloat(transTrackingData[i][3]) || 0;
        }
    }

    // ====================================================================
    // 2. LẤY NHẬT KÝ, TIẾN ĐỘ CẤP THÉP & KH NHẬP HÀNG (Từ Tab số 1 / Index 0)
    // ====================================================================
    const sheet1 = allSheets[0];
    const lastRow1 = sheet1.getLastRow();
    const lastCol1 = sheet1.getLastColumn();
    const data1 = lastRow1 > 1 ? sheet1.getRange(1, 1, lastRow1, Math.min(13, lastCol1)).getDisplayValues() : [];
    const valuesGI1 = (lastRow1 > 1 && lastCol1 >= 7) ? sheet1.getRange(1, 7, lastRow1, Math.min(3, lastCol1 - 6)).getValues() : [];

    let transData = [];
    let progressArr = []; 
    let importPlanArr = [];

    if (data1.length > 1) {
        let validIndices = [];
        for (let i = 1; i < data1.length; i++) {
            if (data1[i][5] && String(data1[i][5]).trim() !== "") {
                validIndices.push(i);
            }
        }
        
        transData = validIndices.map(i => {
            let r = data1[i];
            let rVal = valuesGI1[i] || [];
            
            let qty = parseFloat(String(rVal[0] || "").replace(/,/g, '')) || 0; 
            
            // --- ĐÃ SỬA: KHẮC PHỤC LỖI HỆ THỐNG ERP XUẤT 1 TẤM THÀNH 1000 ---
            let altQty = parseFloat(String(rVal[2] || "").replace(/,/g, '')) || 0;
            let altUnit = r[9] ? r[9].trim() : "Tấm";
            let altUnitCheck = altUnit.toLowerCase();
            
            if (Math.abs(altQty) >= 1000 && altQty % 1000 === 0 && (altUnitCheck === "tấm" || altUnitCheck === "cây")) {
                altQty = altQty / 1000;
            }
            // -------------------------------------------------------------

            let typeText = r[2] ? r[2].trim().toUpperCase() : "";
            let type = "Nhập";
            if (typeText.includes("XUẤT") || typeText.includes("XUA")) type = "Xuất";
            else if (typeText.includes("ĐIỀU CHUYỂN")) type = "Điều chuyển";

            return {
                date: r[5] ? r[5].trim() : "",               
                project: simplifyProjectName(r[10]), 
                plant: r[10] ? String(r[10]).trim().substring(0, 4) : "", 
                code: r[1] ? r[1].trim() : "",               
                name: r[3] ? r[3].trim() : "",               
                spec: r[4] ? r[4].trim() : "",               
                type: type,            
                qty: qty,                                    
                unit: r[7] ? r[7].trim() : "KG",             
                altQty: altQty,                              
                altUnit: altUnit
            };
        });

        let progressMap = {};
        let importMap = {};

        validIndices.forEach(i => {
            let r = data1[i];
            let rVal = valuesGI1[i] || [];

            let colL = r[11] ? String(r[11]).trim() : "";
            let colM = r[12] ? String(r[12]).trim() : "";
            let isHeader = colL.toLowerCase().includes("material") || colL.toLowerCase().includes("phiếu");
            
            if (isHeader || (colL === "" && colM === "")) return; 

            let code = r[1] ? String(r[1]).trim() : "";
            let spec = r[4] ? String(r[4]).trim() : ""; 
            let typeText = r[2] ? r[2].trim().toUpperCase() : "";
            
            let originalQtyKG = parseFloat(String(rVal[0] || "").replace(/,/g, '')) || 0;
            
            // --- ĐÃ SỬA: KHẮC PHỤC LỖI HỆ THỐNG ERP XUẤT 1 TẤM THÀNH 1000 ---
            let originalQty = parseFloat(String(rVal[2] || "").replace(/,/g, '')) || 0;
            let unitCheck = r[9] ? String(r[9]).trim().toLowerCase() : "tấm";
            
            if (Math.abs(originalQty) >= 1000 && originalQty % 1000 === 0 && (unitCheck === "tấm" || unitCheck === "cây")) {
                originalQty = originalQty / 1000;
            }
            // -------------------------------------------------------------
            
            if (originalQty === 0 && originalQtyKG === 0) return;

            let qty = Math.abs(originalQty); 
            let qtyKG = Math.abs(originalQtyKG);
            
            let safeSpec = spec.replace(/[^a-zA-Z0-9]/g, '_');
            let uniqueKey = colL + "_" + colM + "_" + code + "_" + safeSpec;
            
            // ĐÃ SỬA: Lọc bỏ chữ "XUẤT XỨ" để tránh bị nhận nhầm thành lệnh Xuất kho
          let cleanTypeText = typeText.replace("XUẤT XỨ", "").trim();
          
          // ĐÃ SỬA: ƯU TIÊN SỐ 1 - Kiểm tra dấu Âm/Dương của số lượng.
            // Theo nghiệp vụ: Số Dương (+) là hàng đang về kho mình (Nhập). Số Âm (-) là hàng xuất đi (Xuất)
            let isNhap = false;
            
            if (originalQty > 0 || originalQtyKG > 0) {
                isNhap = true;
            } else if (originalQty < 0 || originalQtyKG < 0) {
                isNhap = false;
            } else {
                // Ưu tiên 2: Nếu số lượng bằng 0, mới phải dùng chữ để phân tích
                let cleanTypeText = typeText.replace("XUẤT XỨ", "").trim();
                
                if (cleanTypeText.includes("NHẬP") || cleanTypeText.includes("NHA") || cleanTypeText.includes("ĐIỀU CHUYỂN") || cleanTypeText.includes("CHUYỂN BATCH")) {
                    isNhap = true;
                } else if (cleanTypeText.includes("XUẤT") || cleanTypeText.includes("XUA")) {
                    isNhap = false;
                } else {
                    isNhap = true; // Mặc định an toàn
                }
            }

            let itemData = {
                uniqueKey: uniqueKey, 
                category: r[0] ? String(r[0]).trim() : "", 
                date: r[5] ? r[5].trim() : "",
                code: code, 
                name: r[3] ? r[3].trim() : "", 
                spec: spec, 
                qty: qty,       
                qtyKG: qtyKG,   
                hsqd: 0, 
                unit: r[9] ? r[9].trim() : (r[7] ? r[7].trim() : "KG"),
                altUnit: r[9] ? r[9].trim() : "Tấm",
                colL: colL, 
                colM: colM,
                project: simplifyProjectName(r[10]),
                plant: r[10] ? String(r[10]).trim().substring(0, 4) : "", 
                transType: isNhap ? "NHAP" : "XUAT"
            };

            if (isNhap) {
                if (!importMap[uniqueKey]) importMap[uniqueKey] = itemData;
                else { importMap[uniqueKey].qty += qty; importMap[uniqueKey].qtyKG += qtyKG; }
            } else {
                if (!progressMap[uniqueKey]) progressMap[uniqueKey] = itemData;
                else { progressMap[uniqueKey].qty += qty; progressMap[uniqueKey].qtyKG += qtyKG; }
            }
        });

        // SAU KHI GỘP XONG, ĐỌC DỮ LIỆU TỪ DATABASE TIẾN ĐỘ VÀ VÉT SẠCH CÁC MÃ _DUP CŨ
        Object.values(importMap).forEach(item => {
            item.hsqd = (item.qty > 0) ? (item.qtyKG / item.qty) : 0; 
            
            let grp = importPlanGrouped[item.uniqueKey];
            if (grp) {
                item.progQty = grp.progQty;
                item.colO = grp.colO_arr.filter(Boolean).join(" | "); 
                item.colP = grp.colP_arr.filter(Boolean).join(" | "); 
            } else {
                item.progQty = 0;
                item.colO = "";
                item.colP = "";
            }
            importPlanArr.push(item);
        });

        Object.values(progressMap).forEach(item => {
            item.hsqd = (item.qty > 0) ? (item.qtyKG / item.qty) : 0; 
            
            let grp = trackingGrouped[item.uniqueKey];
            if (grp) {
                item.progQty = Math.round(grp.progQty * 1000) / 1000;
                item.colO = grp.colO_arr.filter(Boolean).join(" | "); 
                item.colP = grp.colP_arr.filter(Boolean).join(" | "); 
                item.lastUpdated = grp.lastUpdated; 
                item.manualQty = grp.manualQty; 
                item.historyLogs = grp.historyLogs; 
            } else {
                item.progQty = 0;
                item.colO = "";
                item.colP = "";
                item.lastUpdated = "";
                item.manualQty = null;
                item.historyLogs = [];
            }
            progressArr.push(item);
        });
    }

    // ====================================================================
    // 3. LẤY DỮ LIỆU ĐIỀU CHUYỂN Z93 (Sheet gid = 1908215423)
    // ====================================================================
    let z93Arr = [];
    let z93RawSheet = sheetByGid[1908215423] || null;

    if (z93RawSheet) {
      const zLastRow = z93RawSheet.getLastRow();
      const zLastCol = z93RawSheet.getLastColumn();
      const z93RawData = zLastRow > 1 ? z93RawSheet.getRange(1, 1, zLastRow, Math.min(29, zLastCol)).getDisplayValues() : [];
      if (z93RawData.length > 1) {
        z93RawData.shift(); 
        
        let seenRows = new Set(); 

        z93RawData.forEach((r, i) => {
          let isHeader = String(r[12] || "").toLowerCase().includes("material") || String(r[12] || "").toLowerCase().includes("phiếu");
          if (isHeader) return;

          let colM_Z93 = r[12] ? String(r[12]).trim() : "";  
          let colO_Z93 = r[14] ? String(r[14]).trim() : "";  
          
          if (colM_Z93 !== "" || colO_Z93 !== "") { 
              let code = r[1] ? String(r[1]).trim() : "";                       
              let name = r[4] ? String(r[4]).trim() : (r[3] ? r[3].trim() : ""); 
              let spec = r[5] ? String(r[5]).trim() : "";                       
              
              let qtyRaw = String(r[17] || r[6] || "").replace(/,/g, ''); 
              let qty = parseFloat(qtyRaw) || 0;
              let altQtyRaw = String(r[22] || r[8] || "").replace(/,/g, '');
              let altQty = parseFloat(altQtyRaw) || 0;
              
              let unit = r[18] ? String(r[18]).trim() : "KG";
              let altUnit = r[26] ? String(r[26]).trim() : "Tấm";
              let dateVal = r[16] ? String(r[16]).trim() : (r[3] ? String(r[3]).trim() : (r[5] ? String(r[5]).trim() : ""));
              
              // TRUYỀN THÊM TRUE VÀO ĐÂY ĐỂ BÁO LÀ KHÔNG GỘP DỰ ÁN CHO Z93
              let projVal = simplifyProjectName(r[28] || r[10] || "", true);
              let sign = qty > 0 ? "POS" : "NEG";
              
              let safeSpecZ93 = spec.replace(/[^a-zA-Z0-9]/g, '_');
              let uniqueKeyZ93 = "Z93_" + colM_Z93 + "_" + colO_Z93 + "_" + code + "_" + safeSpecZ93 + "_" + sign;
              
              if (seenRows.has(uniqueKeyZ93)) {
                  return; 
              }
              seenRows.add(uniqueKeyZ93); 

              let trackedRecord = z93Map[uniqueKeyZ93] || { progQty: 0, colO: "", colP: "" };
              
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
        });
      }
    }

    // ====================================================================
    // 4. LẤY DỮ LIỆU TỒN KHO & HÀNG ĐIỀU CHUYỂN (Tab số 2 / Index 1)
    // ====================================================================
    const sheet2 = allSheets[1]; 
    const isSheet2Master = sheet2 && sheet2.getSheetId() == 1647974832;
    const s2LastRow = sheet2 ? sheet2.getLastRow() : 0;
    const s2LastCol = sheet2 ? sheet2.getLastColumn() : 0;
    const data2 = s2LastRow > 1 ? sheet2.getRange(1, 1, s2LastRow, Math.min(12, s2LastCol)).getDisplayValues() : [];
    
    let invData = [];
    let transferArr = []; 
    let masterItemsArr = [];
    
    if (data2.length > 1) {
      data2.shift(); 
      let validInv = data2.filter(r => r[1] && r[1].trim() !== "");
      
      validInv.forEach(r => {
        let category = r[0] ? r[0].trim() : "";
        let code = r[1] ? r[1].trim() : "";
        let rawName = r[2] ? r[2].trim() : "";
        let name = rawName;
        let batch = r[3] ? r[3].trim() : "";
        
        let qtyRaw = String(r[5] || "").replace(/,/g, ''); 
        let qty = parseFloat(qtyRaw) || 0;
        
        let blockQtyRaw = String(r[4] || "").replace(/,/g, ''); 
        let blockQty = parseFloat(blockQtyRaw) || 0;
        
        let altQtyRaw = String(r[7] || "").replace(/,/g, ''); 
        let altQty = parseFloat(altQtyRaw) || 0;

        let altUnit = r[8] ? r[8].trim() : "Tấm";
        let project = simplifyProjectName(r[9]);
        let plant = r[10] ? String(r[10]).trim() : ""; // Cột K: Nhà máy (Plant)
        let sloc = r[11] ? String(r[11]).trim() : "";  // Cột L: Kho (Sloc)

        if (isSheet2Master) {
          masterItemsArr.push({
            code: code,
            name: rawName,
            batch: batch,
            project: project
          });
        }

        // Nếu Cột K là 1009 (hoặc bắt đầu bằng 1009-) và Cột L là 3705 -> thêm K.gửi vào tên
        let plantCode = plant.substring(0, 4);
        if (plantCode.endsWith("09") && sloc === "3705" && !name.toLowerCase().includes("k.gửi")) {
          name = name + " (K.gửi)";
        }

        invData.push({
          category: category, code: code,        
          name: name, batch: batch,       
          qty: qty, unit: "KG", altQty: altQty,                       
          altUnit: altUnit, project: project, plant: plant
        });

        if (blockQty > 0) {
            let totalWeight = blockQty + qty; 
            let blockAltQty = 0;
            if (totalWeight > 0 && altQty > 0) {
                let heSo = totalWeight / altQty; 
                blockAltQty = blockQty / heSo;   
                blockAltQty = Math.round(blockAltQty * 100) / 100; 
            }

            let safeBatch = batch.replace(/[^a-zA-Z0-9]/g, '_');
            let uniqueKeyTrans = "TRANS_" + code + "_" + safeBatch + "_" + project.replace(/[\s\W]/g, "");
            let rcvQty = transTrackingMap[uniqueKeyTrans] || 0;
            
            transferArr.push({
                uniqueKey: uniqueKeyTrans, code: code, name: name, batch: batch,
                qty: blockAltQty, rcvQty: rcvQty, unit: altUnit,    
                altQty: blockQty, altUnit: altUnit, project: project
            });
        }
      });
    }

    // ====================================================================
    // 5. LẤY DỮ LIỆU KẾ HOẠCH HÀNG VỀ (Sheet gid = 1287302162)
    // ====================================================================
    let incomingArr = [];
    let incomingRawSheet = sheetByGid[1287302162] || null;
    
    if (incomingRawSheet) {
      const incLastRow = incomingRawSheet.getLastRow();
      const incLastCol = incomingRawSheet.getLastColumn();
      const incomingRawData = incLastRow > 1 ? incomingRawSheet.getRange(1, 1, incLastRow, Math.min(17, incLastCol)).getDisplayValues() : [];
      if (incomingRawData.length > 1) {
        incomingRawData.shift(); 
        
        let incMap = {}; // Khởi tạo Object để gộp các dòng trùng lặp
        
        incomingRawData.forEach(r => {
          let dateVal = r[0] ? String(r[0]).trim() : "";     
          let ib = r[1] ? String(r[1]).trim() : "";          
          let code = r[6] ? String(r[6]).trim() : "";        
          let batch = r[10] ? String(r[10]).trim() : "";     
          let po = r[16] ? String(r[16]).trim() : "";        
          
          if (!dateVal && !code && !po) return; 
          let safeBatch = batch.replace(/[^a-zA-Z0-9]/g, '_');
          let uniqueKeyInc = ib + "_" + code + "_" + safeBatch + "_" + po;
          let qtyRaw = String(r[8] || "0").replace(/,/g, ''); 
          let qty = parseFloat(qtyRaw) || 0;
          
          // NẾU CHƯA CÓ TRONG MAP -> TẠO MỚI
          if (!incMap[uniqueKeyInc]) {
            incMap[uniqueKeyInc] = {
              uniqueKey: uniqueKeyInc, 
              date: dateVal, 
              ib: ib, 
              supplier: r[2] ? String(r[2]).trim() : "",       
              receiver: r[4] ? String(r[4]).trim() : "", 
              code: code, 
              name: r[7] ? String(r[7]).trim() : "",          
              qty: 0, // Set bằng 0 trước, sẽ cộng dồn bên dưới
              rcvQty: incTrackingMap[uniqueKeyInc] || 0, // Số lượng đã về chỉ query 1 lần
              unit: r[9] ? String(r[9]).trim() : "KG",        
              batch: batch, 
              po: po, 
              project: simplifyProjectName(r[15])              
            };
          }
          
          // CỘNG DỒN SỐ LƯỢNG YÊU CẦU NẾU TRÙNG KEY
          incMap[uniqueKeyInc].qty += qty;
        });
        
        // Chuyển dữ liệu từ Object Map về lại dạng Array để gửi xuống giao diện
        incomingArr = Object.values(incMap);
      }
    }

    // ====================================================================
    // 6. LẤY DỮ LIỆU TỒN KHO THỰC TẾ (Sheet gid = 1298257232)
    // ====================================================================
    let actualInvArr = [];
    let actualInvSheet = sheetByGid[1298257232] || null;
    
    if (actualInvSheet) {
      const actLastRow = actualInvSheet.getLastRow();
      const actLastCol = actualInvSheet.getLastColumn();
      // SỬA LỖI: Dùng getValues() để lấy định dạng số nguyên bản gốc (400) thay vì getDisplayValues() ("400,00")
      const actualInvData = actLastRow > 1 ? actualInvSheet.getRange(1, 1, actLastRow, Math.min(6, actLastCol)).getValues() : [];
      if (actualInvData.length > 1) {
        actualInvData.shift(); // Bỏ header
        actualInvData.forEach(r => {
          let location = r[0] ? String(r[0]).trim() : "";
          if (!location) return; 
          
          // Lấy trực tiếp giá trị số, không cần replace dấu phẩy nữa
          let qty = parseFloat(r[5]) || 0; 
          
          actualInvArr.push({
            location: location, 
            code: r[1] ? String(r[1]).trim() : "", 
            name: r[2] ? String(r[2]).trim() : "",
            project: simplifyProjectName(r[3]), 
            batch: r[4] ? String(r[4]).trim() : "", 
            qty: qty
          });
        });
      }
    }

    // ====================================================================
    // 7. LẤY DANH MỤC VẬT TƯ (MASTER ITEMS) TỪ GID 1647974832
    // ====================================================================
    if (!isSheet2Master) {
      let masterSheet = sheetByGid[1647974832] || null;
      if (masterSheet) {
        const mLastRow = masterSheet.getLastRow();
        const mLastCol = masterSheet.getLastColumn();
        const masterData = mLastRow > 1 ? masterSheet.getRange(1, 1, mLastRow, Math.min(10, mLastCol)).getDisplayValues() : [];
        if (masterData.length > 1) {
          for (let i = 1; i < masterData.length; i++) {
            let r = masterData[i];
            let code = r[1] ? String(r[1]).trim() : ""; 
            if (!code) continue;
            
            masterItemsArr.push({
              code: code,
              name: r[2] ? String(r[2]).trim() : "", 
              batch: r[3] ? String(r[3]).trim() : "", 
              project: simplifyProjectName(r[9] ? String(r[9]) : "") 
            });
          }
        }
      }
    }

    // Gửi toàn bộ data xuống Frontend
    const result = { 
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
    setCachedSteelData_(result);
    return result;
    
  } catch (e) {
    throw new Error("Lỗi kết nối trang tính: " + e.message);
  }
}

// ====================================================================
// HÀM LƯU TIẾN ĐỘ CẤP THÉP & KHẤU TRỪ TỒN KHO (TỰ ĐỘNG THÊM CỘT LỊCH SỬ TỪ CỘT K)
// ====================================================================
function saveProgressToSheet(updates) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000); 
    if (!updates || !Array.isArray(updates)) return "Dữ liệu gửi lên rỗng hoặc sai định dạng!";
    
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const trackingSheet = ss.getSheetByName("TienDo_DB");
    if (!trackingSheet) return "Không tìm thấy Sheet TienDo_DB!";
    
    const actualInvSheet = getSheetById(ss, 1298257232);

    // 1. Tải toàn bộ bảng TienDo_DB lên bộ nhớ
    let trackingData = trackingSheet.getDataRange().getValues();
    let rowMap = {}; 
    let oldAllocations = {}; 
    
    if (trackingData.length > 1) {
        for (let i = 1; i < trackingData.length; i++) {
            rowMap[trackingData[i][0]] = i; // Lưu theo index mảng (0-based)
            oldAllocations[trackingData[i][0]] = String(trackingData[i][7] || "");
        }
    }

    // Đảm bảo mảng có tối thiểu 10 cột (Đến cột J)
    let maxCols = trackingData[0].length;
    if (maxCols < 10) maxCols = 10;

    let invData = [];
    let colFValues = [];
    if (actualInvSheet) {
      invData = actualInvSheet.getDataRange().getValues();
      if (invData.length > 0) {
        colFValues = actualInvSheet.getRange(1, 6, invData.length, 1).getValues();
      }
    }

    function parseAlloc(str) {
      let res = {};
      if (!str) return res;
      str.split(',').forEach(p => {
        let match = p.match(/(.+?)\s*\(\s*(\d+(?:\.\d+)?)\s*\)/);
        if (match) { res[match[1].trim()] = (res[match[1].trim()] || 0) + parseFloat(match[2]); }
      });
      return res;
    }

    const timestamp = Utilities.formatDate(new Date(), "GMT+7", "dd/MM/yyyy HH:mm");
    let invModified = false;

    // 2. Cập nhật dữ liệu vào mảng
    updates.forEach(u => {
      let rIdx = rowMap[u.uniqueKey];
      
      // Xử lý tồn kho
      let oldMap = parseAlloc(oldAllocations[u.uniqueKey] || "");
      let newMap = parseAlloc(u.colP || "");
      if (actualInvSheet && invData.length > 0) {
        let allLocs = new Set([...Object.keys(oldMap), ...Object.keys(newMap)]);
        allLocs.forEach(loc => {
          let diff = (newMap[loc] || 0) - (oldMap[loc] || 0);
          if (diff !== 0) {
            for (let r = 1; r < invData.length; r++) {
              if (String(invData[r][0] || "").trim() === loc && String(invData[r][1] || "").trim() === String(u.code).trim()) {
                colFValues[r][0] = (parseFloat(colFValues[r][0]) || 0) - diff;
                invModified = true;
                break;
              }
            }
          }
        });
      }

      // Xử lý Tiến độ & Lịch sử
      if (rIdx !== undefined) {
        // Cập nhật dòng đã có
        trackingData[rIdx][5] = u.progQty;
        trackingData[rIdx][6] = u.colO;
        trackingData[rIdx][7] = u.colP;
        trackingData[rIdx][8] = timestamp;
        trackingData[rIdx][9] = u.manualQty || "";

        // Chèn lịch sử cấp mới vào Cột K trở đi
        if (u.historyLog) {
            let placed = false;
            for (let c = 10; c < trackingData[rIdx].length; c++) {
                if (String(trackingData[rIdx][c]).trim() === "") {
                    trackingData[rIdx][c] = u.historyLog;
                    placed = true;
                    break;
                }
            }
            if (!placed) { // Nếu hết cột trống thì nối thêm cột mới vào mảng
                trackingData[rIdx].push(u.historyLog);
                if (trackingData[rIdx].length > maxCols) maxCols = trackingData[rIdx].length;
            }
        }
      } else {
        // Tạo dòng mới
        let newRow = [u.uniqueKey, u.colL, u.colM, u.code, u.spec, u.progQty, u.colO, u.colP, timestamp, u.manualQty || ""];
        if (u.historyLog) newRow.push(u.historyLog); // Cột thứ 11 (K)
        trackingData.push(newRow);
        if (newRow.length > maxCols) maxCols = newRow.length;
      }
    });

    // 3. Chuẩn hóa mảng: Làm cho tất cả các dòng có độ dài bằng nhau (bằng maxCols)
    trackingData[0][8] = "Lần cấp gần nhất";
    trackingData[0][9] = "SL Quy đổi";
    for (let c = 10; c < maxCols; c++) {
        if (!trackingData[0][c]) trackingData[0][c] = "Lần " + (c - 9); // Đánh tên Header tự động: Lần 1, Lần 2...
    }
    trackingData.forEach(row => {
        while (row.length < maxCols) row.push("");
    });

    // 4. Ghi đè toàn bộ mảng xuống Sheet 1 lần duy nhất
    trackingSheet.getRange(1, 1, trackingData.length, maxCols).setValues(trackingData);
    
    // Ghi Tồn kho
    if (actualInvSheet && invModified) {
      actualInvSheet.getRange(1, 6, colFValues.length, 1).setValues(colFValues);
    }

    clearSteelDataCache_();
    return "SUCCESS";
  } catch(e) {
    return "Lỗi Apps Script: " + e.message; 
  } finally {
    lock.releaseLock();
  }
}

// ====================================================================
// HÀM LƯU TIẾN ĐỘ NHẬP HÀNG VÀ TỰ ĐỘNG CỘNG TỒN KHO THỰC TẾ
// ====================================================================
function saveImportPlanToSheet(updates) {
  try {
    if (!updates || !Array.isArray(updates)) return "Dữ liệu gửi lên rỗng hoặc sai định dạng!";
    
    const ss = SpreadsheetApp.openById("17qHm5WkscBofYR3y0k1lqn-NK-7GYO3y_gBMD-wrEwc");
    const trackingSheet = ss.getSheetByName("TienDoNhap_DB");
    if (!trackingSheet) return "Không tìm thấy Sheet TienDoNhap_DB!";

    // Tìm sheet Tồn Kho Thực Tế
    let actualInvSheet = null;
    const sheets = ss.getSheets();
    for (let i = 0; i < sheets.length; i++) {
      if (sheets[i].getSheetId() == 1298257232) {
        actualInvSheet = sheets[i];
        break;
      }
    }

    const data = trackingSheet.getDataRange().getValues();
    let rowMap = {};
    let oldAllocations = {}; 
    if (data.length > 1) {
      for (let i = 1; i < data.length; i++) {
        rowMap[data[i][0]] = i + 1;
        oldAllocations[data[i][0]] = String(data[i][6] || ""); // Cột G (index 6) là Vị trí Kho
      }
    }

    let invData = [];
    if (actualInvSheet) {
      invData = actualInvSheet.getDataRange().getValues();
    }

    function parseAlloc(str) {
      let res = {};
      if (!str) return res;
      let parts = str.split(',');
      parts.forEach(p => {
        let match = p.match(/(.+?)\s*\(\s*(\d+(?:\.\d+)?)\s*\)/);
        if (match) {
          let loc = match[1].trim();
          let q = parseFloat(match[2]);
          if (!res[loc]) res[loc] = 0;
          res[loc] += q;
        }
      });
      return res;
    }

    let invUpdates = {}; 
    let newInvRows = []; // Dành cho các vị trí mới tinh chưa có trong kho

    updates.forEach(u => {
      let targetRow = rowMap[u.uniqueKey];
      let oldStr = oldAllocations[u.uniqueKey] || "";
      let newStr = u.colO || "";

      let oldMap = parseAlloc(oldStr);
      let newMap = parseAlloc(newStr);

      // A. Lưu vào Sheet TienDoNhap_DB
      if (targetRow) {
        trackingSheet.getRange(targetRow, 6, 1, 3).setValues([[u.progQty, u.colO, u.colP]]);
      } else {
        trackingSheet.appendRow([u.uniqueKey, u.colL, u.colM, u.code, u.spec, u.progQty, u.colO, u.colP]);
      }

      // B. Tính chênh lệch và CỘNG VÀO Tồn Kho Thực Tế
      if (actualInvSheet) {
        let allLocs = new Set([...Object.keys(oldMap), ...Object.keys(newMap)]);
        
        allLocs.forEach(loc => {
          let oldQ = oldMap[loc] || 0;
          let newQ = newMap[loc] || 0;
          let diff = newQ - oldQ; 
          
          if (diff !== 0) {
            let foundExisting = false;
            
            // Tìm trong kho xem đã có Vị trí + Mã này chưa
            for (let r = 1; r < invData.length; r++) {
              let invLoc = String(invData[r][0] || "").trim();
              let invCode = String(invData[r][1] || "").trim();
              
              if (invLoc === loc && invCode === String(u.code).trim()) {
                let currentInvQty = parseFloat(invData[r][5]) || 0; 
                invData[r][5] = currentInvQty + diff; // CỘNG THÊM
                invUpdates[r + 1] = invData[r][5]; 
                foundExisting = true;
                break;
              }
            }

            // NẾU LÀ VỊ TRÍ MỚI TINH (Chưa có trong kho) -> Tạo dòng mới
            if (!foundExisting && diff > 0) {
              // Các cột: Vị trí (A), Mã VT (B), Tên (C), Dự án (D), Batch (E), Số lượng (F)
              newInvRows.push([loc, u.code, u.name, u.project, u.spec, diff]);
            }
          }
        });
      }
    });

    // 3. Ghi các thay đổi xuống Sheet Tồn Kho Thực Tế
    if (actualInvSheet) {
      // 3.1 Cập nhật số lượng cho các vị trí đã có
      if (Object.keys(invUpdates).length > 0) {
        for (let rowIndex in invUpdates) {
          actualInvSheet.getRange(parseInt(rowIndex), 6).setValue(invUpdates[rowIndex]);
        }
      }
      
      // 3.2 CHÈN THÊM DÒNG cho các vị trí mới
      if (newInvRows.length > 0) {
        let lastRow = actualInvSheet.getLastRow();
        actualInvSheet.getRange(lastRow + 1, 1, newInvRows.length, 6).setValues(newInvRows);
      }
    }

    clearSteelDataCache_();
    return "SUCCESS";
  } catch(e) {
    return "Lỗi Apps Script: " + e.message; 
  }
}

// ====================================================================
// HÀM LƯU TIẾN ĐỘ KẾ HOẠCH HÀNG VỀ TỪ NHÀ CUNG CẤP (INCOMING)
// ====================================================================
function saveIncomingToSheet(updates) {
  try {
    if (!updates || !Array.isArray(updates)) return "Dữ liệu gửi lên rỗng hoặc sai định dạng!";
    
    const ss = SpreadsheetApp.openById("17qHm5WkscBofYR3y0k1lqn-NK-7GYO3y_gBMD-wrEwc");
    const trackingSheet = ss.getSheetByName("Incoming_DB");
    if (!trackingSheet) return "Không tìm thấy Sheet Incoming_DB!";

    const data = trackingSheet.getDataRange().getValues();
    let rowMap = {};
    if (data.length > 1) {
      for (let i = 1; i < data.length; i++) {
        rowMap[data[i][0]] = i + 1;
      }
    }
    
    updates.forEach(u => {
      let targetRow = rowMap[u.uniqueKey];
      if (targetRow) {
        trackingSheet.getRange(targetRow, 6).setValue(u.rcvQty);
      } else {
        trackingSheet.appendRow([u.uniqueKey, u.po, u.ib, u.code, u.batch, u.rcvQty]);
      }
    });
    
    clearSteelDataCache_();
    return "SUCCESS";
  } catch(e) {
    return "Lỗi Apps Script: " + e.message; 
  }
}

// ====================================================================
// HÀM LƯU TIẾN ĐỘ HÀNG ĐIỀU CHUYỂN (TRANSFER - BLOCKED STOCK)
// ====================================================================
function saveTransferToSheet(updates) {
  try {
    if (!updates || !Array.isArray(updates)) return "Dữ liệu gửi lên rỗng hoặc sai định dạng!";
    
    const ss = SpreadsheetApp.openById("17qHm5WkscBofYR3y0k1lqn-NK-7GYO3y_gBMD-wrEwc");
    const trackingSheet = ss.getSheetByName("Transfer_DB");
    if (!trackingSheet) return "Không tìm thấy Sheet Transfer_DB!";

    const data = trackingSheet.getDataRange().getValues();
    let rowMap = {};
    if (data.length > 1) {
      for (let i = 1; i < data.length; i++) {
        rowMap[data[i][0]] = i + 1;
      }
    }
    
    updates.forEach(u => {
      let targetRow = rowMap[u.uniqueKey];
      if (targetRow) {
        trackingSheet.getRange(targetRow, 4).setValue(u.rcvQty);
      } else {
        trackingSheet.appendRow([u.uniqueKey, u.code, u.batch, u.rcvQty]);
      }
    });
    
    clearSteelDataCache_();
    return "SUCCESS";
  } catch(e) {
    return "Lỗi Apps Script: " + e.message; 
  }
}

// ====================================================================
// HÀM LƯU TIẾN ĐỘ Z93
// ====================================================================
function saveZ93ToSheet(updates) {
  try {
    const ss = SpreadsheetApp.openById("17qHm5WkscBofYR3y0k1lqn-NK-7GYO3y_gBMD-wrEwc");
    const trackingSheet = ss.getSheetByName("Z93_DB");
    if (!trackingSheet) return "Lỗi: Không tìm thấy Sheet Z93_DB";

    const data = trackingSheet.getDataRange().getValues();
    let rowMap = {};
    if (data.length > 1) {
      for (let i = 1; i < data.length; i++) {
        rowMap[data[i][0]] = i + 1;
      }
    }
    
    updates.forEach(u => {
      let targetRow = rowMap[u.uniqueKey];
      if (targetRow) {
        trackingSheet.getRange(targetRow, 5, 1, 3).setValues([[u.progQty, u.colO_val, u.colP_val]]);
      } else {
        trackingSheet.appendRow([u.uniqueKey, u.colL, u.colN, u.code, u.progQty, u.colO_val, u.colP_val]);
      }
    });
    
    clearSteelDataCache_();
    return "SUCCESS";
  } catch(e) {
    throw new Error(e.message);
  }
}

/**
 * Nhận mảng 2 chiều từ giao diện, xóa trắng sheet đích và ghi đè dữ liệu mới.
 * Dùng để xem tạm hoặc copy.
 */
function exportToTempSheet(spreadsheetId, data2D) {
  try {
    // Mở file Spreadsheet đích bằng ID
    var ss = SpreadsheetApp.openById(spreadsheetId);
    
    // Chọn Sheet đầu tiên (hoặc đổi tên nếu muốn, vd: ss.getSheetByName('Trang tính 1'))
    var sheet = ss.getSheets()[0];
    
    // Xóa toàn bộ nội dung và định dạng cũ (Bản chất "không lưu lại" ở đây là ghi đè mới hoàn toàn)
    sheet.clear();
    
    // Viết dữ liệu mới vào
    if (data2D && data2D.length > 0) {
      sheet.getRange(1, 1, data2D.length, data2D[0].length).setValues(data2D);
      
      // Trang trí lại dòng tiêu đề cho đẹp dễ nhìn
      sheet.getRange(1, 1, 1, data2D[0].length)
           .setFontWeight("bold")
           .setBackground("#1a365d")
           .setFontColor("white")
           .setHorizontalAlignment("center");
           
      // Tự động căn chỉnh độ rộng cột
      sheet.autoResizeColumns(1, data2D[0].length);
    }
    
    return "SUCCESS";
  } catch (e) {
    throw new Error(e.toString());
  }
}
