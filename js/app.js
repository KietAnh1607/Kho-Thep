    Chart.register(ChartDataLabels);

    let rawTransData = []; let currentData = [];
    let rawInvData = []; let currentInvData = []; 
    let rawTransDetailData = []; 
    let charts = {};
    
    let selectedInvKeys = new Set();
    let selectedTransKeys = new Set();
    
    let selectedInvThick = new Set();
    let selectedTransThick = new Set();
    
    let invModalInstance; let transModalInstance;
    let currentTransType = 'NHAP'; 
    let currentTransDetailData = [];
    let currentTableData = [];
    
    let rawProgressData = []; 
    let rawZ93Data = []; 
    let rawIncomingData = [];
    let rawTransferData = [];
    let masterItemsData = [];
    let currentTotals = { in: 0, out: 0, ton: 0 };
    let isUserAuthenticated = false;
    let pendingSaveAction = null; 
    let currentZ93Project = null;

    // BIẾN VÀ HÀM LỌC TỔNG QUAN / THÉP TẤM / THÉP HÌNH
    let globalSteelType = 'ALL';

    function changeSteelType(type) {
        globalSteelType = type;
        
        // Cập nhật thẻ tiêu đề
        let typeName = globalSteelType === 'TAM' ? "THÉP TẤM" : (globalSteelType === 'HINH' ? "THÉP HÌNH" : "TỔNG QUAN");
        let mainTitle = document.querySelector('.main-header h2');
        if (mainTitle) {
            if (globalSteelType === 'ALL') {
                mainTitle.innerHTML = `<i class="fa-solid fa-layer-group me-2"></i> BÁO CÁO NHẬP XUẤT & TỒN KHO THÉP (TỔNG QUAN)`;
            } else {
                mainTitle.innerHTML = `<i class="fa-solid fa-layer-group me-2"></i> BÁO CÁO NHẬP XUẤT & TỒN KHO (${typeName})`;
            }
        }
        
        // Gọi lệnh lọc lại toàn bộ dữ liệu
        filterData();
        if (document.getElementById('progressArea').style.display !== 'none') showProgressGrid();
        if (document.getElementById('z93Area').style.display !== 'none') showZ93Grid();
        if (document.getElementById('incomingArea').style.display !== 'none') showIncomingGrid();
        if (document.getElementById('transferArea').style.display !== 'none') showTransferGrid();
        if (document.getElementById('overAllocatedArea').style.display !== 'none') renderOverAllocatedTable();
    }

    // Nhận diện mã ZMM07 (category) hoặc tên
    function isMatchSteelType(item) {
        if (globalSteelType === 'ALL') return true;
        let cat = (item.category || item.zmm07 || "").toLowerCase();
        let name = (item.name || "").toLowerCase();
        
        if (globalSteelType === 'TAM') {
            return cat.includes('10000') || cat.includes('tấm') || name.includes('tấm') || name.includes('plate');
        } 
        if (globalSteelType === 'HINH') {
            return cat.includes('1001') || 
                   cat.includes('hình') || cat.includes('tổ hợp') || 
                   name.includes('hình') || name.includes('hộp') || 
                   name.includes('đặc') || name.includes('ống') || 
                   name.includes('ray') || name.includes('tổ hợp') ||
                   name.includes('i/h') || name.includes('l/v') || name.includes('u/c') || name.includes('rail');
        }
        return true;
    }

    const MOCK_DATA = {
        transactions: [
            { date: '2024-05-01', code: 'T001', name: 'Thép tấm 10mm', spec: '10x1500x6000', qty: 50000, type: 'NHẬP KHO', unit: 'KG', altQty: 100, altUnit: 'Tấm', project: 'Dự án Alpha' },
            { date: '2024-05-10', code: 'T001', name: 'Thép tấm 10mm', spec: '10x1500x6000', qty: -15000, type: 'XUẤT SẢN XUẤT', unit: 'KG', altQty: -30, altUnit: 'Tấm', project: 'Dự án Alpha' },
            { date: '2024-05-12', code: 'H001', name: 'Thép hình H300x300', spec: '12000mm', qty: 24000, type: 'NHẬP KHO', unit: 'KG', altQty: 20, altUnit: 'Cây', project: 'Dự án Alpha' },
            { date: '2024-05-15', code: 'H001', name: 'Thép hình H300x300', spec: '12000mm', qty: -6000, type: 'XUẤT SẢN XUẤT', unit: 'KG', altQty: -5, altUnit: 'Cây', project: 'Dự án Alpha' }
        ],
        inventory: [
            { category: 'Thép Tấm', code: 'T001', name: 'Thép tấm 10mm', batch: 'B01', qty: 35000, unit: 'KG', altQty: 70, altUnit: 'Tấm', project: 'Dự án Alpha' },
            { category: 'Thép Hình', code: 'H001', name: 'Thép hình H300x300', batch: 'B02', qty: 18000, unit: 'KG', altQty: 15, altUnit: 'Cây', project: 'Dự án Alpha' }
        ],
        masterItems: [
            { code: '10000138', name: 'Thép tấm 30mm A572 Gr 50', batch: '2X12CN', project: 'DG TN QUÃNG TRƯỜNG TTTP' },
            { code: '10000224', name: 'Thép tấm 5mm Q355B', batch: '2X12CN', project: 'DG TN APEC S2 KẾT CẤU' },
            { code: '10000087', name: 'Thép tấm 20mm Q355B', batch: '2X12CN', project: 'DG TN CẦU ĐI BỘ SÔNG SÀI GÒN' },
            { code: 'T001', name: 'Thép tấm 10mm', batch: 'B01', project: 'Dự án Alpha' }
        ],
        progress: [
            { uniqueKey: '5000032931_0_10000232', colL: '5000032931', colM: '0', code: '10000232', date: '8/10/2026', name: 'Thép tấm 60mm Q355B', spec: '2X12CN', qty: 33912.00, progQty: 10000, unit: 'KG', colO: '', colP: '', project: 'DG TN QUẢNG TRƯỜNG TTTP' },
            { uniqueKey: '5000032917_0_10000559', colL: '5000032917', colM: '0', code: '10000559', date: '8/10/2026', name: 'Thép hộp hàn 100x100x4', spec: '6VN', qty: 434.10, progQty: 434.10, unit: 'KG', colO: 'Kho A', colP: 'Công trình B', project: 'DG XK THREE (3) SETS RMG' }
        ],
        z93: [
            { uniqueKey: 'Z93_4900078120_26272_10002065_POS', colL: '4900078120', colN: '26272', code: '10002065', date: '4/11/2026', name: 'Thép ống hàn 407.1x14.27', spec: '12CN', qty: 11612.51, altQty: 7, altUnit: 'Cây', progQty: 0, unit: 'KG', colO_val: '', colP_val: '', project: 'DG TN APEC S2 KẾT CẤU' },
            { uniqueKey: 'Z93_4900078120_26272_10002065_NEG', colL: '4900078120', colN: '26272', code: '10002065', date: '4/11/2026', name: 'Thép ống hàn 407.1x14.27', spec: '12CN', qty: -11612.51, altQty: -7, altUnit: 'Cây', progQty: 0, unit: 'KG', colO_val: '', colP_val: '', project: 'DG TN APEC S3' }
        ],
        incoming: [
            { uniqueKey: '180007596_10000178_1_5X6CN_4100005411', date: '13.08.2026', ib: '180007596', supplier: 'CTCP TĐ THÉP TIÊN LÊN', receiver: 'NM VT Vũng Tàu', code: '10000178', name: 'Thép tấm 3mm Q355B', qty: 46, rcvQty: 46, unit: 'TẤM', batch: '1.5X6CN', po: '4100005411', project: 'DG TN APEC S2 KẾT CẤU' }
        ],
        transfer: [
            { uniqueKey: 'TRANS_10000115_2.5X12KR', code: '10000115', name: 'Thép tấm 25mm A572 Gr 50', batch: '2.5X12KR', qty: 11775.00, rcvQty: 0, unit: 'Kg', altQty: 2, altUnit: 'Tấm', project: 'DG XK THREE (3) SETS RMG GANTRY CRANE' }
        ]
    };

    window.onload = function() {
      invModalInstance = new bootstrap.Modal(document.getElementById('inventoryModal'));
      transModalInstance = new bootstrap.Modal(document.getElementById('transactionModal'));
      
      // Khởi tạo Select2 và tự động gọi onchange khi gõ tìm kiếm xong
      if ($.fn.select2) {
          $('#projectFilter').select2().on('select2:select', function() { this.dispatchEvent(new Event('change')); });

          // Dropdown trong Modal (cần truyền dropdownParent để thanh tìm kiếm không bị kẹt click)
          $('#filterInvCategory, #filterInvBatch, #filterInvProject').select2({
              dropdownParent: $('#inventoryModal')
          }).on('select2:select', function() { this.dispatchEvent(new Event('change')); });

          $('#filterTransSpec, #filterTransProject').select2({
              dropdownParent: $('#transactionModal')
          }).on('select2:select', function() { this.dispatchEvent(new Event('change')); });
      }

      refreshData();
    };

    // HÀM TỰ ĐỘNG CHUẨN HÓA VÀ GỘP TÊN DỰ ÁN (KHÔNG CẦN THÊM THỦ CÔNG)
      function normalizeAllProjects() {
          const normalize = (name) => {
              if (!name) return "";
              
              // 1. Chuẩn hóa tiếng Việt (NFC), xóa khoảng trắng thừa và in hoa
              let n = name.toString().normalize("NFC").replace(/\s+/g, " ").trim().toUpperCase();
              
              // 2. Tự động tìm chữ "DG " hoặc "VT " và gộp tất cả về "DG "
              // VD: "VT XK SHIPLIFT ÚC" -> "DG XK SHIPLIFT ÚC"
              // VD: "VT TN CẦU CỎ MAY"  -> "DG TN CẦU CỎ MAY"
              if (/\b(DG|VT|NS|)\s+/.test(n)) {
                  n = n.replace(/^.*?\b(DG|VT|NS)\s+/, "DA ");
              } 
              // 3. Nếu tên thiếu chữ DG/VT mà bắt đầu thẳng bằng "TN " hoặc "XK " thì tự gắn "DG " vào đầu
              // VD: "TN NÚI TUYẾT" -> "DG TN NÚI TUYẾT"
              // VD: "XK THREE (3) SETS RMG..." -> "DG XK THREE (3) SETS RMG..."
              else if (/^(TN|XK)\s+/.test(n)) {
                  n = "DA " + n;
              }
              
              return n;
          };

          // Áp dụng tự động cho toàn bộ các mảng dữ liệu
          rawTransData.forEach(r => r.project = normalize(r.project));
          rawInvData.forEach(r => r.project = normalize(r.project));
          rawProgressData.forEach(r => r.project = normalize(r.project));
          rawIncomingData.forEach(r => r.project = normalize(r.project));
          rawTransferData.forEach(r => r.project = normalize(r.project));
          masterItemsData.forEach(r => r.project = normalize(r.project));
          
          rawZ93Data.forEach(r => {
              r.project = normalize(r.project);
              if (r.partnerProject) r.partnerProject = normalize(r.partnerProject);
          });
      }

    function applyLoadedData(data) {
      rawTransData = data.transactions || [];
      rawInvData = data.inventory || [];
      rawProgressData = data.progress || [];
      rawZ93Data = data.z93 || [];
      rawIncomingData = data.incoming || [];
      rawTransferData = data.transfer || [];
      masterItemsData = data.masterItems || [];

      normalizeAllProjects();
      populateProjectFilter();
      filterData();
    }

    async function refreshData(forceRefresh = false) {
      if (window.KhoThepAPI && KhoThepAPI.hasApiConfigured()) {
        if (!forceRefresh) {
          const cached = await KhoThepAPI.getCachedData();
          if (cached && cached.data) {
            applyLoadedData(cached.data);
          }
        }
        KhoThepAPI.updateApiStatus('syncing', 'Đang đồng bộ...');
        try {
          const data = await KhoThepAPI.getSteelData(forceRefresh);
          applyLoadedData(data);
          KhoThepAPI.updateApiStatus('online', 'Đã kết nối Sheet');
        } catch (err) {
          KhoThepAPI.updateApiStatus('offline', 'Lỗi kết nối');
          if (typeof showAppToast === 'function') {
            showAppToast('Lỗi tải dữ liệu từ Google Sheet: ' + err.message, 'danger');
          }
        }
      } else {
        if (window.KhoThepAPI) {
          KhoThepAPI.updateApiStatus('offline', 'Chưa kết nối Sheet');
        }
        console.log("Sử dụng dữ liệu mẫu (chưa cấu hình API Google Sheet)...");
        document.getElementById('tableBody').innerHTML = '<tr><td colspan="10" class="text-center py-5 text-muted">Đang tải dữ liệu mẫu...</td></tr>';
        setTimeout(() => {
            applyLoadedData(MOCK_DATA);
            if (typeof showAppToast === 'function') {
              showAppToast("Đang xem dữ liệu mẫu. Bấm 'Kết nối Sheet' ở góc trên để liên kết Google Sheet.", "warning");
            }
        }, 300);
      }
    }

    function openPasswordModal(actionType = 'progress') {
        pendingSaveAction = actionType;
        if (isUserAuthenticated) { 
            if (pendingSaveAction === 'progress') saveProgress(); 
            else if (pendingSaveAction === 'incoming') saveIncoming();
            else if (pendingSaveAction === 'transfer') saveTransfer();
            else if (pendingSaveAction === 'unlock_over') unlockOverAllocated(); 
            else if (pendingSaveAction === 'unlock_diary') unlockDiary();
            return; 
        }
        showPasswordDialog(); 
    }

    function showPasswordDialog() {
        document.getElementById('savePasswordInput').value = '';
        document.getElementById('passwordError').style.display = 'none';
        let pwdModal = bootstrap.Modal.getOrCreateInstance(document.getElementById('passwordModal'));
        pwdModal.show();
        setTimeout(() => document.getElementById('savePasswordInput').focus(), 500);
    }

    function verifyPasswordAndSave() {
        const inputEl = document.getElementById('savePasswordInput');
        const input = inputEl.value;
        const errorMsg = document.getElementById('passwordError');
        const CORRECT_PASSWORD = "777"; 
        
        if (input === CORRECT_PASSWORD) {
            errorMsg.style.display = 'none';
            isUserAuthenticated = true; 
            inputEl.value = '';
            let pwdModal = bootstrap.Modal.getOrCreateInstance(document.getElementById('passwordModal'));
            pwdModal.hide();
            
            if (pendingSaveAction === 'progress') saveProgress(); 
            else if (pendingSaveAction === 'incoming') saveIncoming();
            else if (pendingSaveAction === 'transfer') saveTransfer();
            else if (pendingSaveAction === 'unlock_over') unlockOverAllocated(); 
            else if (pendingSaveAction === 'unlock_diary') unlockDiary();
        } else {
            errorMsg.style.display = 'block';
            inputEl.focus();
        }
    }

    // THÊM HÀM MỚI NÀY ĐỂ MỞ KHÓA BẢNG NHẬT KÝ
    function unlockDiary() {
        showSidePanel('tableSection', updateTableView);
        let btn = document.getElementById('btnUnlockDiary');
        if (btn) {
            btn.innerHTML = '<i class="fa-solid fa-lock-open" style="color: #10b981;"></i> Nhật Ký (Đã Mở)';
            setActiveSidebarItem(btn);
        }
        closeSidebarMobile();
    }

    // Hàm thực hiện mở khóa và hiện bảng Cấp Dư Tổng Hợp
    function unlockOverAllocated() {
        // Mở đúng panel Cấp Dư Tổng Hợp
        openOverAllocatedView();

        // Đổi giao diện mục "Lệnh Cấp Dư" trên sidebar để báo đã mở khóa
        let btn = document.getElementById('btnUnlockOver');
        if (btn) {
            btn.innerHTML = '<i class="fa-solid fa-lock-open" style="color: #10b981;"></i> Lệnh Cấp Dư (Đã Mở)';
            setActiveSidebarItem(btn);
        }
        closeSidebarMobile();
    }

    function populateProjectFilter() {
        let projs = new Set();
        
        // SỬA Ở ĐÂY: Thay rawTransData thành masterItemsData (tương đương Cột J sheet 1647974832)
        masterItemsData.forEach(r => { 
            if (r.project) projs.add(r.project); 
        });
        
        let pSelect = document.getElementById('projectFilter');
        pSelect.innerHTML = '<option value="ALL">-- Tất cả Dự án --</option>';
        
        // Danh sách Set() đã tự động lọc bỏ các dự án bị trùng lặp
        Array.from(projs).sort().forEach(p => pSelect.innerHTML += `<option value="${p}">${p}</option>`);
        
        if ($.fn.select2) $('#projectFilter').trigger('change.select2');
    }

    function parseDateObj(dStr) {
        if(!dStr) return null;
        let parts = dStr.split(/[-/.]/);
        if(parts.length === 3) {
            let m = parseInt(parts[0], 10) - 1; 
            let d = parseInt(parts[1], 10);     
            let y = parseInt(parts[2], 10);
            if(y < 1000) { y = parseInt(parts[0], 10); m = parseInt(parts[1], 10)-1; d = parseInt(parts[2], 10); }
            else if (m > 11) { let temp = m; m = d-1; d = temp+1; } 
            return new Date(y, m, d);
        }
        return null;
    }

    function getUniqueTimeValues(mode) {
        let values = new Set();
        rawTransData.forEach(r => {
            let dObj = parseDateObj(r.date);
            if (!dObj) return;
            if (mode === 'date') {
                values.add(`${dObj.getFullYear()}-${String(dObj.getMonth()+1).padStart(2,'0')}-${String(dObj.getDate()).padStart(2,'0')}`);
            } else if (mode === 'month') {
                values.add(`${dObj.getFullYear()}-${String(dObj.getMonth()+1).padStart(2,'0')}`);
            } else if (mode === 'week') {
                let start = new Date(dObj.getFullYear(), 0, 1);
                let week = Math.ceil((((dObj - start) / 86400000) + start.getDay() + 1) / 7);
                values.add(`${dObj.getFullYear()}-W${String(week).padStart(2, '0')}`);
            }
        });
        return Array.from(values).sort((a,b) => b.localeCompare(a));
    }

    function updateDateInput() {
        let mode = document.getElementById('dateMode').value;
        let c = document.getElementById('dateInputContainer');
        if (mode === 'all') { c.style.display = 'none'; c.innerHTML = ''; } 
        else {
            c.style.display = 'block';
            let uniqueVals = getUniqueTimeValues(mode);
            if (mode === 'date') {
                c.innerHTML = `
                    <input type="text" id="dateFilter" class="form-control bg-white fw-bold text-primary shadow-sm" placeholder="Chọn ngày..." readonly>
                    <div class="mt-1 text-muted" style="font-size: 0.7rem;"><i class="fa-solid fa-calendar-check me-1"></i> Bấm để mở Lịch</div>
                `;
                flatpickr("#dateFilter", {
                    mode: "multiple", dateFormat: "Y-m-d", locale: "vn",
                    onChange: function() { filterData(); }
                });
            } else {
                let optionsHtml = uniqueVals.map(v => `
                    <li><div class="form-check custom-check px-4 py-2 border-bottom">
                        <input class="form-check-input filter-checkbox shadow-sm" type="checkbox" value="${v}" id="chk-${v}" onchange="updateFilterLabel(); filterData();">
                        <label class="form-check-label w-100 text-dark fw-bold" style="cursor:pointer;" for="chk-${v}">${v}</label>
                    </div></li>
                `).join('');
                c.innerHTML = `
                    <div class="dropdown">
                        <button class="btn btn-light dropdown-toggle w-100 text-start fw-bold bg-white shadow-sm" type="button" id="dropdownMenuButton" data-bs-toggle="dropdown" data-bs-auto-close="outside">
                            <i class="fa-solid fa-list-check me-1"></i> Chọn danh sách...
                        </button>
                        <ul class="dropdown-menu w-100 shadow" style="max-height: 250px; overflow-y: auto; padding: 0;">${optionsHtml}</ul>
                    </div>
                    <div class="mt-1 text-muted" style="font-size: 0.7rem;"><i class="fa-solid fa-check-double me-1"></i> Mở ra & Tích chọn</div>
                `;
            }
        }
        filterData();
    }

    function updateFilterLabel() {
        let checkboxes = document.querySelectorAll('.filter-checkbox:checked');
        let btn = document.getElementById('dropdownMenuButton');
        if (checkboxes.length === 0) btn.innerHTML = '<i class="fa-solid fa-list-check me-1"></i> Chọn danh sách...';
        else if (checkboxes.length === 1) btn.innerHTML = '<i class="fa-solid fa-list-check me-1"></i> Đã chọn: ' + checkboxes[0].value;
        else btn.innerHTML = '<i class="fa-solid fa-list-check me-1"></i> Đã chọn ' + checkboxes.length + ' mục';
    }

    function resetFilters() {
        document.getElementById('dateMode').value = 'all'; document.getElementById('projectFilter').value = 'ALL'; updateDateInput();
    }

    function filterData() {
        let p = document.getElementById('projectFilter').value;
        let mode = document.getElementById('dateMode').value;
        let selectedDates = [];
        if (mode === 'date') {
            let fpInput = document.getElementById('dateFilter');
            if (fpInput && fpInput.value) selectedDates = fpInput.value.split(', '); 
        } else if (mode === 'month' || mode === 'week') {
            let checkboxes = document.querySelectorAll('.filter-checkbox:checked');
            selectedDates = Array.from(checkboxes).map(cb => cb.value); 
        }

        currentData = rawTransData.filter(r => {
            // Thêm 1 dòng chặn lọc Tấm/Hình ở đây:
            if (!isMatchSteelType(r)) return false;

            if (p !== 'ALL' && r.project !== p) return false;
            if (mode !== 'all' && selectedDates.length > 0 && r.date) {
                let dObj = parseDateObj(r.date);
                if(!dObj) return false;
                let valToMatch = "";
                if (mode === 'date') valToMatch = `${dObj.getFullYear()}-${String(dObj.getMonth()+1).padStart(2,'0')}-${String(dObj.getDate()).padStart(2,'0')}`; 
                else if (mode === 'month') valToMatch = `${dObj.getFullYear()}-${String(dObj.getMonth()+1).padStart(2,'0')}`; 
                else if (mode === 'week') { 
                    let start = new Date(dObj.getFullYear(), 0, 1); 
                    let week = Math.ceil((((dObj - start) / 86400000) + start.getDay() + 1) / 7); 
                    valToMatch = `${dObj.getFullYear()}-W${String(week).padStart(2, '0')}`; 
                }
                if (!selectedDates.includes(valToMatch)) return false;
            }
            return true;
        });
        renderDashboard();
    }

    function fmt(n) { return Number(n.toFixed(2)).toLocaleString('en-US'); }

    function getTransactionLogic(qty, typeStr) {
        let q = parseFloat(qty) || 0;
        let t = (typeStr || "").toUpperCase();
        let inQty = 0; let outQty = 0;
        if (q > 0 && (t.includes("NHẬP") || t.includes("NHA") || t.includes("ĐIỀU CHUYỂN"))) inQty = q;
        else if (q < 0 && (t.includes("XUẤT") || t.includes("XUA"))) outQty = Math.abs(q);
        return { in: inQty, out: outQty };
    }

    function extractThickness(nameStr) {
        if (!nameStr) return null;
        let str = nameStr.toLowerCase();
        if (str.includes('tấm') || str.includes('plate') || str.includes('tam')) {
            let match = str.match(/(\d+(?:\.\d+)?)\s*mm/i);
            return match ? parseFloat(match[1]) + 'mm' : null;
        }
        return null;
    }

    // --- BỘ DỌN DẸP SỐ LƯỢNG (CHỐNG LỖI TỪ GOOGLE SHEETS) ---
    function getCleanAltQty(nameStr, specStr, originalAltQty, weightKg) {
        let altQ = parseFloat(originalAltQty) || 0;
        let spec = (specStr || "").toUpperCase();
        let name = (nameStr || "").toLowerCase();
        
        // 1. Dọn dẹp lỗi: Nếu Quy cách là "CHUNG" hoặc để trống
        // -> Ép về 0 ngay lập tức
        if (spec === "CHUNG" || spec === "") {
            return 0;
        }

        // 2. CHỈ TÍNH LẠI CÔNG THỨC NẾU LÀ HÀNG "K.GỬI"
        if (name.includes("k.gửi") || name.includes("k.gui")) {
            // Nếu lỗi trả về 0 hoặc lỗi số Tấm bị gán y chang số KG -> Gọi công thức tính
            if (altQ === 0 || Math.abs(altQ) === Math.abs(parseFloat(weightKg))) {
                return calculatePlatesFallback(nameStr, specStr, Math.abs(weightKg));
            }
        }
        
        // 3. ĐỐI VỚI TẤT CẢ CÁC LOẠI THÉP KHÁC (Thép I/H/U/V, Thép Ống, Thép tấm thường...)
        // -> Giữ nguyên số liệu đã có sẵn từ Google Sheets
        return altQ;
    }

    // --- CÔNG THỨC QUY ĐỔI TỰ ĐỘNG ---
    function calculatePlatesFallback(nameStr, specStr, weightKg) {
        let w = parseFloat(weightKg) || 0;
        if (w <= 0 || !nameStr || !specStr) return 0;
        
        let str = nameStr.toLowerCase();
        let t = 0;
        if (str.includes('tấm') || str.includes('tam') || str.includes('plate')) {
            let match = str.match(/(\d+(?:\.\d+)?)\s*(mm|ly)/i);
            if (match) t = parseFloat(match[1]);
        }
        if (t <= 0) return 0;
        
        let matchSpec = specStr.toUpperCase().match(/([\d.]+)\s*X\s*([\d.]+)/);
        if (!matchSpec) return 0; 
        
        let w_m = parseFloat(matchSpec[1]);
        let l_m = parseFloat(matchSpec[2]);
        if (w_m > 100) w_m = w_m / 1000;
        if (l_m > 100) l_m = l_m / 1000;
        
        if (w_m > 0 && l_m > 0) {
            let weightPerPlate = t * w_m * l_m * 7.85;
            return Math.round(w / weightPerPlate);
        }
        return 0;
    }

    function getGradient(ctx, colorStart, colorEnd) {
        let gradient = ctx.createLinearGradient(0, 0, 0, 400);
        gradient.addColorStop(0, colorStart); gradient.addColorStop(1, colorEnd);
        return gradient;
    }

    function renderDashboard() {
      let pSelected = document.getElementById('projectFilter').value;
      let dateMode = document.getElementById('dateMode').value;
      let isTimeFiltered = (dateMode !== 'all');

      let tOut = 0; let tInPhysical = 0; 
      let projStats = {}; let monthStats = {};

      currentData.forEach(r => {
          let logic = getTransactionLogic(r.qty, r.type);
          if(!projStats[r.project]) projStats[r.project] = { in: 0, out: 0, ton: 0, inPhysical: 0 };
          let dObj = parseDateObj(r.date);
          let mKey = dObj ? `${dObj.getFullYear()}-${String(dObj.getMonth()+1).padStart(2,'0')}` : null;
          if (mKey && logic.out > 0) {
              if(!monthStats[mKey]) monthStats[mKey] = { in: 0, out: 0 };
              monthStats[mKey].out += logic.out;
          }
          if (mKey && logic.in > 0) {
              if(!monthStats[mKey]) monthStats[mKey] = { in: 0, out: 0 };
              monthStats[mKey].in += logic.in; 
          }
          if (logic.out > 0) { tOut += logic.out; projStats[r.project].out += logic.out; }
          if (logic.in > 0) { tInPhysical += logic.in; projStats[r.project].inPhysical += logic.in; }
      });

      let tTon = 0;
      rawInvData.forEach(r => {
          if (!isMatchSteelType(r)) return; // <-- Thêm dòng này để lọc Tồn kho theo Tấm/Hình
          
          if (pSelected === 'ALL' || r.project === pSelected) tTon += r.qty;
          if(!projStats[r.project]) projStats[r.project] = { in: 0, out: 0, ton: 0, inPhysical: 0 };
          projStats[r.project].ton += r.qty;
      });

      let finalTotalIn = 0;
      Object.keys(projStats).forEach(proj => { 
          if (isTimeFiltered) projStats[proj].in = projStats[proj].inPhysical;
          else projStats[proj].in = projStats[proj].ton + projStats[proj].out; 
      });

      if (isTimeFiltered) {
          finalTotalIn = tInPhysical;
          document.getElementById('titleTotalIn').innerText = "TỔNG THÉP NHẬP (TRONG KỲ)";
      } else {
          finalTotalIn = tTon + tOut;
          document.getElementById('titleTotalIn').innerText = "TỔNG THÉP NHẬP (TỒN + XUẤT)";
      }

      currentTotals.in = finalTotalIn; currentTotals.out = tOut; currentTotals.ton = tTon;

      document.getElementById('txtTotalIn').innerText = fmt(finalTotalIn);
      document.getElementById('txtTotalOut').innerText = fmt(tOut);
      document.getElementById('txtBalance').innerText = fmt(tTon);

      updateTableView();
      renderCharts(projStats, monthStats, finalTotalIn, tOut, tTon);

      // --- ĐOẠN CODE MỚI THÊM VÀO ĐỂ TÍNH SỐ LƯỢNG LỆNH CẤP DƯ ---
      let overGroups = new Set();
      rawProgressData.forEach(r => {
          if ((pSelected === 'ALL' || r.project === pSelected) && (r.progQty > r.qty && r.qty > 0)) {
              overGroups.add((r.colL || "") + "|" + (r.colM || ""));
          }
      });
      let txtOver = document.getElementById('txtTotalOver');
      if (txtOver) txtOver.innerText = overGroups.size;
    }

    let currentProgressMode = 'NORMAL';

    // ============================================================
    // BỘ ĐIỀU KHIỂN PANEL DÙNG CHUNG
    // ============================================================
    const SIDE_PANEL_IDS = ['progressArea', 'overAllocatedArea', 'z93Area', 'incomingArea', 'transferArea', 'tableSection'];

    function hideAllSidePanels() {
        document.getElementById('chartsArea').style.display = 'none';
        SIDE_PANEL_IDS.forEach(id => {
            let el = document.getElementById(id);
            if (el) el.style.display = 'none';
        });
        let carouselSection = document.getElementById('carouselSection');
        if (carouselSection) carouselSection.style.display = 'none';
    }

    function showChartsView() {
        SIDE_PANEL_IDS.forEach(id => {
            let el = document.getElementById(id);
            if (el) el.style.display = 'none';
        });
        let chartArea = document.getElementById('chartsArea');
        chartArea.style.display = 'flex';
        let carouselSection = document.getElementById('carouselSection');
        if (carouselSection) carouselSection.style.display = 'flex';
        chartArea.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    // SỬA LẠI HÀM NÀY ĐỂ HIỂN THỊ ĐÚNG TABLE SECTION
    function showSidePanel(panelId, renderFn) {
        let panel = document.getElementById(panelId);
        if (!panel) return;
        hideAllSidePanels();
        panel.style.display = panelId === 'tableSection' ? 'block' : 'flex';
        if (renderFn) renderFn();
        panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    function toggleSidePanel(panelId, renderFn) {
        let panel = document.getElementById(panelId);
        if (panel && panel.style.display !== 'none') showChartsView();
        else showSidePanel(panelId, renderFn);
    }

    function closeProgressArea() { showChartsView(); }
    function closeOverAllocatedView() { showChartsView(); }

    function toggleZ93Area() { toggleSidePanel('z93Area', showZ93Grid); }
    function toggleIncomingArea() { toggleSidePanel('incomingArea', showIncomingGrid); }
    function toggleTransferArea() { toggleSidePanel('transferArea', showTransferGrid); }

    // ============================================================
    // ĐIỀU HƯỚNG SIDEBAR
    // ============================================================
    function toggleSidebar() {
        document.getElementById('wrapper').classList.toggle('toggled');
    }

    function closeSidebarMobile() {
        document.getElementById('wrapper').classList.remove('toggled');
    }

    function setActiveSidebarItem(el) {
        document.querySelectorAll('.sidebar-item').forEach(item => item.classList.remove('active'));
        if (el) el.classList.add('active');
    }

    // Bấm "Trang Chủ (Tổng Quan)" -> quay về khu Nhập/Xuất/Tồn (charts + bảng nhật ký)
    function resetViews(el) {
        showChartsView();
        setActiveSidebarItem(el || document.querySelector('.sidebar-item[data-panel="home"]'));
        closeSidebarMobile();
    }

    function toggleAreaFromSidebar(panelId, el) {
        switch (panelId) {
            case 'progressArea': toggleProgressArea(); break;
            case 'z93Area': toggleZ93Area(); break;
            case 'incomingArea': toggleIncomingArea(); break;
            case 'transferArea': toggleTransferArea(); break;
        }
        setActiveSidebarItem(el);
        closeSidebarMobile();
    }

    function updateTableView() {
        let codeFilter = document.getElementById('filterTableCode').value.toLowerCase().trim();
        let typeFilter = document.getElementById('filterTableType').value;
        let nameFilter = document.getElementById('filterTableName').value.toLowerCase().trim();
        let specFilter = document.getElementById('filterTableSpec').value.toLowerCase().trim();

        currentTableData = currentData.filter(r => {
            let matchCode = !codeFilter || (r.code && r.code.toLowerCase().includes(codeFilter));
            let matchName = !nameFilter || (r.name && r.name.toLowerCase().includes(nameFilter));
            let matchSpec = !specFilter || (r.spec && r.spec.toLowerCase().includes(specFilter));
            let matchType = true;
            if (typeFilter !== 'ALL') {
                let t = (r.type || "").toUpperCase();
                let isNhap = t.includes("NHẬP") || t.includes("NHA") || t.includes("ĐIỀU CHUYỂN");
                let isXuat = t.includes("XUẤT") || t.includes("XUA");
                if (typeFilter === 'NHAP') matchType = isNhap;
                if (typeFilter === 'XUAT') matchType = isXuat;
            }
            return matchCode && matchName && matchSpec && matchType;
        });

        document.getElementById('recordCount').innerText = currentTableData.length + ' Dòng';
        let tbody = document.getElementById('tableBody'); let htmlStr = '';
        currentTableData.forEach(r => {
            let t = (r.type || "").toUpperCase();
            let badgeClass = (t.includes("NHẬP") || t.includes("ĐIỀU CHUYỂN")) ? 'badge-nhap' : (t.includes("XUẤT") ? 'badge-xuat' : 'badge bg-secondary');
            let qClass = parseFloat(r.qty) > 0 ? 'qty-pos' : (parseFloat(r.qty) < 0 ? 'qty-neg' : '');
            
            // TỰ ĐỘNG DỌN DẸP QUY ĐỔI SỐ LƯỢNG CHO BẢNG TRANG CHỦ
            let displayAltQty = getCleanAltQty(r.name, r.spec, r.altQty, r.qty);
            
            htmlStr += `<tr><td><span class="badge bg-dark">${r.code}</span></td><td><span class="${badgeClass}">${r.type}</span></td><td class="fw-bold text-dark">${r.name}</td><td><small class="text-secondary bg-light border p-1 rounded">${r.spec}</small></td><td class="text-nowrap">${r.date}</td><td class="text-end ${qClass}">${fmt(parseFloat(r.qty)||0)}</td><td>${r.unit}</td><td class="text-end fw-bold text-success">${fmt(displayAltQty)}</td><td>${r.altUnit}</td><td class="fw-bold text-primary">${r.project}</td></tr>`;
        });
        if(currentTableData.length === 0) htmlStr = '<tr><td colspan="10" class="text-center py-5 text-muted"><i class="fa-solid fa-folder-open mb-2 fs-3 d-block"></i>Không có dữ liệu phù hợp với bộ lọc bảng.</td></tr>';
        tbody.innerHTML = htmlStr;
    }

    function resetTableFilters() {
        document.getElementById('filterTableCode').value = '';
        document.getElementById('filterTableType').value = 'ALL';
        document.getElementById('filterTableName').value = '';
        document.getElementById('filterTableSpec').value = '';
        updateTableView();
    }

    function renderCharts(projStats, monthStats, totalIn, totalOut, totalTon) {
        Object.keys(charts).forEach(k => { if(charts[k]) charts[k].destroy(); });
        let pLabels = Object.keys(projStats); 
        let pSelected = document.getElementById('projectFilter').value;
        pLabels.sort((a, b) => {
            let volA = projStats[a].in + projStats[a].out + projStats[a].ton;
            let volB = projStats[b].in + projStats[b].out + projStats[b].ton;
            return volA - volB;
        });

        let filteredLabels = []; let pInData = []; let pOutData = []; let pTonData = [];
        pLabels.forEach(l => {
            if (pSelected !== 'ALL' && l !== pSelected) return; 
            if (projStats[l].in > 0 || projStats[l].out > 0 || projStats[l].ton > 0) {
                filteredLabels.push(l);
                pInData.push(projStats[l].in / 1000); 
                pOutData.push(projStats[l].out / 1000); 
                pTonData.push(projStats[l].ton / 1000); 
            }
        });
        
        let ctxMain = document.getElementById('mainBarChart').getContext('2d');
        charts['mainBarChart'] = new Chart(ctxMain, { 
            type: 'bar', 
            data: { 
                labels: filteredLabels, 
                datasets: [ 
                    { label: 'Tổng Nhập (Tấn)', data: pInData, backgroundColor: getGradient(ctxMain, '#FFA500', '#D98C00'), borderRadius: 6, maxBarThickness: 35 }, 
                    { label: 'Tổng Xuất (Tấn)', data: pOutData, backgroundColor: getGradient(ctxMain, '#FF0000', '#CC0000'), borderRadius: 6, maxBarThickness: 35 },
                    { label: 'Tồn Kho (Tấn)', data: pTonData, backgroundColor: getGradient(ctxMain, '#FF8A8A', '#E07979'), borderRadius: 6, maxBarThickness: 35 } 
                ] 
            }, 
            options: { 
                animation: { duration: 400, easing: 'easeOutQuad' }, responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
                plugins: { datalabels: { anchor: 'end', align: 'top', color: '#4a5568', font: { weight: 'bold', size: 9 }, formatter: (val) => val > 0 ? val.toFixed(1) : '' } },
                scales: { y: { grace: '15%', title: { display: true, text: 'Tấn' }, grid: {color: '#f1f5f9'} }, x: { grid: { display: false }, ticks: { display: false } } }
            } 
        });

        document.getElementById('pieChartTitle').innerText = (pSelected === 'ALL') ? "TỶ LỆ NHẬP / XUẤT / TỒN (TỔNG DỰ ÁN)" : `TỶ LỆ NHẬP / XUẤT / TỒN (${pSelected})`;
        let pieIn = totalIn / 1000; let pieOut = totalOut / 1000; let pieTon = totalTon / 1000;
        charts['projectPieChart'] = new Chart(document.getElementById('projectPieChart').getContext('2d'), { 
            type: 'doughnut', 
            data: { 
                labels: ['Nhập', 'Xuất', 'Tồn Kho'], 
                datasets: [{ data: [pieIn, pieOut, pieTon], backgroundColor: ['#FFA500', '#FF0000', '#FF8A8A'], hoverOffset: 8, borderWidth: 4, borderColor: '#fff' }] 
            }, 
            options: { 
                cutout: '60%', animation: { duration: 500 }, responsive: true, maintainAspectRatio: false, 
                plugins: { 
                    legend: { position: 'bottom' },
                    datalabels: { 
                        color: '#000000', font: { weight: 'bold', size: 11, family: 'Segoe UI' }, 
                        formatter: (value, ctx) => { 
                            if(value === 0) return ''; 
                            let sum = ctx.chart._metasets[ctx.datasetIndex].total; 
                            return value.toFixed(1) + "\n(" + (value * 100 / sum).toFixed(1) + "%)"; 
                        } 
                    }
                } 
            } 
        });

        let mLabels = Object.keys(monthStats).sort(); 
        let mInData = mLabels.map(l => monthStats[l].in / 1000); 
        let mOutData = mLabels.map(l => monthStats[l].out / 1000);
        let mTrendLineData = mInData.map((val, index) => (val + mOutData[index]) / 2);
        
        charts['monthlyTrendChart'] = new Chart(document.getElementById('monthlyTrendChart').getContext('2d'), { 
            type: 'bar', 
            data: { 
                labels: mLabels, 
                datasets: [ 
                    { type: 'line', label: 'Xu Hướng (Điểm giữa)', data: mTrendLineData, borderColor: '#1a365d', backgroundColor: '#1a365d', borderWidth: 3, tension: 0.4, pointRadius: 4, order: 0, datalabels: { display: false } },
                    { type: 'bar', label: 'Nhập Thực Tế (Tấn)', data: mInData, backgroundColor: getGradient(document.getElementById('monthlyTrendChart').getContext('2d'), '#FFA500', '#D98C00'), borderRadius: 4, maxBarThickness: 40, order: 1 }, 
                    { type: 'bar', label: 'Tổng Xuất (Tấn)', data: mOutData, backgroundColor: getGradient(document.getElementById('monthlyTrendChart').getContext('2d'), '#FF0000', '#CC0000'), borderRadius: 4, maxBarThickness: 40, order: 1 } 
                ] 
            }, 
            options: { 
                animation: { duration: 500 }, responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, 
                plugins: { datalabels: { anchor: 'end', align: 'top', font: {size: 9, weight: 'bold'}, color: '#64748b', formatter: (val) => val > 0 ? val.toFixed(1) : '' } },
                scales: { y: { grace: '15%', title: { display: true, text: 'Tấn' }, grid: {color: '#f1f5f9'}, border: {display: false} }, x: { grid: { display: false }, border: {display: false}} }
            } 
        });
    }

    function getInvKey(r) { return `${r.category}|${r.code}|${r.name}|${r.batch}|${r.project}`; }

    function openInventoryModal() {
        document.getElementById('searchInv').value = '';
        selectedInvThick.clear(); updateInvThickLabel();
        clearInvSelection();
        filterInventoryData();
        invModalInstance.show();
    }

    function updateInvCountUI() {
        let btn = document.getElementById('btnSelectedCount');
        let badge = document.getElementById('countSelectedBadge');
        if (selectedInvKeys.size > 0) { btn.style.display = 'inline-block'; badge.innerText = selectedInvKeys.size; } 
        else { btn.style.display = 'none'; }
    }

    function toggleInvSel(checkbox, key) {
        if (checkbox.checked) selectedInvKeys.add(key); else selectedInvKeys.delete(key);
        updateInvCountUI();
        let allChecked = currentInvData.length > 0 && currentInvData.every(r => selectedInvKeys.has(getInvKey(r)));
        if(document.getElementById('selectAllInv')) document.getElementById('selectAllInv').checked = allChecked;
    }

    function toggleSelectAllInv(source) {
        let isChecked = source.checked;
        currentInvData.forEach(r => {
            let key = getInvKey(r);
            if (isChecked) selectedInvKeys.add(key); else selectedInvKeys.delete(key);
        });
        document.querySelectorAll('.inv-checkbox').forEach(cb => cb.checked = isChecked);
        updateInvCountUI();
    }

    function clearInvSelection() {
        selectedInvKeys.clear();
        if(document.getElementById('selectAllInv')) document.getElementById('selectAllInv').checked = false;
        updateInvCountUI();
        filterInventoryData(); 
    }

    function toggleInvThick(cb) {
        if(cb.checked) selectedInvThick.add(cb.value); else selectedInvThick.delete(cb.value);
        updateInvThickLabel(); filterInventoryData('THICK'); 
    }

    function toggleAllInvThick(source) {
        let isChecked = source.checked;
        document.querySelectorAll('.chk-thick-inv').forEach(cb => {
            cb.checked = isChecked;
            if(isChecked) selectedInvThick.add(cb.value); else selectedInvThick.delete(cb.value);
        });
        updateInvThickLabel(); filterInventoryData('THICK');
    }

    function updateInvThickLabel() {
        let btn = document.getElementById('btnInvThick'); if (!btn) return;
        if (selectedInvThick.size === 0) btn.innerHTML = '-- Tất cả --'; else btn.innerHTML = `Đã chọn (${selectedInvThick.size})`;
    }

    function filterInventoryData(source = 'OTHER') {
        let searchText = document.getElementById('searchInv').value.toLowerCase().trim();
        let catFilter = document.getElementById('filterInvCategory').value;
        let batchFilter = document.getElementById('filterInvBatch').value;
        let projFilter = document.getElementById('filterInvProject').value;
        let pSelected = document.getElementById('projectFilter').value;
        
        // 1. Lọc cơ sở theo Dự án tổng & Thanh tìm kiếm
        let baseData = rawInvData.filter(item => {
            if (!isMatchSteelType(item)) return false; // <-- Chặn lọc Tấm/Hình ở đây
            let matchProj = (pSelected === 'ALL' || item.project === pSelected);
            let matchText = (item.code && item.code.toLowerCase().includes(searchText)) || 
                            (item.name && item.name.toLowerCase().includes(searchText));
            return matchProj && matchText;
        });

        // 2. Tạo các luật kiểm tra riêng biệt
        const checkCat = (item) => catFilter === 'ALL' || item.category === catFilter;
        const checkBatch = (item) => batchFilter === 'ALL' || item.batch === batchFilter;
        const checkProj = (item) => projFilter === 'ALL' || item.project === projFilter;
        const checkThick = (item) => selectedInvThick.size === 0 || selectedInvThick.has(extractThickness(item.name));

        // 3. Xây dựng lại Dropdown (Luôn cập nhật Phân Nhóm, Batch, Dự Án)
        
        // --- Dropdown Phân Nhóm ---
        let catOptions = new Set();
        baseData.filter(item => checkBatch(item) && checkProj(item) && checkThick(item)).forEach(item => { if(item.category) catOptions.add(item.category); });
        let cSelect = document.getElementById('filterInvCategory'); 
        if ($.fn.select2 && $(cSelect).hasClass("select2-hidden-accessible")) {
            $(cSelect).select2('destroy');
        }
        cSelect.innerHTML = '<option value="ALL">-- Tất cả --</option>';
        Array.from(catOptions).sort().forEach(c => cSelect.innerHTML += `<option value="${c}">${c}</option>`);
        if(catOptions.has(catFilter)) cSelect.value = catFilter;
        if ($.fn.select2) {
            $(cSelect).select2({ dropdownParent:$('#inventoryModal') })
                      .on('select2:select', function() { this.dispatchEvent(new Event('change')); });
        }

        // --- Dropdown Batch (Quy Cách) ---
        let batchOptions = new Set();
        baseData.filter(item => checkCat(item) && checkProj(item) && checkThick(item)).forEach(item => { if(item.batch) batchOptions.add(item.batch); });
        let bSelect = document.getElementById('filterInvBatch'); 
        if ($.fn.select2 && $(bSelect).hasClass("select2-hidden-accessible")) {
            $(bSelect).select2('destroy');
        }
        bSelect.innerHTML = '<option value="ALL">-- Tất cả --</option>';
        Array.from(batchOptions).sort().forEach(b => bSelect.innerHTML += `<option value="${b}">${b}</option>`);
        if(batchOptions.has(batchFilter)) bSelect.value = batchFilter;
        if ($.fn.select2) {
            $(bSelect).select2({ dropdownParent:$('#inventoryModal') })
                      .on('select2:select', function() { this.dispatchEvent(new Event('change')); });
        }

        // --- Dropdown Dự Án ---
        let projOptions = new Set();
        baseData.filter(item => checkCat(item) && checkBatch(item) && checkThick(item)).forEach(item => { if(item.project) projOptions.add(item.project); });
        let pSelect = document.getElementById('filterInvProject'); 
        if ($.fn.select2 && $(pSelect).hasClass("select2-hidden-accessible")) {
            $(pSelect).select2('destroy');
        }
        pSelect.innerHTML = '<option value="ALL">-- Tất cả --</option>';
        Array.from(projOptions).sort().forEach(p => pSelect.innerHTML += `<option value="${p}">${p}</option>`);
        if(projOptions.has(projFilter)) pSelect.value = projFilter;
        if ($.fn.select2) {
            $(pSelect).select2({ dropdownParent:$('#inventoryModal') })
                      .on('select2:select', function() { this.dispatchEvent(new Event('change')); });
        }

        // Chỉ KHÔNG cập nhật menu Độ dày nếu người dùng đang thao tác trên nó
        if (source !== 'THICK') {
            let thickOptions = new Set();
            baseData.filter(item => checkCat(item) && checkBatch(item) && checkProj(item)).forEach(item => { 
                let t = extractThickness(item.name); if (t) thickOptions.add(t); 
            });
            let thickArr = Array.from(thickOptions).sort((a,b) => parseFloat(a) - parseFloat(b));
            let menuInvThick = document.getElementById('menuInvThick');
            let thickHtml = `<li><div class="form-check custom-check px-3 py-2 border-bottom bg-light"><input class="form-check-input border-secondary shadow-sm" type="checkbox" id="chk-thick-inv-all" onchange="toggleAllInvThick(this)"><label class="form-check-label w-100 fw-bold text-danger" style="cursor:pointer;" for="chk-thick-inv-all"><i class="fa-solid fa-check-double me-1"></i>Chọn / Bỏ chọn Tất cả</label></div></li>`;
            thickArr.forEach(t => {
                let isChecked = selectedInvThick.has(t) ? 'checked' : '';
                thickHtml += `<li><div class="form-check custom-check px-4 py-2 border-bottom"><input class="form-check-input shadow-sm chk-thick-inv border-warning" type="checkbox" value="${t}" id="chk-thick-inv-${t}" onchange="toggleInvThick(this)" ${isChecked}><label class="form-check-label w-100 text-dark fw-bold" style="cursor:pointer;" for="chk-thick-inv-${t}">${t}</label></div></li>`;
            });
            menuInvThick.innerHTML = thickHtml; updateInvThickLabel();
        }

        // 4. Áp dụng toàn bộ màng lọc để xuất ra bảng
        currentInvData = baseData.filter(item => checkCat(item) && checkBatch(item) && checkProj(item) && checkThick(item));
        
        let tbody = document.getElementById('invTableBody'); let htmlStr = ''; let tQty = 0;
        currentInvData.forEach(r => {
            tQty += r.qty; let key = getInvKey(r); let isChecked = selectedInvKeys.has(key) ? 'checked' : '';
            
            // DỌN DẸP SỐ LƯỢNG ẢO CHO BẢNG TỒN KHO
            let displayAltQty = getCleanAltQty(r.name, r.batch, r.altQty, r.qty);

            let plantCode = r.plant ? String(r.plant).substring(0, 4) : "";
            let note = plantCode.startsWith("10") ? "Chuyển tồn Plant" : "";

            htmlStr += `<tr><td class="text-center align-middle"><input class="form-check-input border-secondary shadow-sm inv-checkbox" type="checkbox" style="width:1.2rem; height:1.2rem; cursor:pointer;" onchange="toggleInvSel(this, '${key}')" value="${key}" ${isChecked}></td><td class="text-center align-middle"><span class="badge bg-success">${r.category || 'N/A'}</span></td><td class="text-center align-middle"><span class="badge bg-secondary fs-6">${r.code}</span></td><td class="fw-bold text-primary align-middle">${r.name}</td><td class="text-center align-middle"><small class="fw-bold text-dark border p-1 rounded bg-light">${r.batch || 'N/A'}</small></td><td class="text-center fw-bold text-danger fs-6 align-middle">${fmt(r.qty)}</td><td class="text-center align-middle">${r.unit || 'KG'}</td><td class="text-center fw-bold text-success fs-6 align-middle">${fmt(displayAltQty)}</td><td class="text-center align-middle">${r.altUnit||'Tấm'}</td><td class="text-center fw-bold text-secondary align-middle">${plantCode}</td><td class="text-center align-middle"><span class="text-danger small fw-bold">${note}</span></td><td class="text-center fw-bold text-dark align-middle">${r.project}</td></tr>`;
        });
        if(currentInvData.length === 0) htmlStr = `<tr><td colspan="12" class="text-center py-5"><h5 class="text-muted"><i class="fa-solid fa-box-open me-2"></i>Không có dữ liệu.</h5></td></tr>`;
        tbody.innerHTML = htmlStr;
        document.getElementById('invRecordCount').innerHTML = `Đang hiện: <strong class="text-primary">${currentInvData.length}</strong> dòng | Tổng tồn: <strong class="text-danger">${fmt(tQty)}</strong> KG`;
        
        let allChecked = currentInvData.length > 0 && currentInvData.every(r => selectedInvKeys.has(getInvKey(r)));
        if(document.getElementById('selectAllInv')) document.getElementById('selectAllInv').checked = allChecked;
    }


    function getTransKey(r) { return `${r.date || ''}|${r.code}|${r.name}|${r.spec || ''}|${r.type || ''}|${r.qty}|${r.project}`; }
    function updateTransCountUI() { let btn = document.getElementById('btnTransSelectedCount'); let badge = document.getElementById('countTransSelectedBadge'); if (selectedTransKeys.size > 0) { btn.style.display = 'inline-block'; badge.innerText = selectedTransKeys.size; } else { btn.style.display = 'none'; } }
    function toggleTransSel(checkbox, key) { if (checkbox.checked) selectedTransKeys.add(key); else selectedTransKeys.delete(key); updateTransCountUI(); let allChecked = currentTransDetailData.length > 0 && currentTransDetailData.every(r => selectedTransKeys.has(getTransKey(r))); if(document.getElementById('selectAllTrans')) document.getElementById('selectAllTrans').checked = allChecked; }
    function toggleSelectAllTrans(source) { let isChecked = source.checked; currentTransDetailData.forEach(r => { let key = getTransKey(r); if (isChecked) selectedTransKeys.add(key); else selectedTransKeys.delete(key); }); document.querySelectorAll('.trans-checkbox').forEach(cb => cb.checked = isChecked); updateTransCountUI(); }
    function clearTransSelection() { selectedTransKeys.clear(); if(document.getElementById('selectAllTrans')) document.getElementById('selectAllTrans').checked = false; updateTransCountUI(); filterTransactionData(); }
    function toggleTransThick(cb) { if(cb.checked) selectedTransThick.add(cb.value); else selectedTransThick.delete(cb.value); updateTransThickLabel(); filterTransactionData('THICK'); }
    function toggleAllTransThick(source) { let isChecked = source.checked; document.querySelectorAll('.chk-thick-trans').forEach(cb => { cb.checked = isChecked; if(isChecked) selectedTransThick.add(cb.value); else selectedTransThick.delete(cb.value); }); updateTransThickLabel(); filterTransactionData('THICK'); }
    function updateTransThickLabel() { let btn = document.getElementById('btnTransThick'); if (!btn) return; if (selectedTransThick.size === 0) btn.innerHTML = '-- Tất cả --'; else btn.innerHTML = `Đã chọn (${selectedTransThick.size})`; }

    function generateDerivedNhapData() {
        let map = {}; let pSelected = document.getElementById('projectFilter').value;
        rawInvData.forEach(r => {
            // Thêm 1 dòng chặn lọc Tấm/Hình ở đây:
            if (!isMatchSteelType(r)) return;

            if (pSelected !== 'ALL' && r.project !== pSelected) return;
            let key = `${r.code}|${r.name}|${r.batch}|${r.project}`; 
            if (!map[key]) map[key] = { code: r.code, name: r.name, spec: r.batch, unit: r.unit || 'KG', altUnit: r.altUnit || 'Tấm', project: r.project, ton: 0, xuat: 0, altTon: 0, altXuat: 0 };
            map[key].ton += r.qty; map[key].altTon += (r.altQty || 0);
        });
        currentData.forEach(r => {
            let logic = getTransactionLogic(r.qty, r.type);
            if (logic.out > 0) {
                let key = `${r.code}|${r.name}|${r.spec}|${r.project}`;
                if (!map[key]) map[key] = { code: r.code, name: r.name, spec: r.spec, unit: r.unit || 'KG', altUnit: r.altUnit || 'Tấm', project: r.project, ton: 0, xuat: 0, altTon: 0, altXuat: 0 };
                map[key].xuat += logic.out; map[key].altXuat += (Math.abs(r.altQty) || 0);
            }
        });
        let res = [];
        for (let k in map) {
            let item = map[k]; let nhap = item.ton + item.xuat; let altNhap = item.altTon + item.altXuat;
            if (nhap > 0) res.push({ code: item.code, name: item.name, spec: item.spec, qty: nhap, unit: item.unit, altQty: altNhap, altUnit: item.altUnit, project: item.project });
        }
        return res;
    }

    function openTransactionModal(type) {
        currentTransType = type; document.getElementById('searchTrans').value = ''; selectedTransThick.clear(); updateTransThickLabel(); clearTransSelection(); 
        let header = document.getElementById('transModalHeader'); let title = document.getElementById('transModalLabel'); let dateMode = document.getElementById('dateMode').value;
        if (type === 'NHAP') {
            header.style.background = "linear-gradient(135deg, #10b981, #059669)";
            if (dateMode === 'all') { title.innerHTML = '<i class="fa-solid fa-arrow-right-to-bracket me-2"></i> TỔNG HỢP NHẬP (TỒN + XUẤT)'; rawTransDetailData = generateDerivedNhapData(); } 
            else { title.innerHTML = '<i class="fa-solid fa-arrow-right-to-bracket me-2"></i> NHẬT KÝ THÉP NHẬP (TRONG KỲ)'; rawTransDetailData = currentData.filter(r => getTransactionLogic(r.qty, r.type).in > 0).map(r => ({ date: r.date, code: r.code, name: r.name, spec: r.spec, qty: Math.abs(r.qty), unit: r.unit, altQty: Math.abs(r.altQty || 0), altUnit: r.altUnit, project: r.project, type: r.type })); }
        } else {
            header.style.background = "linear-gradient(135deg, #e53e3e, #c53030)";
            title.innerHTML = '<i class="fa-solid fa-arrow-right-from-bracket me-2"></i> BẢNG NHẬT KÝ THÉP XUẤT';
            rawTransDetailData = currentData.filter(r => getTransactionLogic(r.qty, r.type).out > 0).map(r => ({ date: r.date, code: r.code, name: r.name, spec: r.spec, qty: Math.abs(r.qty), unit: r.unit, altQty: Math.abs(r.altQty || 0), altUnit: r.altUnit, project: r.project, type: r.type }));
        }
        filterTransactionData(); transModalInstance.show();
    }

    function filterTransactionData(source = 'OTHER') {
        let searchText = document.getElementById('searchTrans').value.toLowerCase().trim(); 
        let projFilter = document.getElementById('filterTransProject').value; 
        let specFilter = document.getElementById('filterTransSpec').value;
        
        // 1. Lọc cơ sở theo Thanh tìm kiếm
        let baseData = rawTransDetailData.filter(item => 
            (item.code && item.code.toLowerCase().includes(searchText)) || 
            (item.name && item.name.toLowerCase().includes(searchText))
        );

        // 2. Tạo các luật kiểm tra riêng biệt
        const checkProj = (item) => projFilter === 'ALL' || item.project === projFilter;
        const checkSpec = (item) => specFilter === 'ALL' || item.spec === specFilter;
        const checkThick = (item) => selectedTransThick.size === 0 || selectedTransThick.has(extractThickness(item.name));

        // 3. Xây dựng lại Dropdown (Luôn cập nhật Dự Án và Quy Cách)
        
        // --- Cập nhật Dropdown Dự Án ---
        let projOptions = new Set();
        baseData.filter(item => checkSpec(item) && checkThick(item)).forEach(item => { if(item.project) projOptions.add(item.project); });
        let pSelect = document.getElementById('filterTransProject'); 
        if ($.fn.select2 && $(pSelect).hasClass("select2-hidden-accessible")) {
            $(pSelect).select2('destroy');
        }
        pSelect.innerHTML = '<option value="ALL">-- Tất cả --</option>'; 
        Array.from(projOptions).sort().forEach(p => pSelect.innerHTML += `<option value="${p}">${p}</option>`); 
        if (projOptions.has(projFilter)) pSelect.value = projFilter;
        if ($.fn.select2) {
            $(pSelect).select2({ dropdownParent:$('#transactionModal') })
                      .on('select2:select', function() { this.dispatchEvent(new Event('change')); });
        }

        // --- Cập nhật Dropdown Quy Cách ---
        let specOptions = new Set();
        baseData.filter(item => checkProj(item) && checkThick(item)).forEach(item => { if(item.spec) specOptions.add(item.spec); });
        let sSelect = document.getElementById('filterTransSpec'); 
        if ($.fn.select2 && $(sSelect).hasClass("select2-hidden-accessible")) {
            $(sSelect).select2('destroy');
        }
        sSelect.innerHTML = '<option value="ALL">-- Tất cả --</option>'; 
        Array.from(specOptions).sort().forEach(s => sSelect.innerHTML += `<option value="${s}">${s}</option>`); 
        if (specOptions.has(specFilter)) sSelect.value = specFilter;
        if ($.fn.select2) {
            $(sSelect).select2({ dropdownParent:$('#transactionModal') })
                      .on('select2:select', function() { this.dispatchEvent(new Event('change')); });
        }

        // Chỉ KHÔNG cập nhật menu Độ dày nếu người dùng đang thao tác click trên chính nó (tránh bị giật menu)
        if (source !== 'THICK') {
            let thickOptions = new Set();
            baseData.filter(item => checkProj(item) && checkSpec(item)).forEach(item => { 
                let t = extractThickness(item.name); if (t) thickOptions.add(t); 
            });
            let thickArr = Array.from(thickOptions).sort((a,b) => parseFloat(a) - parseFloat(b)); 
            let menuTransThick = document.getElementById('menuTransThick');
            let thickHtml = `<li><div class="form-check custom-check px-3 py-2 border-bottom bg-light"><input class="form-check-input border-secondary shadow-sm" type="checkbox" id="chk-thick-trans-all" onchange="toggleAllTransThick(this)"><label class="form-check-label w-100 fw-bold text-danger" style="cursor:pointer;" for="chk-thick-trans-all"><i class="fa-solid fa-check-double me-1"></i>Chọn / Bỏ chọn Tất cả</label></div></li>`;
            thickArr.forEach(t => { 
                let isChecked = selectedTransThick.has(t) ? 'checked' : ''; 
                thickHtml += `<li><div class="form-check custom-check px-4 py-2 border-bottom"><input class="form-check-input shadow-sm chk-thick-trans border-warning" type="checkbox" value="${t}" id="chk-thick-trans-${t}" onchange="toggleTransThick(this)" ${isChecked}><label class="form-check-label w-100 text-dark fw-bold" style="cursor:pointer;" for="chk-thick-trans-${t}">${t}</label></div></li>`; 
            });
            menuTransThick.innerHTML = thickHtml; updateTransThickLabel();
        }
        
        // 4. Áp dụng toàn bộ màng lọc để xuất ra bảng
        currentTransDetailData = baseData.filter(item => checkProj(item) && checkSpec(item) && checkThick(item));
        
        let tbody = document.getElementById('transTableBody'); let thead = document.getElementById('transTableHead'); let htmlStr = ''; let totalQty = 0;
        const chkHead = `<th class="text-center" style="width: 40px;"><input class="form-check-input border-secondary shadow-sm" type="checkbox" id="selectAllTrans" onchange="toggleSelectAllTrans(this)" title="Chọn/Bỏ chọn tất cả"></th>`;

        if (currentTransType === 'NHAP') {
            let dateMode = document.getElementById('dateMode').value;
            if (dateMode === 'all') {
                thead.innerHTML = `<tr>${chkHead}<th class="text-center">Mã VT</th><th>Tên Vật Tư</th><th class="text-center">Quy Cách</th><th class="text-center">K.Lượng Nhập</th><th class="text-center">ĐVT</th><th class="text-center">S.Lượng</th><th class="text-center">ĐVT2</th><th class="text-center">Dự Án</th></tr>`;
                currentTransDetailData.forEach(r => { 
                    totalQty += r.qty; let key = getTransKey(r); let isChecked = selectedTransKeys.has(key) ? 'checked' : ''; 
                    
                    // --- SỬA Ở ĐÂY: GỌI HÀM LÀM SẠCH VÀ TÍNH TỰ ĐỘNG ---
                    let displayAltQty = getCleanAltQty(r.name, r.spec, r.altQty, r.qty);
                    
                    htmlStr += `<tr><td class="text-center align-middle"><input class="form-check-input border-secondary shadow-sm trans-checkbox" type="checkbox" style="width:1.2rem; height:1.2rem; cursor:pointer;" onchange="toggleTransSel(this, '${key}')" value="${key}" ${isChecked}></td><td class="text-center align-middle"><span class="badge bg-secondary">${r.code}</span></td><td class="fw-bold text-primary align-middle text-center">${r.name}</td><td class="text-center align-middle"><small class="fw-bold bg-light border p-1 rounded">${r.spec || 'N/A'}</small></td><td class="text-center fw-bold text-success fs-6 align-middle">${fmt(r.qty)}</td><td class="text-center align-middle">${r.unit || 'KG'}</td><td class="text-center fw-bold text-warning fs-6 align-middle">${fmt(displayAltQty)}</td><td class="text-center align-middle">${r.altUnit||'Tấm'}</td><td class="fw-bold text-dark text-center align-middle">${r.project}</td></tr>`; 
                });
            } else {
                let internalTheadHtml = `<tr>${chkHead}<th class="text-center">Ngày</th><th class="text-center">Mã VT</th><th class="text-center">Tên Vật Tư</th><th class="text-center">Quy Cách</th><th class="text-center">K.Lượng Nhập</th><th class="text-center">ĐVT</th><th class="text-center">S.Lượng</th><th class="text-center">ĐVT2</th><th class="text-center">Dự Án</th></tr>`;
                thead.innerHTML = internalTheadHtml;
                currentTransDetailData.forEach(r => { 
                    totalQty += r.qty; let key = getTransKey(r); let isChecked = selectedTransKeys.has(key) ? 'checked' : ''; 
                    
                    // --- SỬA Ở ĐÂY: GỌI HÀM LÀM SẠCH VÀ TÍNH TỰ ĐỘNG ---
                    let displayAltQty = getCleanAltQty(r.name, r.spec, r.altQty, r.qty);
                    
                    htmlStr += `<tr><td class="text-center align-middle"><input class="form-check-input border-secondary shadow-sm trans-checkbox" type="checkbox" style="width:1.2rem; height:1.2rem; cursor:pointer;" onchange="toggleTransSel(this, '${key}')" value="${key}" ${isChecked}></td><td class="text-center align-middle text-nowrap">${r.date}</td><td class="text-center align-middle"><span class="badge bg-secondary">${r.code}</span></td><td class="fw-bold text-primary align-middle text-center">${r.name}</td><td class="text-center align-middle"><small class="fw-bold bg-light border p-1 rounded">${r.spec || 'N/A'}</small></td><td class="text-center fw-bold text-success fs-6 align-middle">${fmt(r.qty)}</td><td class="text-center align-middle">${r.unit || 'KG'}</td><td class="text-center fw-bold text-warning fs-6 align-middle">${fmt(displayAltQty)}</td><td class="text-center align-middle">${r.altUnit||'Tấm'}</td><td class="fw-bold text-dark text-center align-middle">${r.project}</td></tr>`; 
                });
            }
        } else {
            thead.innerHTML = `<tr>${chkHead}<th class="text-center">Ngày</th><th class="text-center">Mã VT</th><th class="text-center">Tên Vật Tư</th><th class="text-center">Quy Cách</th><th class="text-center text-warning">Bộ Phận Nhận (C)</th><th class="text-center">K.Lượng Xuất</th><th class="text-center">ĐVT</th><th class="text-center">S.Lượng</th><th class="text-center">ĐVT2</th><th class="text-center">Dự Án</th></tr>`;
            currentTransDetailData.forEach(r => { 
                totalQty += r.qty; let key = getTransKey(r); let isChecked = selectedTransKeys.has(key) ? 'checked' : ''; 
                
                // --- SỬA Ở ĐÂY: GỌI HÀM LÀM SẠCH VÀ TÍNH TỰ ĐỘNG ---
                let displayAltQty = getCleanAltQty(r.name, r.spec, r.altQty, r.qty);
                
                htmlStr += `<tr><td class="text-center align-middle"><input class="form-check-input border-secondary shadow-sm trans-checkbox" type="checkbox" style="width:1.2rem; height:1.2rem; cursor:pointer;" onchange="toggleTransSel(this, '${key}')" value="${key}" ${isChecked}></td><td class="text-center align-middle text-nowrap">${r.date}</td><td class="text-center align-middle"><span class="badge bg-secondary">${r.code}</span></td><td class="fw-bold text-primary align-middle text-center">${r.name}</td><td class="text-center align-middle"><small class="fw-bold bg-light border p-1 rounded">${r.spec || 'N/A'}</small></td><td class="text-center align-middle fw-bold text-danger" style="font-size: 0.8rem;">${r.type || ''}</td><td class="text-center fw-bold text-danger fs-6 align-middle">${fmt(r.qty)}</td><td class="text-center align-middle">${r.unit || 'KG'}</td><td class="text-center fw-bold text-warning fs-6 align-middle">${fmt(displayAltQty)}</td><td class="text-center align-middle">${r.altUnit||'Tấm'}</td><td class="fw-bold text-dark text-center align-middle">${r.project}</td></tr>`; 
            });
        }
        
        if(currentTransDetailData.length === 0) htmlStr = `<tr><td colspan="10" class="text-center py-4 text-muted">Không có dữ liệu.</td></tr>`;
        tbody.innerHTML = htmlStr; document.getElementById('transRecordCount').innerHTML = `Đang hiện: <strong>${currentTransDetailData.length}</strong> dòng | Tổng: <strong class="${currentTransType === 'XUAT' ? 'text-danger' : 'text-success'}">${fmt(totalQty)}</strong> KG`;
        let allChecked = currentTransDetailData.length > 0 && currentTransDetailData.every(r => selectedTransKeys.has(getTransKey(r))); if(document.getElementById('selectAllTrans')) document.getElementById('selectAllTrans').checked = allChecked;
}

   function showProgressGrid() {
        document.getElementById('progressGridView').style.display = 'flex';
        document.getElementById('progressDetailView').style.display = 'none';
        document.getElementById('btnBackToGrid').style.display = 'none';
        
        let dateFilter = document.getElementById('filterProgressDate');
        let pdfBtn = document.getElementById('btnExportProgressPDF');
        if (dateFilter) dateFilter.style.display = 'none';
        if (pdfBtn) pdfBtn.style.display = 'none';

        let globalDateFilter = document.getElementById('filterGlobalProgressDate');
        let globalPdfBtn = document.getElementById('btnExportGlobalProgressPDF');
        
        if (globalDateFilter) {
            globalDateFilter.style.display = 'block';
            flatpickr("#filterGlobalProgressDate", { 
                dateFormat: "d/m/Y", 
                allowInput: true, 
                locale: "vn" 
            });
        }
        if (globalPdfBtn) globalPdfBtn.style.display = 'inline-block';

        let searchBox = document.getElementById('searchProgress');
        if (searchBox) searchBox.style.display = 'block';
        
        let statusFilterEl = document.getElementById('filterProgressStatus');
        // Chỉ hiện bộ lọc checkbox nếu KHÔNG phải ở tab Cấp Dư
        if (statusFilterEl) {
            if (currentProgressMode === 'OVER') {
                statusFilterEl.style.display = 'none';
            } else {
                statusFilterEl.style.display = 'flex';
            }
        }
        
        let gridView = document.getElementById('progressGridView');
        let pSelected = document.getElementById('projectFilter').value;
        let searchInput = searchBox ? searchBox.value.toLowerCase().trim() : "";
        
        let filteredData = rawProgressData.filter(r => isMatchSteelType(r) && (pSelected === 'ALL' || r.project === pSelected));

        let groups = {};
        filteredData.forEach(r => {
            let docKey = (r.colL || "") + "|" + (r.colM || "");
            if (docKey === "|") return;
            if (!groups[docKey]) {
                groups[docKey] = {
                    date: r.date || "-", colL: r.colL || "(Trống)", colM: r.colM || "(Trống)", project: r.project,
                    count: 0, totalQty: 0, totalProgQty: 0,
                    lastUpdated: r.lastUpdated || "",
                    hasOver: false, // Đánh dấu lệnh này có mã vật tư cấp dư
                    hasMissing: false // Đánh dấu lệnh này VẪN CÒN mã chưa cấp đủ
                };
            }
            groups[docKey].count++; groups[docKey].totalQty += (r.qty || 0); groups[docKey].totalProgQty += (r.progQty || 0);
            
            // --- ĐỒNG BỘ LOGIC TÍNH MAX QTY TỪ BẢNG CHI TIẾT ---
            let manualPcs = (r.manualQty !== null && r.manualQty !== undefined && r.manualQty > 0) ? parseFloat(r.manualQty) : null;
            let isAltUnitKG = (r.altUnit || '').toUpperCase().trim() === 'KG';
            let hasConversion = (r.hsqd > 0) && !isAltUnitKG;

            let baseKg = hasConversion ? (r.qty * r.hsqd) : (r.qtyKG > 0 ? r.qtyKG : r.qty);
            let basePcs = hasConversion ? r.qty : 0;

            let reqPcs = manualPcs !== null ? manualPcs : basePcs;
            let maxInputQty = reqPcs > 0 ? reqPcs : baseKg;

            let pQty = parseFloat(r.progQty) || 0;
            
            // So sánh dựa trên maxInputQty (đã tính số lượng quy đổi) thay vì r.qty gốc
            if (pQty > maxInputQty && maxInputQty > 0) groups[docKey].hasOver = true;
            if (pQty < maxInputQty && maxInputQty > 0) groups[docKey].hasMissing = true;
            
            if (r.lastUpdated) groups[docKey].lastUpdated = r.lastUpdated; 
        });

        let htmlStr = '';
        let groupKeys = Object.keys(groups);
        
        groupKeys = groupKeys.filter(k => {
            let g = groups[k];
            
            // Phiếu CHỈ bị xem là "Cấp Dư Tổng Hợp" KHI VÀ CHỈ KHI:
            // Có mã dư (hasOver) VÀ Không còn mã nào thiếu (hasMissing = false)
            let isMovedToOverTab = g.hasOver && !g.hasMissing;

            if (currentProgressMode === 'OVER') {
                if (!isMovedToOverTab) return false;
            } else {
                // Nếu đang ở tab Tiến độ Bình thường, CHỈ ẨN những phiếu đã đủ điều kiện chuyển hẳn qua tab Cấp Dư
                if (isMovedToOverTab) return false;

                let chkCompleted = document.getElementById('chkCompleted') ? document.getElementById('chkCompleted').checked : false;
                let chkAll = document.getElementById('chkAll') ? document.getElementById('chkAll').checked : false;
                
                let filterMode = "UNFINISHED"; 
                if (chkAll) filterMode = "ALL";
                else if (chkCompleted) filterMode = "COMPLETED";

                // Phiếu được gọi là Hoàn thành khi không còn mã nào thiếu
                let isCompleted = !g.hasMissing;

                if (filterMode === 'UNFINISHED' && isCompleted) return false;
                if (filterMode === 'COMPLETED' && !isCompleted) return false;
            }

            if (searchInput) {
                return g.date.toLowerCase().includes(searchInput) || 
                       g.colL.toLowerCase().includes(searchInput) || 
                       g.colM.toLowerCase().includes(searchInput) || 
                       (g.project && g.project.toLowerCase().includes(searchInput));
            }
            return true;
        });
        
        if (groupKeys.length === 0) {
            gridView.innerHTML = '<div class="col-12 text-center py-5"><h5 class="text-secondary"><i class="fa-solid fa-box-open me-2"></i>Không có phiếu/lệnh nào cho bộ lọc này.</h5></div>';
            return;
        }

        groupKeys.sort((a, b) => {
            let gA = groups[a];
            let gB = groups[b];
            let isOverA = (gA.totalProgQty > gA.totalQty && gA.totalQty > 0) ? 1 : 0;
            let isOverB = (gB.totalProgQty > gB.totalQty && gB.totalQty > 0) ? 1 : 0;
            return isOverB - isOverA; 
        });

        groupKeys.forEach(k => {
            let g = groups[k];
            let safeKey = k.replace(/'/g, "\\'").replace(/"/g, "&quot;");
            
            let isOverAllocated = g.hasOver; // Dùng cờ hasOver đã đánh dấu
            let isExactlyCompleted = !g.hasMissing; // Phiếu hoàn thành khi KHÔNG CÒN mã thiếu

            let badgeHtml = ''; 
            let qtyColor = 'text-danger';
            
            /* Giao diện 2.5D cho Tiến độ */
            let cardBorder = 'border: 1px solid #fcd34d; border-bottom: 5px solid #d97706; box-shadow: var(--shadow-raised);';
            let headerClass = 'bg-warning text-dark';
            let dateBadgeColor = 'text-dark';

            if (isOverAllocated) {
                badgeHtml = `<span class="badge bg-danger shadow position-absolute" style="top: -12px; right: -4px; font-size: 0.75rem; border: 2px solid white; z-index: 10;"><i class="fa-solid fa-triangle-exclamation me-1"></i>Cấp Dư</span>`;
                cardBorder = 'border: 1px solid #ef4444; border-bottom: 5px solid #b91c1c; box-shadow: 0 10px 20px rgba(220,53,69,0.2);'; 
                headerClass = 'bg-danger text-white'; 
                dateBadgeColor = 'text-danger'; 
            } else if (isExactlyCompleted) {
                badgeHtml = `<span class="badge bg-success shadow position-absolute" style="top: -12px; right: -4px; font-size: 0.75rem; border: 2px solid white; z-index: 10;"><i class="fa-solid fa-check-double me-1"></i>Hoàn thành</span>`;
                qtyColor = 'text-success';
                cardBorder = 'border: 1px dashed #10b981; border-bottom: 3px solid #059669; box-shadow: none; opacity: 0.9;';
            }

            htmlStr += `
            <div class="col-sm-6 col-md-4 col-lg-3 position-relative pt-2">
                ${badgeHtml}
                <div class="card h-100 rounded-4" style="cursor: pointer; transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1); ${cardBorder}" onclick="showProgressDetail('${safeKey}')" onmouseover="this.style.transform='translateY(-4px)'; this.style.borderBottomWidth='7px';" onmouseout="this.style.transform='translateY(0)'; this.style.borderBottomWidth='${isExactlyCompleted ? '3px' : '5px'}';">
                    <div class="card-header ${headerClass} fw-bold py-3 px-3 d-flex justify-content-between align-items-center border-bottom-0 rounded-top-4">
                        <span class="text-truncate fs-5" title="Phiếu: ${g.colL}"><i class="fa-solid fa-file-invoice me-2"></i>P: ${g.colL}</span>
                        <span class="badge bg-white ${dateBadgeColor} shadow-sm" style="font-size: 0.7rem;"><i class="fa-regular fa-calendar me-1"></i>${g.date}</span>
                    </div>
                    <div class="card-body p-3 bg-white d-flex flex-column justify-content-between pt-0">
                        <div class="mt-3">
                            <div class="mb-2 text-secondary text-truncate" style="font-size: 0.9rem;" title="Lệnh: ${g.colM}"><i class="fa-solid fa-hashtag me-1"></i> Lệnh: <strong class="text-dark">${g.colM}</strong></div>
                            <div class="mb-2 text-secondary text-truncate" style="font-size: 0.9rem;" title="${g.project}"><i class="fa-solid fa-building me-1"></i> Dự án: <strong class="text-primary">${g.project}</strong></div>
                            
                            <div class="text-secondary text-truncate mt-3 bg-slate-50 p-2 rounded border shadow-sm" style="font-size: 0.8rem;">
                                <i class="fa-solid fa-clock-rotate-left me-1"></i> Cấp gần nhất: 
                                <strong class="${g.lastUpdated ? 'text-success' : 'text-danger'}">${g.lastUpdated || 'Chưa cấp phát'}</strong>
                            </div>
                        </div>
                        <div class="d-flex justify-content-between align-items-center mt-3 pt-3 border-top">
                            <span class="badge bg-secondary">${g.count} Mã VT</span>
                            <span class="${qtyColor} fw-bold fs-6">Tổng SL: ${fmt(g.totalQty)}</span>
                        </div>
                    </div>
                </div>
            </div>`;
        });
        gridView.innerHTML = htmlStr;
    }

    function showProgressDetail(groupKey) {
        document.getElementById('progressGridView').style.display = 'none';
        document.getElementById('progressDetailView').style.display = 'block';
        document.getElementById('btnBackToGrid').style.display = 'inline-block';
        
        let dateFilter = document.getElementById('filterProgressDate');
        let pdfBtn = document.getElementById('btnExportProgressPDF');
        if (dateFilter) {
            dateFilter.style.display = 'block';
            dateFilter.value = ''; 
            flatpickr("#filterProgressDate", { 
                dateFormat: "d/m/Y", allowInput: true, locale: "vn"
            });
        }
        if (pdfBtn) pdfBtn.style.display = 'inline-block';

        let globalDateFilter = document.getElementById('filterGlobalProgressDate');
        let globalPdfBtn = document.getElementById('btnExportGlobalProgressPDF');
        if (globalDateFilter) globalDateFilter.style.display = 'none';
        if (globalPdfBtn) globalPdfBtn.style.display = 'none';

        let searchBox = document.getElementById('searchProgress');
        if (searchBox) searchBox.style.display = 'none'; 
        
        let statusFilterEl = document.getElementById('filterProgressStatus');
        if (statusFilterEl) statusFilterEl.style.display = 'none';

        let pSelected = document.getElementById('projectFilter').value;
        let filteredData = rawProgressData.filter(r => {
            if (!isMatchSteelType(r)) return false; // <-- Chặn lọc Tấm/Hình
            return (pSelected === 'ALL' || r.project === pSelected);
        });
        let detailItems = filteredData.filter(r => {
            let k = (r.colL || "") + "|" + (r.colM || "");
            return k === groupKey;
        });

        let firstItem = detailItems[0] || {};
        document.getElementById('progressTitle').innerHTML = `<i class="fa-solid fa-list-check me-2"></i>PHIẾU: <span class="text-dark">${firstItem.colL || '-'}</span> | LỆNH: <span class="text-dark">${firstItem.colM || '-'}</span> <span class="badge bg-white text-dark ms-2 border shadow-sm"><i class="fa-regular fa-calendar me-1"></i> ${firstItem.date || '-'}</span>`;

        // --- XỬ LÝ ẨN/HIỆN CỘT KHẤU TRỪ TRÊN TIÊU ĐỀ ---
        let theadTr = document.querySelector('#progressDetailView thead tr');
        let extraTh = document.getElementById('th-deduction');
        if (currentProgressMode === 'OVER') {
            if (!extraTh) theadTr.insertAdjacentHTML('beforeend', '<th id="th-deduction" class="text-center bg-danger text-white border-start border-light" style="width: 180px;">Xử Lý Khấu Trừ</th>');
        } else {
            if (extraTh) extraTh.remove();
        }

        let tableBody = document.getElementById('progressTableBody');
        let htmlStr = '';

          detailItems.forEach(item => {
            // --- LOGIC ĐỌC SỐ LƯỢNG TỪ CỘT J (manualQty) ---
            let manualPcs = (item.manualQty !== null && item.manualQty !== undefined && item.manualQty > 0) ? parseFloat(item.manualQty) : null;
            
            // Xóa chữ [SL:...] rác có thể còn sót lại ở Cột O cũ nếu có
            let colO_text = (item.colO || '').replace(/\[SL:\s*(\d+(?:\.\d+)?)]/g, '').trim();

            let isAltUnitKG = (item.altUnit || '').toUpperCase().trim() === 'KG';
            let hasConversion = (item.hsqd > 0) && !isAltUnitKG;

            let baseKg = hasConversion ? (item.qty * item.hsqd) : (item.qtyKG > 0 ? item.qtyKG : item.qty); 
            let basePcs = hasConversion ? item.qty : 0;

            let reqPcs = manualPcs !== null ? manualPcs : basePcs;
            let maxInputQty = reqPcs > 0 ? reqPcs : baseKg; 
            let inputUnit = reqPcs > 0 ? (isAltUnitKG ? 'Tấm' : (item.altUnit || 'Tấm')) : 'KG';

            // --- GIAO DIỆN CỘT YÊU CẦU ---
            let reqDisplay = `${fmt(baseKg)} <br>`;
            if (reqPcs > 0) {
                reqDisplay += `<span class="text-danger fw-bold" id="lbl-req-pcs-${item.uniqueKey}">(${fmt(reqPcs)} ${inputUnit})</span>`;
            } else {
                reqDisplay += `<span class="text-muted small" id="lbl-req-pcs-${item.uniqueKey}">(Chưa có SL)</span>`;
            }

            // --- GIAO DIỆN CỘT QUY ĐỔI ---
            let syncHtml = '';
            if (!hasConversion) {
                syncHtml = `
                    <div class="input-group input-group-sm shadow-sm" style="width: 105px; margin: 0 auto;">
                        <input type="number" id="sync-val-${item.uniqueKey}" class="form-control text-center px-1 border-primary text-primary" value="${manualPcs || ''}" placeholder="Nhập SL..." style="font-weight: bold;">
                        <button class="btn btn-primary px-2" onclick="applyManualSync('${item.uniqueKey}', 'Tấm')" title="Đồng bộ quy đổi"><i class="fa-solid fa-rotate"></i></button>
                    </div>`;
            } else {
                syncHtml = `<span class="text-success small fw-bold"><i class="fa-solid fa-check"></i> Có sẵn</span>`;
            }

            // Dọn dẹp [SL:x] ra khỏi ô nhập Vị trí Xưởng để người dùng không bị rối
            let cleanColO = colO_text.replace(/\[SL:\s*(\d+(?:\.\d+)?)]/g, '').trim();

            let isDone = (item.progQty >= maxInputQty && maxInputQty > 0);
            let badgeStatus = isDone ? '<span class="badge bg-success">Hoàn thành</span>' : '<span class="badge bg-warning text-dark">Chưa xong</span>';
            let inputColor = isDone ? '#198754' : '#0dcaf0';
            let textClass = isDone ? 'text-success' : 'text-info';
            
            if (item.progQty > maxInputQty && maxInputQty > 0) {
                badgeStatus = '<span class="badge bg-danger shadow-sm"><i class="fa-solid fa-triangle-exclamation me-1"></i>Cấp Dư</span>';
                inputColor = '#dc3545';
                textClass = 'text-danger';
            }
            
            let lastUpdatedUI = item.lastUpdated 
                ? `<span class="badge bg-light text-success border border-success shadow-sm" style="font-size: 0.75rem;"><i class="fa-regular fa-clock me-1"></i>${item.lastUpdated}</span>` 
                : `<span class="badge bg-light text-secondary border">-</span>`;
            
            // --- TẠO GIAO DIỆN CỘT KHẤU TRỪ DÀNH RIÊNG CHO TAB CẤP DƯ ---
            let extraTd = '';
            if (currentProgressMode === 'OVER') {
                let pQty = parseFloat(item.progQty) || 0;
                let rQty = maxInputQty; // Lấy Max Qty đã quy đổi làm gốc

                if (pQty > rQty && rQty > 0) {
                    let overQty = pQty - rQty;
                    let availablePhieus = getAvailablePhieuBu(item.code, item.colL, item.project, item.date);

                    if (availablePhieus.length > 0) {
                        let options = availablePhieus.map(p => `<option value="${p.uniqueKey}">P:${p.colL} | L:${p.colM} - ${p.project}</option>`).join('');
                        extraTd = `
                        <td class="text-center bg-danger bg-opacity-10 border-start border-danger" style="min-width: 170px;">
                            <div class="d-flex flex-column gap-1 p-1">
                                <span class="badge bg-danger shadow-sm mb-1" title="Tổng lượng đang dư">Dư tối đa: ${fmt(overQty)}</span>
                                <input type="number" id="input-bu-${item.uniqueKey}" class="form-control form-control-sm border-danger fw-bold text-center text-danger shadow-sm" value="${overQty}" max="${overQty}" min="0.01" step="0.01" title="Nhập số lượng bạn muốn chuyển đi">
                                
                                <select class="form-select form-select-sm border-danger text-danger fw-bold shadow-sm" id="select-bu-${item.uniqueKey}">
                                    <option value="">- Chọn Phiếu bù -</option>
                                    ${options}
                                </select>
                                <button class="btn btn-sm btn-danger fw-bold w-100 shadow-sm" onclick="applyDeduction('${item.uniqueKey}', '${item.code}', ${overQty})">
                                    <i class="fa-solid fa-right-left me-1"></i> Chuyển Bù
                                </button>
                            </div>
                        </td>`;
                    } else {
                        extraTd = `
                        <td class="text-center bg-danger bg-opacity-10 border-start border-danger align-middle p-2" style="min-width: 170px;">
                            <span class="badge bg-danger shadow-sm mb-2 fs-6">Đang dư: ${fmt(overQty)}</span><br>
                            <span class="text-secondary small fw-bold" style="line-height: 1.2; display: block;">
                                <i class="fa-solid fa-ban text-danger me-1"></i>Hệ thống chưa có Phiếu/Lệnh nào ở tương lai cần mã VT này để bù sang.
                            </span>
                        </td>`;
                    }
                } else {
                    extraTd = `<td class="text-center bg-danger bg-opacity-10 border-start border-danger align-middle"><span class="text-muted small">-</span></td>`;
                }
            }

            htmlStr += `
            <tr class="align-middle">
                <td class="text-center fw-bold text-dark">${item.date}</td>
                <td class="text-center text-nowrap">${lastUpdatedUI}</td>
                <td class="text-center"><span class="badge bg-secondary">${item.code}</span></td>
                <td class="fw-bold text-primary">${item.name}</td>
                <td><small class="bg-white border p-1 rounded fw-bold">${item.spec}</small></td>
                
                <td class="text-end fw-bold text-dark" style="font-size: 1.1em;">${reqDisplay}</td>
                <td class="text-center">${syncHtml}</td>

                <td class="text-center">
                    <input type="number" id="prog-input-${item.uniqueKey}" class="form-control form-control-sm text-center fw-bold ${textClass} input-prog shadow-sm" style="width: 80px; margin: 0 auto; border-color: ${inputColor}; background-color: #e9ecef; cursor: not-allowed;" value="${item.progQty}" data-key="${item.uniqueKey}" data-coll="${item.colL}" data-colm="${item.colM}" data-code="${item.code}" data-spec="${item.spec}" data-name="${item.name}" data-project="${item.project}" onchange="updateRowStatus(this, ${maxInputQty}, '${item.uniqueKey}')" readonly>
                </td>
                <td class="text-center">
                    <input type="text" id="colo-${item.uniqueKey}" class="form-control form-control-sm text-center border-secondary input-colo shadow-sm" placeholder="..." value="${cleanColO}" data-raw="${colO_text}">
                </td>
                <td class="text-center">
                    <div class="input-group input-group-sm shadow-sm" style="min-width: 140px;">
                        <input type="text" id="loc-input-${item.uniqueKey}" class="form-control text-center border-secondary input-colp" placeholder="Vị trí..." value="${item.colP || ''}">
                        <button class="btn btn-outline-primary fw-bold px-2" type="button" onclick="openAllocationModal('${item.uniqueKey}', '${item.code}', ${maxInputQty}, ${item.progQty})" title="Chọn nhiều vị trí xuất">
                            <i class="fa-solid fa-boxes-stacked"></i>
                        </button>
                    </div>
                </td>
                <td class="text-center">${item.unit}</td>
                <td class="text-center" id="status-row-${item.uniqueKey}">${badgeStatus}</td>
                <td><small class="text-muted">${item.project}</small></td>
                ${extraTd}
            </tr>
            `;
        });
        tableBody.innerHTML = htmlStr;
    }

    function updateRowStatus(input, maxQty, uniqueKey) {
        let val = parseFloat(input.value) || 0;
        let badgeContainer = document.getElementById(`status-row-${uniqueKey}`);
        
        input.classList.remove('text-info', 'text-success', 'text-danger');
        
        if (val > maxQty && maxQty > 0) {
            badgeContainer.innerHTML = `<span class="badge bg-danger shadow-sm"><i class="fa-solid fa-triangle-exclamation me-1"></i>Cấp Dư</span>`;
            input.classList.add('text-danger'); input.style.borderColor = '#dc3545';
        } else if(val >= maxQty && maxQty > 0) {
            badgeContainer.innerHTML = `<span class="badge bg-success">Hoàn thành</span>`;
            input.classList.add('text-success'); input.style.borderColor = '#198754';
        } else {
            badgeContainer.innerHTML = `<span class="badge bg-warning text-dark">Chưa xong</span>`;
            input.classList.add('text-info'); input.style.borderColor = '#0dcaf0';
        }
    }

function saveProgress() {
    let btn = document.getElementById('btnSaveProgress'); 
    if (!btn || btn.disabled) return; 
    let defaultHtml = '<i class="fa-solid fa-floppy-disk me-1"></i> Lưu Tiến Độ';
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-1"></i> Đang lưu...'; btn.disabled = true;

    let updates = []; 
    let rows = document.querySelectorAll('#progressTableBody tr');

    rows.forEach(tr => {
        let progInput = tr.querySelector('.input-prog');
        let colOInput = tr.querySelector('.input-colo');
        let colPInput = tr.querySelector('.input-colp');

        if (progInput) {
            let uniqueKey = progInput.getAttribute('data-key');
            let pVal = parseFloat(progInput.value) || 0;
            let oVal = colOInput ? colOInput.value.trim() : "";
            let pLocVal = colPInput ? colPInput.value.trim() : "";
            
            // Đọc ô SL Quy đổi nếu có
            let syncInput = document.getElementById(`sync-val-${uniqueKey}`);
            let mVal = syncInput ? (parseFloat(syncInput.value) || null) : null;

            let originalProg = parseFloat(progInput.defaultValue) || 0;
            let originalP = colPInput ? colPInput.defaultValue.trim() : "";
            let originalO = colOInput ? colOInput.defaultValue.trim() : "";
            let originalM = syncInput ? (parseFloat(syncInput.defaultValue) || null) : null;

            // Đọc cờ ép lưu từ ô quy đổi
            let forceSave = syncInput ? (syncInput.getAttribute('data-changed') === 'true') : false;

            // Kiểm tra sự thay đổi
            if (!forceSave && pVal === originalProg && oVal === originalO && pLocVal === originalP && mVal === originalM) {
                return; 
            }

            // --- TÍNH TOÁN LỊCH SỬ CHÊNH LỆCH ---
            let historyLog = null;
            let diff = pVal - originalProg;
            if (diff !== 0) {
                let now = new Date();
                let timeStr = ("0" + now.getDate()).slice(-2) + "/" + ("0" + (now.getMonth() + 1)).slice(-2) + "/" + now.getFullYear() + " " + ("0" + now.getHours()).slice(-2) + ":" + ("0" + now.getMinutes()).slice(-2);
                let diffStr = diff > 0 ? `(+${diff})` : `(${diff})`;
                historyLog = `${timeStr} ${diffStr}`;
            }
            // -----------------------------------

            updates.push({
                uniqueKey: uniqueKey, 
                colL: progInput.getAttribute('data-coll'),
                colM: progInput.getAttribute('data-colm'), 
                code: progInput.getAttribute('data-code'),
                spec: progInput.getAttribute('data-spec'), 
                name: progInput.getAttribute('data-name'),
                project: progInput.getAttribute('data-project'),
                progQty: pVal,
                colO: oVal, 
                colP: pLocVal,
                manualQty: mVal,
                historyLog: historyLog
            });
        }
    });

    if (updates.length === 0) { 
        btn.classList.remove('btn-success'); btn.classList.add('btn-secondary');
        btn.innerHTML = '<i class="fa-solid fa-check-double me-1"></i> Không có thay đổi nào!'; 
        setTimeout(() => { 
            btn.classList.remove('btn-secondary'); btn.classList.add('btn-success');
            btn.innerHTML = defaultHtml; btn.disabled = false; 
        }, 2500);
        return; 
    }

    if (window.KhoThepAPI && KhoThepAPI.hasApiConfigured()) {
        KhoThepAPI.saveProgressToSheet(updates).then(res => {
            if (res === "SUCCESS") {
                updates.forEach(u => {
                    let pInp = document.querySelector(`.input-prog[data-key="${u.uniqueKey}"]`);
                    if (pInp) {
                        let tr = pInp.closest('tr');
                        let oInp = tr.querySelector('.input-colo');
                        let locInp = tr.querySelector('.input-colp');
                        let syncInp = document.getElementById(`sync-val-${u.uniqueKey}`);
                        
                        pInp.defaultValue = pInp.value;
                        if(locInp) locInp.defaultValue = locInp.value;
                        if(oInp) oInp.defaultValue = oInp.value;
                        if(syncInp) {
                            syncInp.defaultValue = syncInp.value;
                            syncInp.removeAttribute('data-changed');
                        }
                    }
                });

                btn.classList.remove('btn-success'); btn.classList.add('btn-primary');
                btn.innerHTML = '<i class="fa-solid fa-check me-1"></i> Đã Lưu Thành Công!';
                setTimeout(() => {
                    btn.classList.remove('btn-primary'); btn.classList.add('btn-success');
                    btn.innerHTML = defaultHtml; btn.disabled = false; 
                    refreshData(true); 
                }, 1500);
            } else {
                showAppToast("Lưu thất bại! Lỗi: " + res, "danger");
                btn.innerHTML = defaultHtml; btn.disabled = false; 
            }
        }).catch(err => {
            showAppToast("Lỗi thực thi mã: " + err.message, "danger");
            btn.innerHTML = defaultHtml; btn.disabled = false; 
        }); 
    } else {
        setTimeout(() => {
            btn.classList.remove('btn-success'); btn.classList.add('btn-primary');
            btn.innerHTML = '<i class="fa-solid fa-check me-1"></i> Đã Lưu (Mock)!';
            setTimeout(() => {
                btn.classList.remove('btn-primary'); btn.classList.add('btn-success');
                btn.innerHTML = defaultHtml; btn.disabled = false;
            }, 2000);
        }, 800);
    }
}


    function preprocessZ93Data() {
        let pairs = {};
        rawZ93Data.forEach(r => {
            let key = `${r.colL}_${r.colN}_${r.code}`;
            if (!pairs[key]) pairs[key] = { pos: null, neg: null };
            if (r.qty > 0) pairs[key].pos = r;
            else pairs[key].neg = r;
        });
        rawZ93Data.forEach(r => {
            let key = `${r.colL}_${r.colN}_${r.code}`;
            if (r.qty > 0) { r.partnerProject = pairs[key].neg ? pairs[key].neg.project : "Không rõ (Thiếu đối ứng)"; } 
            else { r.partnerProject = pairs[key].pos ? pairs[key].pos.project : "Không rõ (Thiếu đối ứng)"; }
        });
    }

    function backToZ93Grid() {
        let searchBox = document.getElementById('searchZ93'); if (searchBox) searchBox.value = "";
        let filterTypeEl = document.getElementById('filterZ93Type'); if (filterTypeEl) filterTypeEl.value = "ALL";
        showZ93Grid();
    }

    function goToZ93Detail(projectName) {
        let searchBox = document.getElementById('searchZ93'); if (searchBox) searchBox.value = "";
        let filterTypeEl = document.getElementById('filterZ93Type'); if (filterTypeEl) filterTypeEl.value = "ALL";
        showZ93Detail(projectName);
    }

    function showZ93Grid() {
        preprocessZ93Data();
        currentZ93Project = null;
        
        document.getElementById('z93GridView').style.display = 'flex';
        document.getElementById('z93DetailView').style.display = 'none';
        document.getElementById('btnBackToGridZ93').style.display = 'none';

        let filterDateZ93 = document.getElementById('filterZ93Date');
        let pdfBtnZ93 = document.getElementById('btnExportZ93PDF');
        if (filterDateZ93) filterDateZ93.style.display = 'none';
        if (pdfBtnZ93) pdfBtnZ93.style.display = 'none';
            
        let filterTypeEl = document.getElementById('filterZ93Type');
        if (filterTypeEl) filterTypeEl.style.display = 'none';

        let searchBox = document.getElementById('searchZ93');
        if (searchBox) { searchBox.style.display = 'block'; searchBox.placeholder = "Tìm Dự án..."; }
        
        document.getElementById('z93Title').innerHTML = '<i class="fa-solid fa-building-circle-arrow-right me-2"></i>TỔNG HỢP ĐIỀU CHUYỂN Z93 THEO DỰ ÁN';

        let gridView = document.getElementById('z93GridView');
        let pSelected = document.getElementById('projectFilter').value;
        let searchInput = searchBox ? searchBox.value.toLowerCase().trim() : "";
        
        let filteredData = rawZ93Data.filter(r => {
            // Thêm 1 dòng chặn lọc Tấm/Hình ở đây:
            if (!isMatchSteelType(r)) return false;
            
            // Lọc theo dự án
            if (pSelected !== 'ALL' && r.project !== pSelected) return false;
            
            return true;
        });

        let projects = {};
        filteredData.forEach(r => {
            let p = r.project || "Chưa xác định";
            if (!projects[p]) { projects[p] = { name: p, exportQty: 0, importQty: 0, exportCount: 0, importCount: 0 }; }
            if (r.qty > 0) { projects[p].exportQty += Math.abs(r.qty); projects[p].exportCount++; } 
            else { projects[p].importQty += Math.abs(r.qty); projects[p].importCount++; }
        });

        let htmlStr = '';
        let groupKeys = Object.keys(projects).sort();
        
        if (searchInput) { groupKeys = groupKeys.filter(k => k.toLowerCase().includes(searchInput)); }

        if (groupKeys.length === 0) {
            gridView.innerHTML = '<div class="col-12 text-center py-5"><h5 class="text-secondary"><i class="fa-solid fa-box-open me-2"></i>Không có dự án điều chuyển nào.</h5></div>';
            return;
        }

        groupKeys.forEach(k => {
            let p = projects[k];
            let safeKey = k.replace(/'/g, "\\'").replace(/"/g, "&quot;");

            /* Giao diện 2.5D cho Z93 Card */
            htmlStr += `
            <div class="col-sm-6 col-md-4 col-lg-3 position-relative pt-2">
                <div class="card h-100 rounded-4 shadow-sm" style="cursor: pointer; transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1); border: 1px solid #cbd5e1; border-bottom: 5px solid #6b46c1; box-shadow: var(--shadow-raised);" onclick="goToZ93Detail('${safeKey}')" onmouseover="this.style.transform='translateY(-4px)'; this.style.borderBottomWidth='7px';" onmouseout="this.style.transform='translateY(0)'; this.style.borderBottomWidth='5px';">
                    <div class="card-header bg-white text-dark fw-bold py-3 px-3 border-bottom-0 d-flex align-items-center rounded-top-4">
                        <i class="fa-solid fa-building text-primary fs-4 me-2"></i>
                        <span class="text-truncate text-wrap" style="line-height: 1.2; font-size: 0.95rem;" title="${p.name}">${p.name}</span>
                    </div>
                    <div class="card-body p-3 bg-white d-flex flex-column gap-2 pt-0">
                        <div class="d-flex justify-content-between align-items-center bg-white p-3 rounded-3 border shadow-sm mt-3">
                            <span class="text-secondary small fw-bold"><i class="fa-solid fa-arrow-up-right-from-square text-danger me-1"></i>Chuyển tồn</span>
                            <span class="fw-bold text-danger fs-6">${fmt(p.exportQty)} kg</span>
                        </div>
                        <div class="d-flex justify-content-between align-items-center bg-white p-3 rounded-3 border shadow-sm">
                            <span class="text-secondary small fw-bold"><i class="fa-solid fa-arrow-right-to-bracket text-success me-1"></i>Nhận về</span>
                            <span class="fw-bold text-success fs-6">${fmt(p.importQty)} kg</span>
                        </div>
                    </div>
                </div>
            </div>`;
        });
        
        gridView.innerHTML = htmlStr;
    }

    function showZ93Detail(projectName) {
        currentZ93Project = projectName;
        document.getElementById('z93GridView').style.display = 'none';
        document.getElementById('z93DetailView').style.display = 'block';
        document.getElementById('btnBackToGridZ93').style.display = 'inline-block';
        
        let filterDateZ93 = document.getElementById('filterZ93Date');
        let pdfBtnZ93 = document.getElementById('btnExportZ93PDF');
        
        if (filterDateZ93) {
            filterDateZ93.style.display = 'block';
            filterDateZ93.value = ''; 
            flatpickr("#filterZ93Date", { 
                dateFormat: "d/m/Y", 
                allowInput: true,
                locale: "vn"
            });
        }
        if (pdfBtnZ93) pdfBtnZ93.style.display = 'inline-block';

        let filterTypeEl = document.getElementById('filterZ93Type');
        if (filterTypeEl) filterTypeEl.style.display = 'inline-block';

        let searchBox = document.getElementById('searchZ93');
        if (searchBox) { searchBox.style.display = 'block'; searchBox.placeholder = "Tìm Phiếu, Vật tư..."; }

        let detailItems = rawZ93Data.filter(r => isMatchSteelType(r) && r.project === projectName);

        if (filterTypeEl && filterTypeEl.value === 'NHAN') {
            detailItems = detailItems.filter(r => r.qty < 0); 
        } else if (filterTypeEl && filterTypeEl.value === 'XUAT') {
            detailItems = detailItems.filter(r => r.qty > 0); 
        }

        let searchInput = searchBox ? searchBox.value.toLowerCase().trim() : "";
        if (searchInput) {
            detailItems = detailItems.filter(r => 
                (r.colL && r.colL.toLowerCase().includes(searchInput)) || 
                (r.colN && r.colN.toLowerCase().includes(searchInput)) || 
                (r.code && r.code.toLowerCase().includes(searchInput)) ||
                (r.name && r.name.toLowerCase().includes(searchInput))
            );
        }
        
        detailItems.sort((a, b) => {
            let diff = (a.colL || "").localeCompare(b.colL || "");
            if (diff !== 0) return diff;
            return (a.colN || "").localeCompare(b.colN || "");
        });

        document.getElementById('z93Title').innerHTML = `<i class="fa-solid fa-building me-2"></i>DỰ ÁN: <span class="text-primary">${projectName}</span>`;

        let tableBody = document.getElementById('z93TableBody');
        let htmlStr = '';

        detailItems.forEach(item => {
            let isExport = item.qty > 0; 
            let absQty = Math.abs(item.qty);
            let absAltQty = Math.abs(item.altQty || 0); 
            
            let typeBadge = isExport 
                ? `<span class="badge bg-danger shadow-sm"><i class="fa-solid fa-arrow-up-right-from-square me-1"></i>Xuất sang</span>`
                : `<span class="badge bg-success shadow-sm"><i class="fa-solid fa-arrow-right-to-bracket me-1"></i>Nhận từ</span>`;
            
            let qtyDisplay = isExport 
                ? `<span class="text-danger fw-bold">${fmt(absQty)}</span>` 
                : `<span class="text-success fw-bold">${fmt(absQty)}</span>`;

            let altQtyDisplay = isExport 
                ? `<span class="text-danger fw-bold">${fmt(absAltQty)} <small>${item.altUnit || ''}</small></span>` 
                : `<span class="text-success fw-bold">${fmt(absAltQty)} <small>${item.altUnit || ''}</small></span>`;
            
            let partnerDisplay = item.partnerProject || 'Không rõ';
            
            htmlStr += `
            <tr class="align-middle">
                <td class="text-center">${item.date}</td>
                <td class="text-center text-nowrap">
                    <div class="fw-bold text-dark">P: ${item.colL}</div>
                    <div class="text-secondary small">L: ${item.colN}</div>
                </td>
                <td class="text-center"><span class="badge bg-secondary">${item.code}</span></td>
                <td class="fw-bold text-primary text-wrap" style="min-width: 150px;">${item.name}<br><small class="text-secondary fw-normal bg-light px-2 py-1 rounded border">${item.spec}</small></td>
                <td class="text-center">${typeBadge}</td>
                <td class="fw-bold text-dark text-wrap" style="min-width: 150px;">${partnerDisplay}</td>
                <td class="text-end">${qtyDisplay}</td>
                <td class="text-end">${altQtyDisplay}</td>
            </tr>
            `;
        });
        tableBody.innerHTML = htmlStr;
    }

    function showIncomingGrid() {
        document.getElementById('incomingGridView').style.display = 'flex';
        document.getElementById('incomingDetailView').style.display = 'none';
        document.getElementById('btnBackToGridInc').style.display = 'none';
        
        let gridView = document.getElementById('incomingGridView');
        let pSelected = document.getElementById('projectFilter').value;
        let searchInput = document.getElementById('searchIncoming').value.toLowerCase().trim();
        
        let chkPending = document.getElementById('chkIncPending') ? document.getElementById('chkIncPending').checked : true;
        let chkAll = document.getElementById('chkIncAll') ? document.getElementById('chkIncAll').checked : false;

        let filteredData = rawIncomingData.filter(r => isMatchSteelType(r) && (pSelected === 'ALL' || r.project === pSelected));
        if (searchInput) {
            filteredData = filteredData.filter(r => 
                (r.po && r.po.toLowerCase().includes(searchInput)) || 
                (r.ib && r.ib.toLowerCase().includes(searchInput)) || 
                (r.code && r.code.toLowerCase().includes(searchInput)) ||
                (r.name && r.name.toLowerCase().includes(searchInput))
            );
        }

        let groups = {};
        filteredData.forEach(r => {
            let poKey = r.po || "CHƯA CÓ PO";
            if (!groups[poKey]) groups[poKey] = { po: poKey, date: r.date || "-", count: 0, totalQty: 0, totalRcvQty: 0, project: r.project };
            groups[poKey].count++; groups[poKey].totalQty += (r.qty || 0); groups[poKey].totalRcvQty += (r.rcvQty || 0);
        });

        let htmlStr = '';
        Object.keys(groups).forEach(k => {
            let g = groups[k]; 
            let isCompleted = g.totalRcvQty >= g.totalQty && g.totalQty > 0;
            
            if (chkPending && isCompleted) return;
            
            let safeKey = k.replace(/'/g, "\\'").replace(/"/g, "&quot;");
            
            let badgeHtml = '';
            
            /* Giao diện 2.5D cho Hàng về Card */
            let cardBorder = 'border: 1px solid #cbd5e1; border-bottom: 5px solid #10b981; box-shadow: var(--shadow-raised);'; 
            let headerBg = 'bg-white';
            let cardBg = 'bg-white';

            if (g.totalRcvQty > g.totalQty && g.totalQty > 0) {
                badgeHtml = `<span class="badge bg-danger shadow position-absolute" style="top: -12px; right: -4px; font-size: 0.75rem; border: 2px solid white; z-index: 10;"><i class="fa-solid fa-triangle-exclamation me-1"></i>Dư Hàng</span>`;
                cardBorder = 'border: 1px solid #ef4444; border-bottom: 5px solid #b91c1c; box-shadow: 0 10px 20px rgba(220,53,69,0.2);';
            } else if (isCompleted) {
                badgeHtml = `<span class="badge bg-success shadow position-absolute" style="top: -12px; right: -4px; font-size: 0.75rem; border: 2px solid white; z-index: 10;"><i class="fa-solid fa-check-double me-1"></i>Đã Đủ Hàng</span>`;
                cardBorder = 'border: 1px dashed #94a3b8; border-bottom: 3px solid #cbd5e1; opacity: 0.85;'; 
                headerBg = 'bg-slate-100'; 
                cardBg = 'bg-slate-50'; 
            }

            htmlStr += `
            <div class="col-sm-6 col-md-4 col-lg-3 position-relative pt-2">
                ${badgeHtml}
                <div class="card h-100 rounded-4 shadow-sm ${cardBg}" style="cursor: pointer; transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1); ${cardBorder}" onclick="showIncomingDetail('${safeKey}')" onmouseover="this.style.transform='translateY(-4px)'; this.style.borderBottomWidth='7px';" onmouseout="this.style.transform='translateY(0)'; this.style.borderBottomWidth='${isCompleted ? '3px' : '5px'}';">
                    <div class="card-header fw-bold py-3 px-3 d-flex justify-content-between align-items-center border-bottom-0 rounded-top-4 ${headerBg}">
                        <span class="text-truncate fs-5" title="PO: ${g.po}"><i class="fa-solid fa-file-invoice me-2 text-emerald-600"></i>${g.po}</span>
                        <span class="badge bg-white text-dark border shadow-sm" style="font-size: 0.7rem;"><i class="fa-regular fa-calendar me-1"></i>${g.date}</span>
                    </div>
                    <div class="card-body p-3 d-flex flex-column justify-content-between pt-0">
                        <div>
                            <div class="mb-3 text-secondary text-truncate mt-2" style="font-size: 0.9rem;" title="${g.project}"><i class="fa-solid fa-building me-1"></i> Dự án: <strong class="text-primary">${g.project}</strong></div>
                        </div>
                        <div>
                            <div class="bg-white p-3 rounded-3 border shadow-sm">
                                <div class="d-flex justify-content-between align-items-center">
                                    <span class="text-secondary small fw-bold">Yêu cầu:</span><span class="text-dark fw-bold fs-6">${fmt(g.totalQty)}</span>
                                </div>
                                <div class="d-flex justify-content-between align-items-center mt-2 pt-2 border-top">
                                    <span class="text-secondary small fw-bold">Đã về:</span><span class="text-success fw-bold fs-6">${fmt(g.totalRcvQty)}</span>
                                </div>
                            </div>
                            <div class="mt-3 text-end">
                                <span class="badge bg-secondary">${g.count} Mã VT</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>`;
        });
        
        gridView.innerHTML = htmlStr || '<div class="col-12 text-center py-5 text-muted"><i class="fa-solid fa-box-open fs-3 d-block mb-2"></i>Không có kế hoạch hàng về nào phù hợp bộ lọc.</div>';
    }

    function showIncomingDetail(poKey) {
    document.getElementById('incomingGridView').style.display = 'none';
    document.getElementById('incomingDetailView').style.display = 'block';
    document.getElementById('btnBackToGridInc').style.display = 'inline-block';
    
    let pSelected = document.getElementById('projectFilter').value;
    let rawItems = rawIncomingData.filter(r => isMatchSteelType(r) && (pSelected === 'ALL' || r.project === pSelected) && (r.po || "CHƯA CÓ PO") === poKey);
    
    let groupedItems = {};
    rawItems.forEach(item => {
        let groupKey = item.uniqueKey; 
        
        if (!groupedItems[groupKey]) {
            groupedItems[groupKey] = { ...item };
        } else {
            groupedItems[groupKey].qty += (item.qty || 0);
            groupedItems[groupKey].rcvQty += (item.rcvQty || 0);
        }
    });
    
    let detailItems = Object.values(groupedItems);
    
    let firstItem = detailItems[0] || {};
    document.getElementById('incomingTitle').innerHTML = `<i class="fa-solid fa-list-check me-2"></i>PO: <span class="text-success">${firstItem.po || '-'}</span> <span class="badge bg-white border text-dark ms-2 shadow-sm"><i class="fa-regular fa-calendar me-1"></i> ${firstItem.date || '-'}</span>`;

    let tableBody = document.getElementById('incomingTableBody'); 
    let htmlStr = '';
    
    detailItems.forEach(item => {
        let isItemCompleted = item.rcvQty >= item.qty && item.qty > 0;
        let rowClass = isItemCompleted ? 'bg-slate-50' : 'bg-white';
        let inputColor = isItemCompleted ? '#198754' : '#0dcaf0';
        let textClass = isItemCompleted ? 'text-success' : 'text-info';
        let badgeStatus = isItemCompleted ? '<span class="badge bg-success"><i class="fa-solid fa-check me-1"></i>Đủ Hàng</span>' : '<span class="badge bg-warning text-dark">Chưa đủ</span>';

        if (item.rcvQty > item.qty && item.qty > 0) {
            badgeStatus = '<span class="badge bg-danger shadow-sm"><i class="fa-solid fa-triangle-exclamation me-1"></i>Dư Hàng</span>';
            inputColor = '#dc3545'; textClass = 'text-danger'; rowClass = 'bg-red-50';
        }
        
        htmlStr += `
        <tr class="align-middle ${rowClass}">
            <td class="text-center fw-bold text-danger">${item.date}</td>
            <td class="text-center fw-bold text-dark">${item.ib || '-'}</td>
            <td class="text-center"><span class="badge bg-secondary">${item.code}</span></td>
            <td class="fw-bold text-primary">${item.name}</td>
            <td class="text-center"><small class="bg-white border px-2 py-1 rounded fw-bold shadow-sm">${item.batch || '-'}</small></td>
            <td class="text-end fw-bold text-dark fs-6">${fmt(item.qty)}</td> 
            <td class="text-center">
                <input type="number" class="form-control text-center fw-bold ${textClass} input-inc shadow-sm" style="width: 100px; margin: 0 auto; border-color: ${inputColor};" value="${item.rcvQty}" data-key="${item.uniqueKey}" data-po="${item.po}" data-ib="${item.ib}" data-code="${item.code}" data-batch="${item.batch}" onkeyup="updateIncomingRowStatus(this, ${item.qty}, '${item.uniqueKey}')" onchange="updateIncomingRowStatus(this, ${item.qty}, '${item.uniqueKey}')">
            </td>
            <td class="text-center" id="status-inc-${item.uniqueKey}">${badgeStatus}</td>
            <td><small class="text-muted fw-bold">${item.project}</small></td>
        </tr>`;
    });
    tableBody.innerHTML = htmlStr;
}

    function updateIncomingRowStatus(input, maxQty, uniqueKey) {
        let val = parseFloat(input.value) || 0;
        let badgeContainer = document.getElementById(`status-inc-${uniqueKey}`);
        input.classList.remove('text-info', 'text-success', 'text-danger');
        if (val > maxQty && maxQty > 0) {
            badgeContainer.innerHTML = `<span class="badge bg-danger shadow-sm"><i class="fa-solid fa-triangle-exclamation me-1"></i>Dư Hàng</span>`;
            input.classList.add('text-danger'); input.style.borderColor = '#dc3545';
        } else if(val >= maxQty && maxQty > 0) {
            badgeContainer.innerHTML = `<span class="badge bg-success"><i class="fa-solid fa-check me-1"></i>Đủ Hàng</span>`;
            input.classList.add('text-success'); input.style.borderColor = '#198754';
        } else {
            badgeContainer.innerHTML = `<span class="badge bg-warning text-dark">Chưa đủ</span>`;
            input.classList.add('text-info'); input.style.borderColor = '#0dcaf0';
        }
    }

    function saveIncoming() {
        let btn = document.getElementById('btnSaveIncoming');
        if (!btn || btn.disabled) return; 
        let defaultHtml = '<i class="fa-solid fa-floppy-disk me-1"></i> Lưu Hàng Về';
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-1"></i> Đang lưu...'; btn.disabled = true;

        let updates = []; 
        let rows = document.querySelectorAll('#incomingTableBody tr');
        rows.forEach(tr => {
            let incInput = tr.querySelector('.input-inc');
            if (incInput) {
                updates.push({
                    uniqueKey: incInput.getAttribute('data-key'), 
                    po: incInput.getAttribute('data-po'), 
                    ib: incInput.getAttribute('data-ib'), 
                    code: incInput.getAttribute('data-code'), 
                    batch: incInput.getAttribute('data-batch'),
                    rcvQty: parseFloat(incInput.value) || 0
                });
            }
        });

        if (updates.length === 0) { btn.innerHTML = defaultHtml; btn.disabled = false; return; }

        if (window.KhoThepAPI && KhoThepAPI.hasApiConfigured()) {
            KhoThepAPI.saveIncomingToSheet(updates).then(res => {
                if (res === "SUCCESS") {
                    btn.classList.remove('btn-success'); btn.classList.add('btn-primary'); 
                    btn.innerHTML = '<i class="fa-solid fa-check me-1"></i> Đã Lưu Thành Công!';
                    setTimeout(() => { 
                        btn.classList.remove('btn-primary'); btn.classList.add('btn-success'); 
                        btn.innerHTML = defaultHtml; btn.disabled = false; refreshData(true); 
                    }, 1500);
                } else { 
                    btn.innerHTML = '<i class="fa-solid fa-triangle-exclamation me-1"></i> Lỗi lưu!'; 
                    setTimeout(() => { btn.innerHTML = defaultHtml; btn.disabled = false; }, 3000); 
                }
            }).catch(err => {
                btn.innerHTML = '<i class="fa-solid fa-wifi me-1"></i> Lỗi mạng!'; 
                setTimeout(() => { btn.innerHTML = defaultHtml; btn.disabled = false; }, 3000);
            }); 
        } else {
            setTimeout(() => { 
                btn.classList.remove('btn-success'); btn.classList.add('btn-primary');
                btn.innerHTML = '<i class="fa-solid fa-check me-1"></i> Đã Lưu (Mock)!'; 
                setTimeout(() => { 
                    btn.classList.remove('btn-primary'); btn.classList.add('btn-success');
                    btn.innerHTML = defaultHtml; btn.disabled = false; 
                }, 2000); 
            }, 1000);
        }
    }

    function showTransferGrid() {
        document.getElementById('transferGridView').style.display = 'flex';
        document.getElementById('transferDetailView').style.display = 'none';
        document.getElementById('btnBackToGridTrans').style.display = 'none';
        
        let gridView = document.getElementById('transferGridView');
        let pSelected = document.getElementById('projectFilter').value;
        let searchInput = document.getElementById('searchTransfer').value.toLowerCase().trim();
        let showOnlyCompleted = document.getElementById('chkTransCompleted') ? document.getElementById('chkTransCompleted').checked : false;

        let filteredData = rawTransferData.filter(r => isMatchSteelType(r) && (pSelected === 'ALL' || r.project === pSelected));
        if (searchInput) {
            filteredData = filteredData.filter(r => 
                (r.project && r.project.toLowerCase().includes(searchInput)) || 
                (r.code && r.code.toLowerCase().includes(searchInput)) ||
                (r.name && r.name.toLowerCase().includes(searchInput))
            );
        }

        let groups = {};
        filteredData.forEach(r => {
            let pKey = r.project || "CHƯA RÕ DỰ ÁN";
            if (!groups[pKey]) groups[pKey] = { project: pKey, count: 0, totalQty: 0, totalRcvQty: 0 };
            groups[pKey].count++; groups[pKey].totalQty += (r.qty || 0); groups[pKey].totalRcvQty += (r.rcvQty || 0);
        });

        let htmlStr = '';
        Object.keys(groups).forEach(k => {
            let g = groups[k]; let isCompleted = g.totalRcvQty >= g.totalQty && g.totalQty > 0;
            if (showOnlyCompleted && !isCompleted) return;
            let safeKey = k.replace(/'/g, "\\'").replace(/"/g, "&quot;");
            
            let badgeHtml = '';
            
            /* Giao diện 2.5D Hàng điều chuyển */
            let cardBorder = 'border: 1px solid #cbd5e1; border-bottom: 5px solid #d97706; box-shadow: var(--shadow-raised);';
            let headerBg = 'bg-white';

            if (g.totalRcvQty > g.totalQty && g.totalQty > 0) {
                badgeHtml = `<span class="badge bg-danger shadow position-absolute" style="top: -12px; right: -4px; font-size: 0.75rem; border: 2px solid white; z-index: 10;"><i class="fa-solid fa-triangle-exclamation me-1"></i>Dư Hàng</span>`;
                cardBorder = 'border: 1px solid #ef4444; border-bottom: 5px solid #b91c1c; box-shadow: 0 10px 20px rgba(239,68,68,0.2);';
            } else if (isCompleted) {
                badgeHtml = `<span class="badge bg-success shadow position-absolute" style="top: -12px; right: -4px; font-size: 0.75rem; border: 2px solid white; z-index: 10;"><i class="fa-solid fa-check-double me-1"></i>Đã Đủ Hàng</span>`;
                cardBorder = 'border: 1px dashed #94a3b8; border-bottom: 3px solid #cbd5e1; box-shadow: none; opacity: 0.85;'; 
                headerBg = 'bg-slate-100';
            }

            htmlStr += `
            <div class="col-sm-6 col-md-4 col-lg-3 position-relative pt-2">
                ${badgeHtml}
                <div class="card h-100 rounded-4 shadow-sm" style="cursor: pointer; transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1); ${cardBorder}" onclick="showTransferDetail('${safeKey}')" onmouseover="this.style.transform='translateY(-4px)'; this.style.borderBottomWidth='7px';" onmouseout="this.style.transform='translateY(0)'; this.style.borderBottomWidth='${isCompleted ? '3px' : '5px'}';">
                    <div class="card-header ${headerBg} fw-bold py-3 px-3 d-flex justify-content-between align-items-center border-bottom-0 rounded-top-4">
                        <span class="text-truncate text-wrap" style="line-height: 1.2; font-size: 0.95rem;" title="Dự án: ${g.project}"><i class="fa-solid fa-building me-2 text-amber-600"></i> ${g.project}</span>
                    </div>
                    <div class="card-body p-3 bg-white d-flex flex-column justify-content-between pt-0">
                        <div class="bg-white p-3 rounded-3 border shadow-sm mt-3">
                            <div class="d-flex justify-content-between align-items-center">
                                <span class="text-secondary small fw-bold">Yêu cầu (Tồn Block):</span><span class="text-danger fw-bold fs-6">${fmt(g.totalQty)}</span>
                            </div>
                            <div class="d-flex justify-content-between align-items-center mt-2 pt-2 border-top">
                                <span class="text-secondary small fw-bold">Đã về:</span><span class="text-success fw-bold fs-6">${fmt(g.totalRcvQty)}</span>
                            </div>
                        </div>
                        <div class="mt-3 text-end">
                            <span class="badge bg-secondary">${g.count} Mã VT</span>
                        </div>
                    </div>
                </div>
            </div>`;
        });
        
        gridView.innerHTML = htmlStr || '<div class="col-12 text-center py-5 text-muted"><i class="fa-solid fa-box-open fs-3 d-block mb-2"></i>Không có hàng điều chuyển nào.</div>';
    }

    function showTransferDetail(projectKey) {
        document.getElementById('transferGridView').style.display = 'none';
        document.getElementById('transferDetailView').style.display = 'block';
        document.getElementById('btnBackToGridTrans').style.display = 'inline-block';
        
        let pSelected = document.getElementById('projectFilter').value;
        let detailItems = rawTransferData.filter(r => isMatchSteelType(r) && (pSelected === 'ALL' || r.project === pSelected) && (r.project || "CHƯA RÕ DỰ ÁN") === projectKey);
        
        document.getElementById('transferTitle').innerHTML = `<i class="fa-solid fa-building me-2"></i>DỰ ÁN: <span class="text-dark">${projectKey}</span>`;

        let tableBody = document.getElementById('transferTableBody'); let htmlStr = '';
        detailItems.forEach(item => {
            let isItemCompleted = item.rcvQty >= item.qty && item.qty > 0;
            let rowClass = isItemCompleted ? 'bg-slate-50' : 'bg-white';
            let inputColor = isItemCompleted ? '#198754' : '#0dcaf0';
            let textClass = isItemCompleted ? 'text-success' : 'text-info';
            let badgeStatus = isItemCompleted ? '<span class="badge bg-success"><i class="fa-solid fa-check me-1"></i>Đủ Hàng</span>' : '<span class="badge bg-warning text-dark">Chưa đủ</span>';

            if (item.rcvQty > item.qty && item.qty > 0) {
                badgeStatus = '<span class="badge bg-danger shadow-sm"><i class="fa-solid fa-triangle-exclamation me-1"></i>Dư Hàng</span>';
                inputColor = '#dc3545'; textClass = 'text-danger'; rowClass = 'bg-red-50';
            }
            
            htmlStr += `
            <tr class="align-middle ${rowClass}">
                <td class="text-center"><span class="badge bg-secondary">${item.code}</span></td>
                <td class="fw-bold text-primary">${item.name}</td>
                <td class="text-center"><small class="bg-white border px-2 py-1 rounded fw-bold shadow-sm">${item.batch || '-'}</small></td>
                <td class="text-end fw-bold text-danger fs-6">${fmt(item.qty)}</td>
                <td class="text-center">
                    <input type="number" class="form-control form-control-sm text-center fw-bold ${textClass} input-trans shadow-sm" style="width: 100px; margin: 0 auto; border-color: ${inputColor};" value="${item.rcvQty}" data-key="${item.uniqueKey}" data-code="${item.code}" data-batch="${item.batch}" onkeyup="updateTransferRowStatus(this, ${item.qty}, '${item.uniqueKey}')" onchange="updateTransferRowStatus(this, ${item.qty}, '${item.uniqueKey}')">
                </td>
                <td class="text-center fw-bold">${item.unit}</td>
                <td class="text-center" id="status-trans-${item.uniqueKey}">${badgeStatus}</td>
                <td><small class="text-muted fw-bold">${item.project}</small></td>
            </tr>`;
        });
        tableBody.innerHTML = htmlStr;
    }

    function updateTransferRowStatus(input, maxQty, uniqueKey) {
        let val = parseFloat(input.value) || 0;
        let badgeContainer = document.getElementById(`status-trans-${uniqueKey}`);
        input.classList.remove('text-info', 'text-success', 'text-danger');
        if (val > maxQty && maxQty > 0) {
            badgeContainer.innerHTML = `<span class="badge bg-danger shadow-sm"><i class="fa-solid fa-triangle-exclamation me-1"></i>Dư Hàng</span>`;
            input.classList.add('text-danger'); input.style.borderColor = '#dc3545';
        } else if(val >= maxQty && maxQty > 0) {
            badgeContainer.innerHTML = `<span class="badge bg-success"><i class="fa-solid fa-check me-1"></i>Đủ Hàng</span>`;
            input.classList.add('text-success'); input.style.borderColor = '#198754';
        } else {
            badgeContainer.innerHTML = `<span class="badge bg-warning text-dark">Chưa đủ</span>`;
            input.classList.add('text-info'); input.style.borderColor = '#0dcaf0';
        }
    }

    function saveTransfer() {
        let btn = document.getElementById('btnSaveTransfer');
        if (!btn || btn.disabled) return;
        let defaultHtml = '<i class="fa-solid fa-floppy-disk me-1"></i> Lưu Hàng Điều Chuyển';
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-1"></i> Đang lưu...'; btn.disabled = true;

        let updates = []; 
        let rows = document.querySelectorAll('#transferTableBody tr');
        rows.forEach(tr => {
            let transInput = tr.querySelector('.input-trans');
            if (transInput) {
                updates.push({
                    uniqueKey: transInput.getAttribute('data-key'), 
                    code: transInput.getAttribute('data-code'), 
                    batch: transInput.getAttribute('data-batch'),
                    rcvQty: parseFloat(transInput.value) || 0
                });
            }
        });

        if (updates.length === 0) { btn.innerHTML = defaultHtml; btn.disabled = false; return; }

        if (window.KhoThepAPI && KhoThepAPI.hasApiConfigured()) {
            KhoThepAPI.saveTransferToSheet(updates).then(res => {
                if (res === "SUCCESS") {
                    btn.classList.add('bg-primary'); 
                    btn.innerHTML = '<i class="fa-solid fa-check me-1"></i> Đã Lưu Thành Công!';
                    setTimeout(() => { 
                        btn.classList.remove('bg-primary');
                        btn.innerHTML = defaultHtml; btn.disabled = false; refreshData(true); 
                    }, 1500);
                } else { 
                    btn.innerHTML = '<i class="fa-solid fa-triangle-exclamation me-1"></i> Lỗi lưu!'; 
                    setTimeout(() => { btn.innerHTML = defaultHtml; btn.disabled = false; }, 3000); 
                }
            }).catch(err => {
                btn.innerHTML = '<i class="fa-solid fa-wifi me-1"></i> Lỗi mạng!'; 
                setTimeout(() => { btn.innerHTML = defaultHtml; btn.disabled = false; }, 3000);
            }); 
        } else {
            setTimeout(() => { 
                btn.classList.add('bg-primary');
                btn.innerHTML = '<i class="fa-solid fa-check me-1"></i> Đã Lưu (Mock)!'; 
                setTimeout(() => { 
                    btn.classList.remove('bg-primary');
                    btn.innerHTML = defaultHtml; btn.disabled = false; 
                }, 2000); 
            }, 1000);
        }
    }

    function exportReportPDF(reportType) {
        let title = ""; let dataToPrint = []; let columns = [];
        let dateMode = document.getElementById('dateMode').value;
        
        if (reportType === 'TON') {
            title = "BÁO CÁO TỒN KHO THÉP CHI TIẾT"; 
            if (selectedInvKeys.size > 0) {
                dataToPrint = rawInvData.filter(r => selectedInvKeys.has(getInvKey(r)));
                title += " (CÁC MÃ ĐÃ CHỌN LỌC)";
            } else {
                dataToPrint = currentInvData; 
            }
            columns = ['Phân Nhóm', 'Mã Vật Tư', 'Tên Vật Tư', 'Quy Cách (Batch)', 'Khối Lượng Tồn', 'ĐVT', 'S.Lượng', 'ĐVT2', 'Plant', 'Ghi Chú', 'Dự Án'];
        
        } else if (reportType === 'NHAP') {
            title = (dateMode === 'all') ? "BÁO CÁO TỔNG HỢP SẢN LƯỢNG THÉP NHẬP" : "BÁO CÁO NHẬT KÝ THÉP NHẬP (TRONG KỲ)"; 
            if (selectedTransKeys.size > 0) {
                dataToPrint = currentTransDetailData.filter(r => selectedTransKeys.has(getTransKey(r)));
                title += " (CÁC MÃ ĐÃ CHỌN LỌC)";
            } else {
                dataToPrint = currentTransDetailData;
            }
            columns = (dateMode === 'all') ? ['Mã Vật Tư', 'Tên Vật Tư', 'Quy Cách', 'Khối Lượng Nhập', 'ĐVT', 'S.Lượng', 'ĐVT2', 'Dự Án'] : ['Ngày', 'Mã Vật Tư', 'Tên Vật Tư', 'Quy Cách', 'K.Lượng Nhập', 'ĐVT', 'S.Lượng', 'ĐVT2', 'Dự Án'];
        
        } else if (reportType === 'XUAT') {
            title = "BÁO CÁO NHẬT KÝ THÉP XUẤT"; 
            if (selectedTransKeys.size > 0) {
                dataToPrint = currentTransDetailData.filter(r => selectedTransKeys.has(getTransKey(r)));
                title += " (CÁC MÃ ĐÃ CHỌN LỌC)";
            } else {
                dataToPrint = currentTransDetailData;
            }
            columns = ['Ngày', 'Mã Vật Tư', 'Tên Vật Tư', 'Quy Cách', 'Bộ Phận Nhận', 'K.Lượng Xuất', 'ĐVT', 'S.Lượng', 'ĐVT2', 'Dự Án'];
        } else if (reportType === 'NHAT_KY') {
            title = "BÁO CÁO NHẬT KÝ NHẬP XUẤT TỔNG HỢP"; 
            dataToPrint = currentTableData; 
            columns = ['Ngày', 'Mã Vật Tư', 'Trạng Thái', 'Tên Vật Tư', 'Quy Cách', 'Khối Lượng', 'ĐVT', 'S.Lượng', 'ĐVT2', 'Dự Án'];
        }

        let dateStr = new Date().toLocaleDateString('vi-VN');
        
        let summaryHtml = `
            <div style="display: flex; justify-content: space-between; margin-bottom: 15px; font-family: 'Segoe UI', sans-serif; gap: 10px; width: 100%;">
                <div style="flex: 1; background: #FFA500; color: white; padding: 12px 5px; border-radius: 8px; text-align: center;">
                    <div style="font-size: 10px; font-weight: bold; margin-bottom: 5px; color: #fff; text-shadow: 1px 1px 2px rgba(0,0,0,0.3);">TỔNG THÉP NHẬP (KG)</div>
                    <div style="font-size: 16px; font-weight: bold; text-shadow: 1px 1px 2px rgba(0,0,0,0.3);">${fmt(currentTotals.in)}</div>
                </div>
                <div style="flex: 1; background: #FF0000; color: white; padding: 12px 5px; border-radius: 8px; text-align: center;">
                    <div style="font-size: 10px; font-weight: bold; margin-bottom: 5px; color: #fff; text-shadow: 1px 1px 2px rgba(0,0,0,0.3);">TỔNG THÉP XUẤT (KG)</div>
                    <div style="font-size: 16px; font-weight: bold; text-shadow: 1px 1px 2px rgba(0,0,0,0.3);">${fmt(currentTotals.out)}</div>
                </div>
                <div style="flex: 1; background: #FF8A8A; color: white; padding: 12px 5px; border-radius: 8px; text-align: center;">
                    <div style="font-size: 10px; font-weight: bold; margin-bottom: 5px; color: #fff; text-shadow: 1px 1px 2px rgba(0,0,0,0.3);">TỔNG TỒN (KG)</div>
                    <div style="font-size: 16px; font-weight: bold; text-shadow: 1px 1px 2px rgba(0,0,0,0.3);">${fmt(currentTotals.ton)}</div>
                </div>
                <div style="flex: 1; background: #4299e1; color: white; padding: 12px 5px; border-radius: 8px; text-align: center;">
                    <div style="font-size: 10px; font-weight: bold; margin-bottom: 5px; color: #fff; text-shadow: 1px 1px 2px rgba(0,0,0,0.3);">KẾ HOẠCH XUẤT</div>
                    <div style="font-size: 16px; font-weight: bold; text-shadow: 1px 1px 2px rgba(0,0,0,0.3);">${(currentTotals.in > 0 ? (currentTotals.out / currentTotals.in * 100).toFixed(1) : 0)}%</div>
                </div>
            </div>
        `;

        let isMobile = window.innerWidth < 768;
        let chartHtml = '';
        if(!isMobile && charts['mainBarChart'] && charts['projectPieChart']) {
            chartHtml = `
                <div style="display: flex; justify-content: space-between; margin-bottom: 15px; width: 100%; gap: 10px;">
                    <div style="flex: 2; border: 1px solid #ccc; border-radius: 8px; padding: 10px; text-align: center;">
                        <h5 style="font-size: 11px; font-family: sans-serif; color: #1a365d; margin-bottom: 5px; margin-top: 0;">KHỐI LƯỢNG (TẤN)</h5>
                        <img src="${charts['mainBarChart'].toBase64Image()}" style="width: 100%; height: auto; max-height: 180px; object-fit: contain;" />
                    </div>
                    <div style="flex: 1; border: 1px solid #ccc; border-radius: 8px; padding: 10px; text-align: center;">
                        <h5 style="font-size: 11px; font-family: sans-serif; color: #1a365d; margin-bottom: 5px; margin-top: 0;">TỶ LỆ (TẤN)</h5>
                        <img src="${charts['projectPieChart'].toBase64Image()}" style="width: 100%; height: auto; max-height: 180px; object-fit: contain;" />
                    </div>
                </div>
            `;
        }

        let html = `
            <!DOCTYPE html>
            <html>
            <head>
                <title>${title}</title>
                <style>
                    * { box-sizing: border-box; }
                    body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 10px; margin: 0; }
                    
                    @media print {
                        @page { 
                            size: A4 portrait; 
                            margin: 0;
                        } 
                        body { 
                            padding: 10mm;
                            -webkit-print-color-adjust: exact !important; 
                            print-color-adjust: exact !important; 
                            width: 100%; 
                        }
                        table { page-break-inside: auto; width: 100%; max-width: 100%; }
                        tr { page-break-inside: avoid !important; page-break-after: auto; }
                        thead { display: table-header-group; }
                        tfoot { display: table-row-group; }
                        .no-break-box { page-break-inside: avoid; }
                    }
                    
                    table { width: 100%; border-collapse: collapse; font-size: 10px; } 
                    th { border: 1px solid #1a365d; padding: 6px 3px; text-align: center; font-weight: bold; background-color: #1a365d; color: white; vertical-align: middle; }
                    td { border: 1px solid #cbd5e1; padding: 6px 3px; vertical-align: middle; }
                </style>
            </head>
            <body>
            <div class="no-break-box">
                <div style="text-align: center; margin-bottom: 15px;">
                    <h2 style="margin: 0; font-weight: bold; font-size: 18px; color: #1a365d; text-transform: uppercase;">${title}</h2>
                    <p style="margin: 5px 0; font-style: italic; color: #555; font-size: 12px;">Ngày trích xuất hệ thống: ${dateStr}</p>
                </div>
                ${summaryHtml}
                ${chartHtml}
            </div>
            <table>
                <thead>
                    <tr>
                        ${columns.map(c => `<th>${c}</th>`).join('')}
                    </tr>
                </thead>
                <tbody>
        `;

        let totalQty = 0; let totalAltQty = 0; let rowCount = 0;
        dataToPrint.forEach(r => {
            let bgRow = rowCount % 2 === 0 ? '#ffffff' : '#f8f9fa';
            html += `<tr style="background-color: ${bgRow};">`;
            
            let q = r.qty || 0; 
            
            // DỌN DẸP SỐ LƯỢNG CHO PDF
            let altQ = getCleanAltQty(r.name, r.spec || r.batch, r.altQty, r.qty);

            if (reportType === 'TON' || (reportType === 'NHAP' && dateMode === 'all')) {
                if (reportType === 'TON') {
                   html += `<td style="text-align: center;">${r.category || ''}</td>`;
                }
                html += `<td style="text-align: center;">${r.code}</td>`;
                html += `<td style="text-align: left; font-weight: 500;">${r.name}</td>`;
                html += `<td style="text-align: center;">${r.spec || r.batch || ''}</td>`;
                html += `<td style="text-align: right; font-weight: bold; color: #1a365d;">${fmt(q)}</td>`;
                html += `<td style="text-align: center;">${r.unit || 'KG'}</td>`;
                html += `<td style="text-align: right; font-weight: bold; color: #38a169;">${fmt(altQ)}</td>`;
                html += `<td style="text-align: center;">${r.altUnit || 'Tấm'}</td>`;
                
                if (reportType === 'TON') {
                    let plantCode = r.plant ? String(r.plant).substring(0, 4) : "";
                    let note = plantCode.startsWith("10") ? "Mua bán nội bộ" : "";
                    html += `<td style="text-align: center; font-weight: bold; color: #475569;">${plantCode}</td>`;
                    html += `<td style="text-align: center; font-size: 9px; color: #dc3545;">${note}</td>`;
                }

                html += `<td style="text-align: left;">${r.project}</td>`;
                totalQty += q; totalAltQty += altQ;
            } else if (reportType === 'XUAT' || (reportType === 'NHAP' && dateMode !== 'all')) {
                html += `<td style="text-align: center;">${r.date}</td>`;
                html += `<td style="text-align: center;">${r.code}</td>`;
                html += `<td style="text-align: left; font-weight: 500;">${r.name}</td>`;
                html += `<td style="text-align: center;">${r.spec}</td>`;
                if (reportType === 'XUAT') {
                    html += `<td style="text-align: center; color: #e53e3e; font-weight: bold; font-size: 9px;">${r.type || ''}</td>`;
                }
                html += `<td style="text-align: right; font-weight: bold; color: ${reportType==='XUAT'?'#FF0000':'#1a365d'};">${fmt(q)}</td>`;
                html += `<td style="text-align: center;">${r.unit || 'KG'}</td>`;
                html += `<td style="text-align: right; font-weight: bold; color: #38a169;">${fmt(Math.abs(altQ))}</td>`;
                html += `<td style="text-align: center;">${r.altUnit || 'Tấm'}</td>`;
                html += `<td style="text-align: left;">${r.project}</td>`;
                totalQty += q; totalAltQty += Math.abs(altQ);
            } else if (reportType === 'NHAT_KY') {
                html += `<td style="text-align: center;">${r.date}</td>`;
                html += `<td style="text-align: center;">${r.code}</td>`;
                let t = (r.type || "").toUpperCase();
                let typeColor = (t.includes("NHẬP") || t.includes("ĐIỀU CHUYỂN")) ? '#38a169' : '#e53e3e';
                html += `<td style="text-align: center; color: ${typeColor}; font-weight: bold; font-size: 9px;">${r.type}</td>`;
                html += `<td style="text-align: left; font-weight: 500;">${r.name}</td>`;
                html += `<td style="text-align: center;">${r.spec}</td>`;
                let qColor = q > 0 ? '#319795' : '#e53e3e';
                html += `<td style="text-align: right; font-weight: bold; color: ${qColor};">${fmt(q)}</td>`;
                html += `<td style="text-align: center;">${r.unit || 'KG'}</td>`;
                html += `<td style="text-align: right; font-weight: bold; color: #38a169;">${fmt(altQ)}</td>`;
                html += `<td style="text-align: center;">${r.altUnit || 'Tấm'}</td>`;
                html += `<td style="text-align: left;">${r.project}</td>`;
                totalQty += q; totalAltQty += altQ;
            }
            html += `</tr>`; rowCount++;
        });

        html += `
                </tbody>
                <tfoot>
                    <tr style="background-color: #e2e8f0;">
                        <td colspan="${(reportType === 'TON') ? 4 : ((reportType === 'XUAT' || reportType === 'NHAT_KY') ? 5 : ((reportType === 'NHAP' && dateMode !== 'all') ? 4 : 3))}" style="border: 1px solid #a0aec0; padding: 8px; text-align: right; font-weight: bold; font-size: 11px; text-transform: uppercase;">TỔNG CỘNG:</td>
                        <td style="border: 1px solid #a0aec0; padding: 8px; text-align: right; font-weight: bold; color: ${(reportType==='XUAT' || reportType==='NHAT_KY')?'#FF0000':'#1a365d'}; font-size: 12px;">${fmt(totalQty)}</td>
                        <td style="border: 1px solid #a0aec0; padding: 8px;"></td>
                        <td style="border: 1px solid #a0aec0; padding: 8px; text-align: right; font-weight: bold; color: #38a169; font-size: 12px;">${fmt(totalAltQty)}</td>
                        <td colspan="${(reportType === 'TON') ? 4 : 2}" style="border: 1px solid #a0aec0; padding: 8px;"></td>
                    </tr>
                </tfoot>
            </table>
            </body>
            </html>
        `;

        let printFrame = document.getElementById('pdfPrintFrame');
        if (!printFrame) {
            printFrame = document.createElement('iframe');
            printFrame.id = 'pdfPrintFrame';
            printFrame.style.position = 'absolute';
            printFrame.style.top = '-10000px';
            printFrame.style.left = '-10000px';
            document.body.appendChild(printFrame);
        }
        
        let doc = printFrame.contentWindow.document;
        doc.open();
        doc.write(html);
        doc.close();

        printFrame.onload = function() {
            setTimeout(() => {
                printFrame.contentWindow.focus();
                printFrame.contentWindow.print();
            }, 300); 
        };
    }
  
    let currentAllocatingKey = null;
    let currentAllocatingMaxQty = 0;
    let currentAllocatingMode = 'EXPORT';

    function openAllocationModal(uniqueKey, code, requiredQty, progQty) {
        currentAllocatingKey = uniqueKey;

        let currentLocInput = document.getElementById(`loc-input-${uniqueKey}`);
        let currentLocStr = currentLocInput ? currentLocInput.value : "";
        
        let transferredIn = 0; let transferredOut = 0;
        if (currentLocStr) {
            let matchIn, regexIn = /\[Nhận bù\s+([\d.]+)/g;
            while ((matchIn = regexIn.exec(currentLocStr)) !== null) { transferredIn += parseFloat(matchIn[1]); }
            let matchOut, regexOut = /\[Đã bù\s+([\d.]+)/g;
            while ((matchOut = regexOut.exec(currentLocStr)) !== null) { transferredOut += parseFloat(matchOut[1]); }
        }
        let netTransfer = transferredIn - transferredOut;

        currentAllocatingMaxQty = (parseFloat(requiredQty) || 0) - netTransfer;
        if (currentAllocatingMaxQty < 0) currentAllocatingMaxQty = 0;

        document.getElementById('allocModalTitle').innerHTML = '<i class="fa-solid fa-boxes-stacked me-2"></i>CHI TIẾT XUẤT KHO';
        document.querySelector('#allocationModal .modal-header').className = 'modal-header bg-primary text-white border-0';
        document.getElementById('allocModalQtyHeader').innerText = 'SL LẤY RA';
        let btnConfirm = document.getElementById('btnConfirmAlloc');
        btnConfirm.innerText = 'Xác Nhận Xuất';
        btnConfirm.className = 'btn btn-primary fw-bold shadow-sm';

        let allocatedMap = {};
        if (currentLocStr) {
            currentLocStr.split('|').forEach(p => {
                let match = p.match(/(.+?)\s*\(\s*(\d+(?:\.\d+)?)\s*\)/);
                if (match && !p.includes('[Nhận bù') && !p.includes('[Đã bù')) {
                    let locName = match[1].trim();
                    allocatedMap[locName] = (allocatedMap[locName] || 0) + parseFloat(match[2]);
                }
            });
        }

        document.getElementById('allocModalMaterialCode').innerHTML = `${code} <br><small class="text-success fw-bold mt-1 d-block" style="font-size: 0.8rem;">(Yêu cầu: ${requiredQty} | Đã bù: ${netTransfer})</small>`;
        document.getElementById('allocModalReqQty').innerText = currentAllocatingMaxQty;
        document.getElementById('allocWarning').style.display = 'none';

        let tbody = document.getElementById('allocationTableBody');
        let html = '';
        let initialTotal = 0;

        Object.keys(allocatedMap).forEach(loc => {
            let prefillQty = allocatedMap[loc] || 0;
            initialTotal += prefillQty;
            html += `
            <tr class="align-middle">
                <td class="fw-bold text-primary"><i class="fa-solid fa-location-dot me-2 text-danger"></i>${loc}</td>
                <td class="text-center"><small class="bg-light border p-1 rounded fw-bold">-</small></td>
                <td class="text-center"><small class="text-muted">-</small></td>
                <td class="text-center fw-bold text-success">Không xác định</td>
                <td class="text-center">
                    <input type="number" class="form-control form-control-sm text-center fw-bold border-secondary alloc-input" data-loc="${loc}" value="${prefillQty}" placeholder="0" onkeyup="calcAllocTotal()" onchange="calcAllocTotal()">
                </td>
            </tr>`;
        });

        html += `
        <tr class="align-middle" style="background-color: #f0fdf4;">
            <td class="px-2">
                <div class="input-group input-group-sm shadow-sm">
                    <span class="input-group-text bg-primary text-white"><i class="fa-solid fa-plus"></i></span>
                    <input type="text" class="form-control border-primary new-loc-input fw-bold text-primary" placeholder="Nhập tên vị trí xuất...">
                </div>
            </td>
            <td class="text-center text-muted"><small>Nhập tay</small></td>
            <td class="text-center text-muted">-</td>
            <td class="text-center fw-bold text-secondary">0</td>
            <td class="text-center">
                <input type="number" class="form-control form-control-sm text-center fw-bold border-primary alloc-input-new" placeholder="0" onkeyup="calcAllocTotal()" onchange="calcAllocTotal()">
            </td>
        </tr>`;

        tbody.innerHTML = html;
        document.getElementById('allocTotalSelected').innerText = initialTotal;
        
        let modalBody = document.querySelector('#allocationModal .modal-body');
        let historyContainer = document.getElementById('allocHistoryContainer');
        
        if (!historyContainer) {
            historyContainer = document.createElement('div');
            historyContainer.id = 'allocHistoryContainer';
            historyContainer.className = 'mt-3 pt-3 border-top';
            modalBody.appendChild(historyContainer);
        }

        let itemData = rawProgressData.find(r => r.uniqueKey === uniqueKey);
        let logs = (itemData && itemData.historyLogs) ? itemData.historyLogs : [];

        if (logs.length > 0) {
            let logHtml = `
                <h6 class="fw-bold text-secondary mb-2" style="font-size: 0.9rem;"><i class="fa-solid fa-clock-rotate-left me-1"></i> Lịch Sử Xuất Kho:</h6>
                <ul class="list-group list-group-flush border rounded shadow-sm bg-white" style="max-height: 140px; overflow-y: auto; font-size: 0.85rem;">`;
            
            [...logs].reverse().forEach(log => {
                let parts = log.split(' (');
                let timeStr = parts[0];
                let qtyStr = parts[1] ? '(' + parts[1] : '';
                let isAdd = qtyStr.includes('+');
                let badgeClass = isAdd ? 'text-success border-success bg-green-50' : 'text-danger border-danger bg-red-50';
                
                logHtml += `
                <li class="list-group-item px-3 py-2 d-flex justify-content-between align-items-center">
                    <span class="text-muted fw-bold"><i class="fa-regular fa-calendar-check me-2 text-primary"></i>${timeStr}</span>
                    <span class="fw-bold ${badgeClass} px-2 py-1 rounded border shadow-sm">${qtyStr}</span>
                </li>`;
            });
            logHtml += `</ul>`;
            historyContainer.innerHTML = logHtml;
        } else {
            historyContainer.innerHTML = `
                <h6 class="fw-bold text-secondary mb-2" style="font-size: 0.9rem;"><i class="fa-solid fa-clock-rotate-left me-1"></i> Lịch Sử Xuất Kho:</h6>
                <div class="text-muted small p-2 bg-white border rounded shadow-sm text-center">Chưa có lịch sử xuất cho mã này.</div>`;
        }

        bootstrap.Modal.getOrCreateInstance(document.getElementById('allocationModal')).show();
    }

    function confirmAllocation() {
        let additionalAllocated = 0; 
        let locMap = {};
        let hasNewData = false;

        document.querySelectorAll('.alloc-input').forEach(input => {
            let val = parseFloat(input.value) || 0;
            let oldVal = parseFloat(input.defaultValue) || 0;
            let diff = val - oldVal;
            
            if (diff !== 0) {
                additionalAllocated += diff;
                hasNewData = true;
            }
            if (val > 0) {
                let locName = input.getAttribute('data-loc').trim();
                locMap[locName] = (locMap[locName] || 0) + val;
            }
        });

        let newLocInput = document.querySelector('.new-loc-input');
        let newQtyInput = document.querySelector('.alloc-input-new');
        
        if (newLocInput && newQtyInput) {
            let val = parseFloat(newQtyInput.value) || 0;
            let locName = newLocInput.value.trim().toUpperCase();
            if (val > 0) {
                additionalAllocated += val;
                hasNewData = true;
                let finalLocName = locName !== "" ? locName : "Chưa rõ";
                locMap[finalLocName] = (locMap[finalLocName] || 0) + val;
            }
        }

        let locationStrings = [];
        Object.keys(locMap).forEach(loc => {
            locationStrings.push(`${loc} (${locMap[loc]})`);
        });

        let mainLocInput = document.getElementById(`loc-input-${currentAllocatingKey}`);
        let oldNotes = [];
        let transferredNet = 0;

        if (mainLocInput && mainLocInput.value) {
            mainLocInput.value.split('|').forEach(p => {
                if (p.includes('[Nhận bù') || p.includes('[Đã bù')) {
                    oldNotes.push(p.trim());
                    let matchIn = p.match(/\[Nhận bù\s+([\d.]+)/);
                    if (matchIn) transferredNet += parseFloat(matchIn[1]);
                    let matchOut = p.match(/\[Đã bù\s+([\d.]+)/);
                    if (matchOut) transferredNet -= parseFloat(matchOut[1]);
                }
            });
        }

        if (hasNewData && mainLocInput) {
            let finalLocString = [...locationStrings, ...oldNotes].join(' | ');
            mainLocInput.value = finalLocString;
        }

        let mainProgInput = document.getElementById(`prog-input-${currentAllocatingKey}`);
        if (mainProgInput) {
            let currentProg = parseFloat(mainProgInput.value) || 0;
            if (hasNewData) {
                mainProgInput.value = currentProg + additionalAllocated;
                mainProgInput.dispatchEvent(new Event('change'));
            }
        }

        bootstrap.Modal.getInstance(document.getElementById('allocationModal')).hide();
    }


    function calcAllocTotal() {
        let total = 0;
        
        document.querySelectorAll('.alloc-input').forEach(input => {
            total += parseFloat(input.value) || 0;
        });
        
        let newQtyInput = document.querySelector('.alloc-input-new');
        if (newQtyInput) {
            total += parseFloat(newQtyInput.value) || 0;
        }

        let totalEl = document.getElementById('allocTotalSelected');
        let warningEl = document.getElementById('allocWarning');
        let btnConfirm = document.getElementById('btnConfirmAlloc');

        if (totalEl) totalEl.innerText = fmt(total);

        if (total > currentAllocatingMaxQty) {
            if (warningEl) {
                warningEl.innerHTML = '<i class="fa-solid fa-triangle-exclamation me-1"></i>Đang xuất lố (Cấp dư)!';
                warningEl.style.display = 'inline-block';
            }
            if (btnConfirm) btnConfirm.disabled = false; 
            
            if (totalEl) {
                totalEl.classList.remove('text-success');
                totalEl.classList.add('text-danger');
            }
        } else {
            if (warningEl) warningEl.style.display = 'none';
            if (btnConfirm) btnConfirm.disabled = false;
            if (totalEl) {
                totalEl.classList.remove('text-danger');
                totalEl.classList.add('text-success');
            }
        }
    }

function filterZ93DetailByDate() {
    let selectedDateStr = document.getElementById('filterZ93Date').value.trim();
    let rows = document.querySelectorAll('#z93TableBody tr');
    
    rows.forEach(row => {
        if (!selectedDateStr) {
            row.style.display = ''; 
            return;
        }
        
        let dateCell = row.cells[0].innerText || ""; 
        
        if (dateCell.includes(selectedDateStr)) {
            row.style.display = '';
        } else {
            row.style.display = 'none';
        }
    });
}

function exportZ93DetailPDF() {
    let selectedDate = document.getElementById('filterZ93Date').value;
    let title = "BÁO CÁO CHI TIẾT ĐIỀU CHUYỂN Z93";
    if (selectedDate) title += " - NGÀY: " + selectedDate;
    
    let headerText = document.getElementById('z93Title').innerText; 
    let dateStr = new Date().toLocaleDateString('vi-VN');
    
    let html = `
    <!DOCTYPE html>
    <html>
    <head>
        <title>${title}</title>
        <style>
            @page { margin: 0; }
            body { 
                font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; 
                padding: 15mm;
                margin: 0;
            }
            table { width: 100%; border-collapse: collapse; font-size: 11px; margin-top: 15px; }
            th, td { border: 1px solid #1a365d; padding: 8px; text-align: center; }
            th { background-color: #6b46c1; color: #fff; font-weight: bold; text-transform: uppercase; }
            .text-left { text-align: left; }
            .text-right { text-align: right; }
        </style>
    </head>
    <body>
        <div style="text-align: center; margin-bottom: 20px;">
            <h2 style="margin: 0; font-weight: bold; font-size: 18px; color: #6b46c1;">${title}</h2>
            <h4 style="margin: 5px 0; color: #1a365d;">${headerText}</h4>
            <p style="margin: 0; font-style: italic; color: #555; font-size: 11px;">Ngày xuất báo cáo: ${dateStr}</p>
        </div>
        <table>
            <thead>
                <tr>
                    <th style="width: 30px;">STT</th>
                    <th>Ngày</th>
                    <th>Phiếu/Lệnh</th>
                    <th>Mã VT</th>
                    <th>Tên Vật Tư & Quy Cách</th>
                    <th>Chiều</th>
                    <th>Dự Án Đối Ứng</th>
                    <th>Khối Lượng</th>
                    <th>SL Tờ/Cây</th>
                </tr>
            </thead>
            <tbody>
    `;
    
    let rows = document.querySelectorAll('#z93TableBody tr');
    let stt = 1;
    let totalKL = 0;
    
    rows.forEach(row => {
        if (row.style.display === 'none') return; 
        
        let date = row.cells[0].innerText;
        let phieuLenh = row.cells[1].innerText.replace(/\n/g, ' | ');
        let code = row.cells[2].innerText;
        let nameSpec = row.cells[3].innerText.replace(/\n/g, ' - ');
        let type = row.cells[4].innerText;
        let partner = row.cells[5].innerText;
        let kl = parseFloat(row.cells[6].innerText.replace(/,/g, '')) || 0;
        let slText = row.cells[7].innerText; 
        
        totalKL += kl;
        
        let typeColor = type.includes("Xuất") ? "#dc3545" : "#198754";

        html += `
        <tr>
            <td>${stt++}</td>
            <td>${date}</td>
            <td style="font-weight: bold;">${phieuLenh}</td>
            <td><span style="font-weight: bold;">${code}</span></td>
            <td class="text-left" style="color: #1a365d; font-weight: bold;">${nameSpec}</td>
            <td style="font-weight: bold; color: ${typeColor};">${type}</td>
            <td class="text-left">${partner}</td>
            <td class="text-right" style="font-weight: bold; color: #d97706;">${kl.toLocaleString('en-US')}</td>
            <td class="text-right">${slText}</td>
        </tr>
        `;
    });
    
    html += `
            </tbody>
            <tfoot>
                <tr style="background-color: #f8f9fa;">
                    <td colspan="7" class="text-right" style="font-weight: bold; color: #1a365d; text-transform: uppercase;">Tổng Khối Lượng:</td>
                    <td class="text-right" style="font-weight: bold; font-size: 13px; color: #d97706;">${totalKL.toLocaleString('en-US')}</td>
                    <td></td>
                </tr>
            </tfoot>
        </table>
    </body>
    </html>
    `;
    
    let printFrame = document.getElementById('pdfPrintFrame');
    if (!printFrame) {
        printFrame = document.createElement('iframe');
        printFrame.id = 'pdfPrintFrame';
        printFrame.style.position = 'absolute';
        printFrame.style.top = '-10000px';
        printFrame.style.left = '-10000px';
        document.body.appendChild(printFrame);
    }
    
    let doc = printFrame.contentWindow.document;
    doc.open();
    doc.write(html);
    doc.close();

    printFrame.onload = function() {
        setTimeout(() => {
            printFrame.contentWindow.focus();
            printFrame.contentWindow.print();
        }, 300); 
    };
}

function filterProgressDetailByDate() {
    let selectedDateStr = document.getElementById('filterProgressDate').value.trim(); 
    let rows = document.querySelectorAll('#progressTableBody tr');
    
    rows.forEach(row => {
        if (!selectedDateStr) {
            row.style.display = ''; 
            return;
        }
        
        let dateCell = row.cells[1].innerText || ""; 
        
        if (dateCell.includes(selectedDateStr)) {
            row.style.display = '';
        } else {
            row.style.display = 'none';
        }
    });
}

function exportProgressDetailPDF() {
    let selectedDate = document.getElementById('filterProgressDate').value;
    
    let typeName = globalSteelType === 'TAM' ? "THÉP TẤM" : (globalSteelType === 'HINH' ? "THÉP HÌNH" : "TỔNG QUAN");
    let title = `BÁO CÁO CHI TIẾT CẤP THÉP TRONG LỆNH (${typeName})`;
    if (selectedDate) title += " - NGÀY CẤP: " + selectedDate;
    
    let headerText = document.getElementById('progressTitle').innerText; 
    let dateStr = new Date().toLocaleDateString('vi-VN');

    let firstInput = document.querySelector('#progressTableBody .input-prog');
    let projectName = firstInput ? firstInput.getAttribute('data-project') : "Chưa xác định";
    
    let headerImgUrl = "https://i.postimg.cc/ZR4GtdBQ/image.png";

    let html = `
    <!DOCTYPE html>
    <html>
    <head>
        <title>${title}</title>
        <style>
            @page { 
                size: A4 landscape; /* XOAY NGANG GIẤY A4 */
                margin: 10mm 12mm 12mm 12mm; /* Lề Trên: 10mm, Phải/Dưới/Trái: 12mm */
            }
            body { 
                font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; 
                padding: 0;
                margin: 0;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
            }
            .report-header-img {
                width: 100%;
                max-height: 95px; /* Thu gọn chiều cao banner một chút cho hợp khổ ngang */
                object-fit: contain;
                display: block;
                margin: 0 auto 8px auto;
            }
            table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 12px; }
            th, td { border: 1px solid #1a365d; padding: 7px 8px; text-align: center; vertical-align: middle; }
            th { background-color: #f0b067; color: #000; font-weight: bold; text-transform: uppercase; font-size: 11px; }
            thead { display: table-header-group; }
            tfoot { display: table-row-group; }
            tr { page-break-inside: avoid; }
            .text-left { text-align: left; }
            .text-right { text-align: right; }
        </style>
    </head>
    <body>
        <div>
            <img src="${headerImgUrl}" class="report-header-img" alt="Header Banner" />
        </div>

        <div style="text-align: center; margin-bottom: 15px;">
            <h2 style="margin: 0; font-weight: bold; font-size: 18px; color: #d97706;">${title}</h2>
            <h4 style="margin: 4px 0; color: #1a365d;">${headerText}</h4>
            <h5 style="margin: 4px 0; color: #b91c1c; font-size: 14px; text-transform: uppercase;">DỰ ÁN: ${projectName}</h5>
            <p style="margin: 4px 0 0 0; font-style: italic; color: #555; font-size: 11px;">Ngày xuất báo cáo: ${dateStr}</p>
        </div>
        <table>
            <thead>
                <tr>
                    <th style="width: 35px;">STT</th>
                    <th style="width: 80px;">Mã VT</th>
                    <th>Tên Vật Tư</th>
                    <th style="width: 100px;">Quy Cách</th>
                    <th style="width: 80px;">Yêu Cầu</th>
                    <th style="width: 80px;">Đã Cấp</th>
                    <th style="width: 170px;">Lịch Sử Cấp</th>
                    <th style="width: 80px;">Còn Thiếu</th>
                    <th style="width: 80px;">Cấp Dư</th>
                    <th style="width: 50px;">ĐVT</th>
                </tr>
            </thead>
            <tbody>
    `;
    
    let rows = document.querySelectorAll('#progressTableBody tr');
    let stt = 1;
    let totalYeuCau = 0, totalDaCap = 0, totalConThieu = 0, totalCapDu = 0;
    
    rows.forEach(row => {
        if (row.style.display === 'none') return; 
        
        let code = row.cells[2].innerText;
        let name = row.cells[3].innerText;
        let spec = row.cells[4].innerText;
        
        let reqCell = row.cells[5];
        let reqSpanPcs = reqCell.querySelector('.text-danger');
        let yeuCau = 0;
        
        if (reqSpanPcs) {
            let match = reqSpanPcs.innerText.match(/(\d+(?:,\d+)*(?:\.\d+)?)/);
            if (match) yeuCau = parseFloat(match[1].replace(/,/g, '')) || 0;
        } else {
            let match = reqCell.innerText.match(/(\d+(?:,\d+)*(?:\.\d+)?)/);
            if (match) yeuCau = parseFloat(match[1].replace(/,/g, '')) || 0;
        }

        let daCapInput = row.cells[7].querySelector('input');
        let daCap = daCapInput ? (parseFloat(daCapInput.value) || 0) : 0;
        let uniqueKey = daCapInput ? daCapInput.getAttribute('data-key') : null;
        
        let historyHtml = '<span style="color: #999;">-</span>';
        if (uniqueKey) {
            let itemData = rawProgressData.find(r => r.uniqueKey === uniqueKey);
            if (itemData && itemData.historyLogs && itemData.historyLogs.length > 0) {
                historyHtml = [...itemData.historyLogs].reverse().map(log => {
                    let parts = log.split(' (');
                    if(parts.length === 2) {
                        let isAdd = parts[1].includes('+');
                        let color = isAdd ? '#198754' : '#dc3545';
                        return `<span style="color: #64748b; font-size: 10px;">${parts[0]}</span> <strong style="color: ${color}; font-size: 11px;">(${parts[1]}</strong>`;
                    }
                    return log;
                }).join('<div style="border-bottom: 1px dashed #cbd5e1; margin: 4px 0;"></div>');
            }
        }

        let unitText = row.cells[10].innerText.trim();
        if (reqSpanPcs && unitText.toUpperCase() === 'KG') {
            unitText = reqSpanPcs.innerText.replace(/[\d().,]/g, '').trim() || 'Tấm';
        }
        
        let conThieu = yeuCau - daCap;
        if (conThieu < 0) conThieu = 0; 
        
        let capDu = daCap - yeuCau;
        if (capDu < 0) capDu = 0;

        totalYeuCau += yeuCau;
        totalDaCap += daCap;
        totalConThieu += conThieu;
        totalCapDu += capDu;
        
        let displayConThieu = conThieu > 0 ? conThieu.toLocaleString('en-US') : '-';
        let displayCapDu = capDu > 0 ? `<span style="color: #dc3545;">${capDu.toLocaleString('en-US')}</span>` : '-';

        html += `
        <tr>
            <td>${stt++}</td>
            <td><span style="font-weight: bold;">${code}</span></td>
            <td class="text-left" style="color: #1a365d; font-weight: bold;">${name}</td>
            <td>${spec}</td>
            <td class="text-right">${yeuCau.toLocaleString('en-US')}</td>
            <td class="text-right" style="font-weight: bold; color: #198754; font-size: 13px;">${daCap.toLocaleString('en-US')}</td>
            <td class="text-right" style="line-height: 1.3;">${historyHtml}</td>
            <td class="text-right" style="font-weight: bold; color: #dc3545; font-size: 13px;">${displayConThieu}</td>
            <td class="text-right" style="font-weight: bold; font-size: 13px;">${displayCapDu}</td>
            <td>${unitText}</td>
        </tr>
        `;
    });
    
    html += `
            </tbody>
            <tfoot>
                <tr style="background-color: #f8f9fa;">
                    <td colspan="4" class="text-right" style="font-weight: bold; color: #1a365d;">TỔNG CỘNG:</td>
                    <td class="text-right" style="font-weight: bold; font-size: 12px;">${totalYeuCau.toLocaleString('en-US')}</td>
                    <td class="text-right" style="font-weight: bold; font-size: 13px; color: #198754;">${totalDaCap.toLocaleString('en-US')}</td>
                    <td></td>
                    <td class="text-right" style="font-weight: bold; font-size: 13px; color: #dc3545;">${totalConThieu.toLocaleString('en-US')}</td>
                    <td class="text-right" style="font-weight: bold; font-size: 13px; color: #dc3545;">${totalCapDu > 0 ? totalCapDu.toLocaleString('en-US') : '-'}</td>
                    <td></td>
                </tr>
            </tfoot>
        </table>
    </body>
    </html>
    `;
    
    let printFrame = document.getElementById('pdfPrintFrame');
    if (!printFrame) {
        printFrame = document.createElement('iframe');
        printFrame.id = 'pdfPrintFrame';
        printFrame.style.position = 'absolute';
        printFrame.style.top = '-10000px';
        printFrame.style.left = '-10000px';
        document.body.appendChild(printFrame);
    }
    
    let doc = printFrame.contentWindow.document;
    doc.open();
    doc.write(html);
    doc.close();

    let img = doc.querySelector('.report-header-img');
    let triggerPrint = () => {
        setTimeout(() => {
            printFrame.contentWindow.focus();
            printFrame.contentWindow.print();
        }, 300);
    };

    if (img && !img.complete) {
        img.onload = triggerPrint;
        img.onerror = triggerPrint;
    } else {
        triggerPrint();
    }
}

function showAppToast(msg, variant = "warning") {
    let container = document.getElementById('appToastContainer');
    if (!container) return;
    let el = document.createElement('div');
    el.className = `alert alert-${variant} shadow-lg fw-bold mb-2 py-2 px-3 rounded-3`;
    el.innerHTML = `<i class="fa-solid fa-circle-info me-2"></i>${msg}`;
    container.appendChild(el);
    setTimeout(() => { el.remove(); }, 3000);
}

function exportGlobalProgressPDF() {
    let selectedDate = document.getElementById('filterGlobalProgressDate').value.trim();
    if (!selectedDate) {
        showAppToast("Vui lòng click vào ô 'Chọn ngày báo cáo...' để chọn ngày xuất PDF!", "warning");
        return;
    }

    let pSelected = document.getElementById('projectFilter').value;
    
    let filteredData = rawProgressData.filter(r => {
        let matchSteel = isMatchSteelType(r);
        let matchProject = (pSelected === 'ALL' || r.project === pSelected);
        let matchDate = (r.lastUpdated && r.lastUpdated.includes(selectedDate));
        return matchSteel && matchProject && matchDate;
    });

    if (filteredData.length === 0) {
        let typeName = globalSteelType === 'TAM' ? "Thép Tấm" : (globalSteelType === 'HINH' ? "Thép Hình" : "Thép (Tổng Quan)");
        showAppToast(`Không có ${typeName} nào được cấp vào ngày ${selectedDate}`, "warning");
        return;
    }

    let typeName = globalSteelType === 'TAM' ? "THÉP TẤM" : (globalSteelType === 'HINH' ? "THÉP HÌNH" : "TỔNG QUAN");
    let title = `BÁO CÁO TỔNG HỢP CẤP THÉP HÀNG NGÀY (${typeName})`;
    let dateStr = new Date().toLocaleDateString('vi-VN');
    
    let html = `
    <!DOCTYPE html>
    <html>
    <head>
        <title>${title}</title>
        <style>
            @page { 
                size: A4 landscape; 
                margin: 0mm;
            }
            body { 
                font-family: 'Segoe UI', Arial, sans-serif; 
                padding: 12mm;
                margin: 0; color: #1e293b;
                -webkit-print-color-adjust: exact !important; 
                print-color-adjust: exact !important; 
            }
            .report-header {
                display: flex; justify-content: space-between; align-items: flex-start;
                border-bottom: 3px solid #1a365d; padding-bottom: 15px; margin-bottom: 20px;
            }
            .title-container { flex: 1; text-align: center; }
            .title-container h2 { margin: 0 0 8px 0; font-weight: 800; font-size: 22px; color: #1a365d; text-transform: uppercase; }
            .title-container p { margin: 0; color: #475569; font-size: 13px; font-weight: 600; }
            .meta-container { width: 150px; text-align: right; font-size: 11px; color: #64748b; }
            
            table { width: 100%; border-collapse: collapse; font-size: 11px; }
            th { 
                background-color: #1a365d; color: #ffffff; 
                padding: 12px 8px; text-align: center; font-weight: bold; 
                border: 1px solid #94a3b8; text-transform: uppercase; font-size: 10px;
            }
            td { padding: 10px 8px; border: 1px solid #cbd5e1; vertical-align: middle; }
            
            .row-even { background-color: #f8fafc; }
            .row-odd { background-color: #ffffff; }
            .group-border { border-top: 2px solid #1a365d; } 
            
            .text-left { text-align: left; }
            .text-center { text-align: center; }
            .text-right { text-align: right; }
            
            .lbl-sm { color: #64748b; font-size: 9px; font-weight: 600; }
            .val-md { color: #0f172a; font-size: 12px; font-weight: bold; }
            
            .vt-name { color: #1e40af; font-size: 12px; font-weight: bold; display: block; margin-bottom: 2px; }
            .vt-spec { color: #475569; font-size: 10px; }
            
            .sl-text { font-size: 11.5px; color: #334155; font-weight: bold; margin-bottom: 4px; display: block; }
            .kl-text { font-size: 13px; font-weight: bold; display: block; }
            
            .text-success { color: #15803d !important; }
            .text-danger { color: #b91c1c !important; }
            .text-primary { color: #1d4ed8 !important; }
            
            tfoot td { background-color: #e2e8f0; font-weight: bold; border-top: 2px solid #1a365d; }
        </style>
    </head>
    <body>
        <div style="display: flex; align-items: center; padding-bottom: 10px; margin-bottom: 5px; width: fit-content; margin: 0 auto;">
            <div style="width: 150px; text-align: center;">
                <img src="https://daidung.com/daidung-content/uploads/2022/11/logo-01.png" style="max-width: 110px;" onerror="this.style.display='none'">
            </div>
            <div style="flex: 1; padding-left: 20px;">
                <div style="color: #e53e3e; font-size: 16px; font-weight: bold; margin-bottom: 8px;">
                    CÔNG TY CỔ PHẦN CƠ KHÍ CHẾ TẠO ĐẠI DŨNG VŨNG TÀU
                </div>
                <div style="font-size: 12px; color: #333; font-weight: 500;">
                    <div style="margin-bottom: 6px;">Đường Số 12, KCN Đông Xuyên, Phường Rạch Dừa, TP. Vũng Tàu, Tỉnh Bà Rịa - Vũng Tàu, VN</div>
                    <div style="display: flex; gap: 30px;">
                        <span>sale@daidung.vn</span>
                        <span>(84) 28 3868 1689</span>
                        <span>www.daidung.com</span>
                    </div>
                </div>
            </div>
        </div>
        <div style="border-bottom: 4px solid #e53e3e; margin-bottom: 20px;"></div>
        <div class="report-header">
            <div class="title-container">
                <h2>${title}</h2>
                <p>NGÀY CẤP: <span style="color: #e53e3e;">${selectedDate}</span> &nbsp;|&nbsp; DỰ ÁN: <span style="color: #e53e3e;">${pSelected === 'ALL' ? 'TẤT CẢ' : pSelected}</span></p>
            </div>
            <div class="meta-container">
                Ngày xuất:<br>${dateStr}
            </div>
        </div>
        
        <table>
            <thead>
                <tr>
                    <th style="width: 30px;">STT</th>
                    <th style="width: 100px;">Phiếu | Lệnh</th>
                    <th style="width: 80px;">Mã VT</th>
                    <th>Tên Vật Tư & Quy Cách</th>
                    <th style="width: 120px;">Yêu Cầu<br><span style="font-weight: normal; font-size: 9px; color: #cbd5e1;">(SL & Khối lượng)</span></th>
                    <th style="width: 120px;">Đã Xuất<br><span style="font-weight: normal; font-size: 9px; color: #cbd5e1;">(SL & Khối lượng)</span></th>
                    <th style="width: 120px;">Còn Lại<br><span style="font-weight: normal; font-size: 9px; color: #cbd5e1;">(SL & Khối lượng)</span></th>
                    <th style="width: 150px;">Tên Dự Án</th>
                </tr>
            </thead>
            <tbody>
    `;
    
    let stt = 1;
    let totalSLYeuCau = 0, totalSLDaCap = 0, totalSLConThieu = 0;
    let totalKGYeuCau = 0, totalKGDaCap = 0, totalKGConThieu = 0;
    
    filteredData.sort((a, b) => {
        let diff = (a.colL || "").localeCompare(b.colL || "");
        if (diff === 0) return (a.colM || "").localeCompare(b.colM || "");
        return diff;
    });

    let lastPhieu = "";
    
    const formatN = (num) => Number(num).toLocaleString('en-US', { maximumFractionDigits: 2 });

    filteredData.forEach((item, index) => {
        let currentPhieu = item.colL || '-';
        let groupBorderClass = (currentPhieu !== lastPhieu && index > 0) ? "group-border" : "";
        let rowColorClass = (index % 2 === 0) ? "row-even" : "row-odd";
        let phieuLenhHtml = `<span class="lbl-sm">P:</span> <span class="val-md">${currentPhieu}</span><br><span class="lbl-sm">L:</span> <span class="val-md">${item.colM || '-'}</span>`;
        
        let isAltUnitKG = (item.altUnit || '').toUpperCase().trim() === 'KG';
        
        let reqKg = (item.qtyKG > 0) ? item.qtyKG : item.qty;
        
        let reqPcs = 0;
        if (item.manualQty !== null && item.manualQty !== undefined && item.manualQty > 0) {
            reqPcs = parseFloat(item.manualQty);
        } else if (item.hsqd > 0 && !isAltUnitKG) {
            reqPcs = item.qty; 
        }
        
        let isPcsMode = reqPcs > 0;
        let progInputRaw = parseFloat(item.progQty) || 0; 
        
        let donePcs = 0, doneKg = 0;
        
        if (isPcsMode) {
            donePcs = progInputRaw;
            doneKg = (reqPcs > 0) ? (progInputRaw / reqPcs) * reqKg : 0; 
        } else {
            doneKg = progInputRaw;
        }

        let missingPcs = isPcsMode ? (reqPcs - donePcs) : 0;
        if (missingPcs < 0) missingPcs = 0;
        
        let missingKg = reqKg - doneKg;
        if (missingKg < 0) missingKg = 0;
        
        totalSLYeuCau += isPcsMode ? reqPcs : 0;
        totalSLDaCap += isPcsMode ? donePcs : 0;
        totalSLConThieu += isPcsMode ? missingPcs : 0;

        totalKGYeuCau += reqKg;
        totalKGDaCap += doneKg;
        totalKGConThieu += missingKg;
        
        let unitText = isPcsMode ? (isAltUnitKG ? 'Tấm' : (item.altUnit || 'Tấm')) : '';

        let htmlReqPcs = isPcsMode ? `${formatN(reqPcs)} <small>${unitText}</small>` : `-`;
        let htmlReqKg = `${formatN(reqKg)} KG`;
        
        let htmlDonePcs = isPcsMode ? `${formatN(donePcs)} <small>${unitText}</small>` : `-`;
        let htmlDoneKg = `${formatN(doneKg)} KG`;
        
        let htmlMissPcs = isPcsMode ? `${formatN(missingPcs)} <small>${unitText}</small>` : `-`;
        let htmlMissKg = `${formatN(missingKg)} KG`;

        html += `
        <tr class="${rowColorClass}${groupBorderClass}">
            <td class="text-center">${stt++}</td>
            <td class="text-left">${phieuLenhHtml}</td>
            <td class="text-center"><span class="val-md">${item.code}</span></td>
            <td class="text-left">
                <span class="vt-name">${item.name}</span>
                <span class="vt-spec">${item.spec}</span>
            </td>
            <td class="text-right">
                <span class="sl-text">${htmlReqPcs}</span>
                <span class="kl-text">${htmlReqKg}</span>
            </td>
            <td class="text-right">
                <span class="sl-text text-success">${htmlDonePcs}</span>
                <span class="kl-text text-success">${htmlDoneKg}</span>
            </td>
            <td class="text-right">
                <span class="sl-text text-danger">${htmlMissPcs}</span>
                <span class="kl-text text-danger">${htmlMissKg}</span>
            </td>
            <td class="text-left"><span class="val-md" style="color: #334155;">${item.project || ''}</span></td>
        </tr>
        `;
        
        lastPhieu = currentPhieu;
    });
    
    html += `
            <tr style="background-color: #e2e8f0;">
                <td colspan="4" class="text-right" style="color: #1a365d; font-size: 13px; font-weight: bold; border-top: 2px solid #1a365d;">TỔNG CỘNG:</td>
                <td class="text-right" style="border-top: 2px solid #1a365d;">
                    <span class="sl-text">${formatN(totalSLYeuCau)} Tấm/Cây</span>
                    <span class="kl-text" style="font-size: 14px;">${formatN(totalKGYeuCau)} KG</span>
                </td>
                <td class="text-right" style="border-top: 2px solid #1a365d;">
                    <span class="sl-text text-success">${formatN(totalSLDaCap)} Tấm/Cây</span>
                    <span class="kl-text text-success" style="font-size: 14px;">${formatN(totalKGDaCap)} KG</span>
                </td>
                <td class="text-right" style="border-top: 2px solid #1a365d;">
                    <span class="sl-text text-danger">${formatN(totalSLConThieu)} Tấm/Cây</span>
                    <span class="kl-text text-danger" style="font-size: 14px;">${formatN(totalKGConThieu)} KG</span>
                </td>
                <td style="border-top: 2px solid #1a365d;"></td>
            </tr>
            </tbody>
        </table>
    </body>
    </html>
    `;
    
    let printFrame = document.getElementById('pdfPrintFrame');
    if (!printFrame) {
        printFrame = document.createElement('iframe');
        printFrame.id = 'pdfPrintFrame';
        printFrame.style.position = 'absolute';
        printFrame.style.top = '-10000px';
        printFrame.style.left = '-10000px';
        document.body.appendChild(printFrame);
    }
    
    let doc = printFrame.contentWindow.document;
    doc.open();
    doc.write(html);
    doc.close();

    printFrame.onload = function() {
        setTimeout(() => {
            printFrame.contentWindow.focus();
            printFrame.contentWindow.print();
        }, 300); 
    };
}

    function getAvailablePhieuBu(itemCode, currentPhieu, currentProject, sourceDateStr) {
        let phieuItems = new Map();
        let sourceDateObj = parseDateObj(sourceDateStr);

        rawProgressData.forEach(r => {
            if (!isMatchSteelType(r)) return;
            let rCodeStr = String(r.code || "").trim();
            let itemCodeStr = String(itemCode || "").trim();
            let rProjectStr = String(r.project || "").trim();
            let currentProjectStr = String(currentProject || "").trim();
            let rPhieuStr = String(r.colL || "").trim();
            let currentPhieuStr = String(currentPhieu || "").trim();

            if (rCodeStr === itemCodeStr && (rPhieuStr !== currentPhieuStr || rProjectStr !== currentProjectStr)) {
                let reqQty = parseFloat(r.qty) || 0;
                let doneQty = parseFloat(r.progQty) || 0;
                
                if (reqQty > doneQty) {
                    let targetDateObj = parseDateObj(r.date);
                    if (!sourceDateObj || !targetDateObj || targetDateObj >= sourceDateObj) {
                        phieuItems.set(r.uniqueKey, r);
                    }
                }
            }
        });
        return Array.from(phieuItems.values());
    }

    function toggleProgressArea() { toggleSidePanel('progressArea', showProgressGrid); }

    function openOverAllocatedView() { showSidePanel('overAllocatedArea', renderOverAllocatedTable, false); }

    function renderOverAllocatedTable() {
        let tbody = document.getElementById('overAllocatedTableBody');
        if (!tbody) return;
        let pSelected = document.getElementById('projectFilter').value;

        let ticketStatus = {};
        rawProgressData.forEach(r => {
            if (!isMatchSteelType(r)) return;

            let key = (r.colL || "") + "|" + (r.colM || "") + "|" + (r.project || "");
            if (!ticketStatus[key]) ticketStatus[key] = { hasOver: false, hasMissing: false };

            let pQty = parseFloat(r.progQty) || 0;
            let rQty = parseFloat(r.qty) || 0;

            if (pQty > rQty && rQty > 0) ticketStatus[key].hasOver = true;
            if (pQty < rQty && rQty > 0) ticketStatus[key].hasMissing = true;
        });

        let overTickets = new Set();
        rawProgressData.forEach(r => {
            if (!isMatchSteelType(r)) return;

            let key = (r.colL || "") + "|" + (r.colM || "") + "|" + (r.project || "");
            let isProjMatch = (pSelected === 'ALL' || r.project === pSelected);
            let tStatus = ticketStatus[key];
            
            if (isProjMatch && tStatus.hasOver && !tStatus.hasMissing) {
                overTickets.add(key);
            }
        });

        let overItems = rawProgressData.filter(r => {
            if (!isMatchSteelType(r)) return false;
            
            let key = (r.colL || "") + "|" + (r.colM || "") + "|" + (r.project || "");
            return overTickets.has(key);
        });

        if (overItems.length === 0) {
            tbody.innerHTML = '<tr><td colspan="10" class="text-center py-5 text-muted"><i class="fa-solid fa-check-circle me-2 text-success fs-4"></i><br>Tuyệt vời! Không có Lệnh nào bị cấp dư.</td></tr>';
            return;
        }

        overItems.sort((a, b) => {
            let diff = (a.colL || "").localeCompare(b.colL || "");
            if (diff === 0) return (a.colM || "").localeCompare(b.colM || "");
            return diff;
        });

        let htmlStr = '';
        let lastPhieu = "";
        
        overItems.forEach(item => {
            let currentPhieu = item.colL;
            let isNewGroup = (currentPhieu !== lastPhieu);
            let borderStyle = (isNewGroup && lastPhieu !== "") ? 'border-top: 3px solid #1a365d;' : '';
            
            let pQty = parseFloat(item.progQty) || 0;
            let rQty = parseFloat(item.qty) || 0;
            let isOverAllocated = (pQty > rQty && rQty > 0);
            let overQty = isOverAllocated ? (pQty - rQty) : 0;
            
            let extraTd = '';

            if (isOverAllocated) {
                let availablePhieus = getAvailablePhieuBu(item.code, item.colL, item.project, item.date);
                if (availablePhieus.length > 0) {
                    let options = availablePhieus.map(p => `<option value="${p.uniqueKey}">P:${p.colL} | L:${p.colM} - ${p.project}</option>`).join('');
                    extraTd = `
                    <td class="text-center bg-danger bg-opacity-10 border-start border-danger p-2" style="min-width: 220px;">
                        <div class="d-flex flex-column gap-1">
                            <span class="badge bg-danger shadow-sm mb-1">Dư tối đa: ${fmt(overQty)}</span>
                            <input type="number" id="input-bu-${item.uniqueKey}" class="form-control form-control-sm border-danger fw-bold text-center text-danger shadow-sm" value="${overQty}" max="${overQty}" min="0.01" step="0.01">
                            <select class="form-select form-select-sm border-danger text-danger fw-bold shadow-sm" id="select-bu-${item.uniqueKey}">
                                <option value="">- Chọn Phiếu bù -</option>
                                ${options}
                            </select>
                            <button class="btn btn-sm btn-danger fw-bold w-100 shadow-sm" onclick="applyDeduction('${item.uniqueKey}', '${item.code}', ${overQty})">
                                <i class="fa-solid fa-right-left me-1"></i> Chuyển Bù
                            </button>
                        </div>
                    </td>`;
                } else {
                    extraTd = `
                    <td class="text-center bg-danger bg-opacity-10 border-start border-danger align-middle p-2" style="min-width: 220px;">
                        <span class="badge bg-danger shadow-sm mb-2 fs-6">Đang dư: ${fmt(overQty)}</span><br>
                        <span class="text-secondary small fw-bold" style="line-height: 1.2; display: block;">
                            <i class="fa-solid fa-ban text-danger me-1"></i>Không có phiếu ở tương lai để bù.
                        </span>
                    </td>`;
                }
            } else {
                extraTd = `
                <td class="text-center align-middle border-start border-secondary p-2" style="min-width: 220px;">
                    <span class="badge bg-light text-secondary border shadow-sm px-3 py-2"><i class="fa-solid fa-check me-1"></i>Bình thường</span>
                </td>`;
            }

            htmlStr += `
            <tr class="align-middle" style="${borderStyle}">
                <td class="text-center fw-bold text-primary bg-light">
                    <span class="text-dark">P: ${item.colL}</span><br><span class="text-secondary small">L: ${item.colM}</span>
                </td>
                <td class="text-center fw-bold text-dark">${item.date}</td>
                <td class="text-center"><span class="badge bg-secondary">${item.code}</span></td>
                <td class="fw-bold text-primary text-wrap" style="min-width: 150px;">${item.name}</td>
                <td><small class="bg-white border p-1 rounded fw-bold">${item.spec}</small></td>
                <td class="text-end fw-bold text-danger">${fmt(rQty)}</td>
                <td class="text-center fw-bold text-success">${fmt(pQty)}</td>
                <td class="text-center"><small class="text-wrap" style="max-width: 150px; display: inline-block;">${item.colP || '-'}</small></td>
                <td><small class="text-muted">${item.project}</small></td>
                ${extraTd}
            </tr>`;
            lastPhieu = currentPhieu;
        });

        tbody.innerHTML = htmlStr;
    }

    function applyDeduction(sourceKey, itemCode, maxOverQty) {
        let selectEl = document.getElementById(`select-bu-${sourceKey}`);
        let inputEl = document.getElementById(`input-bu-${sourceKey}`); 
        let targetUniqueKey = selectEl.value;
        let transferQty = parseFloat(inputEl.value) || 0; 
        
        if (!targetUniqueKey) { showAppToast("Vui lòng chọn Phiếu đích để bù khối lượng!", "warning"); selectEl.focus(); return; }
        if (transferQty <= 0) { showAppToast("Số lượng chuyển bù phải lớn hơn 0!", "warning"); inputEl.focus(); return; }
        if (transferQty > maxOverQty) { showAppToast(`Số lượng vượt quá số dư (${fmt(maxOverQty)})!`, "warning"); inputEl.focus(); return; }

        let sourceItem = rawProgressData.find(r => r.uniqueKey === sourceKey);
        let targetItem = rawProgressData.find(r => r.uniqueKey === targetUniqueKey);

        if (!sourceItem) { showAppToast("Không tìm thấy dòng cấp dư cần khấu trừ!", "danger"); return; }
        if (!targetItem) { showAppToast("Không tìm thấy mã vật tư này trong Phiếu đích!", "danger"); return; }
        if (String(targetItem.code || "").trim() !== String(itemCode || "").trim()) {
            showAppToast("Mã vật tư của Phiếu đích không khớp!", "danger");
            return;
        }

        sourceItem.progQty -= transferQty; targetItem.progQty += transferQty;

        let noteSource = `[Đã bù ${fmt(transferQty)} sang P:${targetItem.colL}]`;
        let noteTarget = `[Nhận bù ${fmt(transferQty)} từ P:${sourceItem.colL}]`;
        sourceItem.colP = (sourceItem.colP ? sourceItem.colP + " | " : "") + noteSource;
        targetItem.colP = (targetItem.colP ? targetItem.colP + " | " : "") + noteTarget;

        let updates = [
            { uniqueKey: sourceItem.uniqueKey, colL: sourceItem.colL, colM: sourceItem.colM, code: sourceItem.code, spec: sourceItem.spec, name: sourceItem.name, project: sourceItem.project, progQty: sourceItem.progQty, colO: sourceItem.colO, colP: sourceItem.colP },
            { uniqueKey: targetItem.uniqueKey, colL: targetItem.colL, colM: targetItem.colM, code: targetItem.code, spec: targetItem.spec, name: targetItem.name, project: targetItem.project, progQty: targetItem.progQty, colO: targetItem.colO, colP: targetItem.colP }
        ];

        let btn = selectEl.nextElementSibling;
        let originalHtml = btn.innerHTML; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>...';

        if (window.KhoThepAPI && KhoThepAPI.hasApiConfigured()) {
            KhoThepAPI.saveProgressToSheet(updates).then(res => {
                showAppToast("Đã chuyển bù khối lượng và ghi chú thành công!", "success");
                refreshData(true); 
            }).catch(err => {
                showAppToast("Lỗi khi lưu: " + err.message, "danger"); btn.innerHTML = originalHtml;
            });
        } else {
            setTimeout(() => {
                showAppToast("Đã chuyển bù thành công (Mock)!", "success");
                renderOverAllocatedTable();
            }, 1000);
        }
    }

function applyManualSync(uniqueKey, unit) {
    let inputEl = document.getElementById(`sync-val-${uniqueKey}`);
    let pcs = parseFloat(inputEl.value);
    
    if (isNaN(pcs) || pcs <= 0) {
        showAppToast("Vui lòng nhập số lượng hợp lệ!", "warning");
        inputEl.focus();
        return;
    }

    inputEl.setAttribute('data-changed', 'true');
    inputEl.defaultValue = pcs; 

    let reqLbl = document.getElementById(`lbl-req-pcs-${uniqueKey}`);
    if (reqLbl) {
        reqLbl.className = 'text-danger fw-bold';
        reqLbl.innerText = `(${pcs} ${unit})`;
    }

    let progInp = document.getElementById(`prog-input-${uniqueKey}`);
    if (progInp) {
        progInp.setAttribute('onchange', `updateRowStatus(this, ${pcs}, '${uniqueKey}')`);
        progInp.setAttribute('onkeyup', `updateRowStatus(this, ${pcs}, '${uniqueKey}')`);
        updateRowStatus(progInp, pcs, uniqueKey);
    }

    let btn = inputEl.nextElementSibling;
    btn.classList.replace('btn-primary', 'btn-success');
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
    setTimeout(() => {
        btn.classList.replace('btn-success', 'btn-primary');
        btn.innerHTML = '<i class="fa-solid fa-rotate"></i>';
    }, 1500);

    openPasswordModal('progress');
}

function exportToExcel(event, reportType) {
    if (event) event.preventDefault();
    
    let tableHtml = "";
    let filename = "";

    if (reportType === 'TON') {
        tableHtml = document.querySelector('#inventoryModal table').outerHTML;
        filename = 'Bao_Cao_Ton_Kho.xls';
    } else if (reportType === 'NHAP' || reportType === 'XUAT') {
        tableHtml = document.querySelector('#transactionModal table').outerHTML;
        filename = 'Chi_Tiet_Giao_Dich.xls';
    } else {
        tableHtml = document.querySelector('#dataTable').outerHTML;
        filename = 'Nhat_Ky_Tong_Hop.xls';
    }

    let template = `
        <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
        <head>
            <meta charset="utf-8">
            <!--[if gte mso 9]>
            <xml>
                <x:ExcelWorkbook>
                    <x:ExcelWorksheets>
                        <x:ExcelWorksheet>
                            <x:Name>Du Lieu</x:Name>
                            <x:WorksheetOptions>
                                <x:DisplayGridlines/>
                            </x:WorksheetOptions>
                        </x:ExcelWorksheet>
                    </x:ExcelWorksheets>
                </x:ExcelWorkbook>
            </xml>
            <![endif]-->
            <style>
                table { border-collapse: collapse; font-family: Arial, sans-serif; font-size: 12px; }
                th, td { border: 1px solid #000000; padding: 6px; vertical-align: middle; text-align: left;}
                th { background-color: #f2f2f2; font-weight: bold; text-align: center; }
            </style>
        </head>
        <body>
            ${tableHtml}
        </body>
        </html>
    `;

    let blob = new Blob([template], { type: 'application/vnd.ms-excel' });
    let link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

