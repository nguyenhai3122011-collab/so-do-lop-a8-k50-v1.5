/*
 * Sơ đồ lớp — ứng dụng tĩnh, không cần backend.
 * Dữ liệu khởi tạo được lấy từ ./latest.json khi chạy trên GitHub Pages.
 */
(() => {
  'use strict';

  const STORAGE_KEY = 'so-do-lop-github-v2';
  const MAX_HISTORY = 40;
  const DEFAULT_DATA = {
    title: '10A8',
    rows: 6,
    cols: 9,
    aisleCols: [4],
    seats: []
  };

  const $ = (selector) => document.querySelector(selector);
  const els = {
    className: $('#className'), rowsInput: $('#rowsInput'), colsInput: $('#colsInput'), aisleInput: $('#aisleInput'),
    studentCount: $('#studentCount'), emptyCount: $('#emptyCount'), occupancyCount: $('#occupancyCount'), layoutDescription: $('#layoutDescription'),
    workspaceTitle: $('#workspaceTitle'), diagramTitle: $('#diagramTitle'), diagramStudents: $('#diagramStudents'), diagramMetaSep: $('#diagramMetaSep'), diagramDate: $('#diagramDate'), schoolYear: $('#schoolYear'),
    grid: $('#seatGrid'), gridViewport: $('#gridViewport'), diagramPrint: $('#diagramPrint'),
    rosterList: $('#rosterList'), rosterCount: $('#rosterCount'), rosterEmpty: $('#rosterEmpty'), searchInput: $('#searchInput'), clearSearchBtn: $('#clearSearchBtn'),
    zoomRange: $('#zoomRange'), fullscreenBtn: $('#fullscreenBtn'), fullscreenIcon: $('#fullscreenIcon'), selectionBar: $('#selectionBar'), selectionText: $('#selectionText'),
    themeToggle: $('#themeToggle'), themeToggleIcon: $('#themeToggleIcon'), themeMenu: $('#themeMenu'),
    undoBtn: $('#undoBtn'), redoBtn: $('#redoBtn'), jsonFile: $('#jsonFile'), toast: $('#toast'),
    editModal: $('#editModal'), editForm: $('#editForm'), editName: $('#editName'), editPosition: $('#editPosition'), deleteSeatBtn: $('#deleteSeatBtn'),
    confirmModal: $('#confirmModal'), confirmTitle: $('#confirmTitle'), confirmMessage: $('#confirmMessage'), confirmAcceptBtn: $('#confirmAcceptBtn'), confirmCancelBtn: $('#confirmCancelBtn'),
    loadErrorModal: $('#loadErrorModal'), closeLoadErrorBtn: $('#closeLoadErrorBtn'), createNewFromErrorBtn: $('#createNewFromErrorBtn'),
    exportModal: $('#exportModal'), exportForm: $('#exportForm'), exportKindText: $('#exportKindText'), exportAcceptBtn: $('#exportAcceptBtn'),
    closeExportBtn: $('#closeExportBtn'), cancelExportBtn: $('#cancelExportBtn'),
    optSeatNumbers: $('#optSeatNumbers'), optAisleLabel: $('#optAisleLabel'), optTeacherLabel: $('#optTeacherLabel'), optDoorLabel: $('#optDoorLabel'), optFooter: $('#optFooter'),
    optTeacherView: $('#optTeacherView'), optBorder: $('#optBorder'), optFont: $('#optFont'), optColor: $('#optColor'), optFontSize: $('#optFontSize'), optFontSizeVal: $('#optFontSizeVal'),
    previewModal: $('#previewModal'), previewImg: $('#previewImg'), previewDownloadBtn: $('#previewDownloadBtn'), previewCloseBtn: $('#previewCloseBtn'), previewCancelBtn: $('#previewCancelBtn'),
    randomModal: $('#randomModal'), randomForm: $('#randomForm'), randomDuration: $('#randomDuration'), randomDurationVal: $('#randomDurationVal'), randomReveal: $('#randomReveal'), randomCloseBtn: $('#randomCloseBtn'), randomCancelBtn: $('#randomCancelBtn'),
    quickInputModal: $('#quickInputModal'), quickInputForm: $('#quickInputForm'), quickNames: $('#quickNames'), quickRows: $('#quickRows'), quickCols: $('#quickCols'), quickAisle: $('#quickAisle'), quickInputCloseBtn: $('#quickInputCloseBtn'), quickInputCancelBtn: $('#quickInputCancelBtn'), quickInputBtn: $('#quickInputBtn'),
    workspace: $('.workspace-area')
  };

  let data = normaliseData(DEFAULT_DATA);
  let ui = { zoom: 92, theme: 'light', selected: null, search: '' };
  let sourceFingerprint = null;
  let activeSeedFile = 'latest.json';
  let undoStack = [];
  let redoStack = [];
  let draggedIndex = null;
  let editingIndex = null;
  let titleBeforeEdit = data.title;
  let toastTimer = null;
  let confirmResolver = null;
  let pendingExport = null;
  let isExporting = false;
  let lastFocusBeforeModal = null;
  let suppressSeatClick = false;

  function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function cleanName(value) { return String(value ?? '').replace(/\s+/g, ' ').trim(); }
  function safeTitle(value) { return cleanName(value).slice(0, 50) || 'Lớp mới'; }
  function formatWorkspaceTitle(title) {
    const t = safeTitle(title);
    return /^lớp\b/i.test(t) ? t : `Lớp ${t}`;
  }
  function formatDiagramTitle(title) {
    const t = safeTitle(title);
    return /^lớp\b/i.test(t) ? `SƠ ĐỒ ${t.toLocaleUpperCase('vi')}` : `SƠ ĐỒ LỚP ${t.toLocaleUpperCase('vi')}`;
  }
  function foldVietnamese(value) {
    return String(value ?? '').toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
  }

  function normaliseData(payload) {
    const raw = payload && typeof payload === 'object' ? payload : {};
    const rows = clamp(Number.parseInt(raw.rows, 10) || 6, 1, 20);
    const cols = clamp(Number.parseInt(raw.cols, 10) || 9, 1, 20);
    const total = rows * cols;
    let aisleCols;
    if (Array.isArray(raw.aisleCols)) {
      aisleCols = raw.aisleCols.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < cols);
    } else {
      aisleCols = cols >= 3 && cols % 2 === 1 ? [Math.floor(cols / 2)] : [];
    }
    aisleCols = [...new Set(aisleCols)].sort((a, b) => a - b);
    if (aisleCols.length >= cols) aisleCols = aisleCols.slice(0, Math.max(0, cols - 1));
    const seats = Array.isArray(raw.seats) ? raw.seats.slice(0, total).map(cleanName) : [];
    while (seats.length < total) seats.push('');
    aisleCols.forEach((col) => {
      for (let row = 0; row < rows; row += 1) seats[row * cols + col] = '';
    });
    return { title: safeTitle(raw.title || '10A8'), rows, cols, aisleCols, seats };
  }

  function createEmptyLayout() {
    return { title: 'Lớp mới', rows: 6, cols: 9, aisleCols: [4], seats: Array(54).fill('') };
  }

  function fingerprint(value) {
    const string = JSON.stringify(normaliseData(value));
    let hash = 2166136261;
    for (let i = 0; i < string.length; i += 1) {
      hash ^= string.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return `${hash >>> 0}:${string.length}`;
  }

  function isAisle(index, subject = data) { return subject.aisleCols.includes(index % subject.cols); }
  function usableIndexes(subject = data) {
    return Array.from({ length: subject.rows * subject.cols }, (_, index) => index).filter((index) => !isAisle(index, subject));
  }
  function studentIndexes(subject = data) { return usableIndexes(subject).filter((index) => Boolean(cleanName(subject.seats[index]))); }
  function getPosition(index, subject = data) {
    const row = Math.floor(index / subject.cols) + 1;
    const column = (index % subject.cols) + 1;
    return `H${row} · C${column}`;
  }
  function seatOrdinal(index, subject = data) {
    const position = usableIndexes(subject).indexOf(index);
    return position >= 0 ? position + 1 : index + 1;
  }
  function displaySeatNumber(index, subject = data) {
    return String(seatOrdinal(index, subject)).padStart(2, '0');
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2600);
  }

  /* Tùy chọn bố cục cho file xuất (PNG/PDF/bản in). */
  const EXPORT_OPTIONS_KEY = 'so-do-lop-export-options-v1';

  function defaultExportOptions() {
    return { seatNumbers: false, aisleLabel: '', teacherLabel: 'BÀN GIÁO VIÊN', doorLabel: 'CỬA RA VÀO', showFooter: true, teacherView: false, border: 1, font: '', color: 'color', fontSize: 12 };
  }

  function loadExportOptions() {
    try {
      const saved = JSON.parse(localStorage.getItem(EXPORT_OPTIONS_KEY));
      return saved && typeof saved === 'object' ? { ...defaultExportOptions(), ...saved } : defaultExportOptions();
    } catch (error) {
      return defaultExportOptions();
    }
  }

  function saveExportOptions() {
    try { localStorage.setItem(EXPORT_OPTIONS_KEY, JSON.stringify(exportOptions)); } catch (error) { /* bỏ qua */ }
  }

  let exportOptions = loadExportOptions();

  function setAisleLabels(root, label) {
    const text = String(label || '').trim();
    root.querySelectorAll('.aisle').forEach((aisle) => {
      aisle.textContent = '';
      if (text) {
        const span = document.createElement('span');
        span.className = 'aisle-label';
        span.textContent = text;
        aisle.appendChild(span);
      }
    });
  }

  function setFrontLabel(box, label) {
    if (!box) return;
    const text = String(label || '').trim();
    const labelEl = box.querySelector('.front-label');
    if (text) {
      if (labelEl) labelEl.textContent = text;
      box.style.display = '';
    } else {
      box.style.display = 'none';
    }
  }

  function applyFrontSection(root, teacherLabel, doorLabel) {
    const teacherText = String(teacherLabel || '').trim();
    const doorText = String(doorLabel || '').trim();
    setFrontLabel(root.querySelector('.teacher-desk'), teacherText);
    setFrontLabel(root.querySelector('.door'), doorText);
    const frontRow = root.querySelector('.front-of-room');
    if (frontRow) frontRow.style.display = teacherText || doorText ? '' : 'none';

    const ruler = root.querySelector('.grid-ruler');
    if (ruler) {
      const rulerTeacher = ruler.querySelector('[data-ruler-teacher]');
      const rulerDoor = ruler.querySelector('[data-ruler-door]');
      if (rulerTeacher) {
        rulerTeacher.textContent = teacherText === 'BÀN GIÁO VIÊN' ? 'Bàn giáo viên' : teacherText;
        rulerTeacher.style.visibility = teacherText ? '' : 'hidden';
      }
      if (rulerDoor) {
        rulerDoor.textContent = doorText === 'CỬA RA VÀO' ? 'Cửa ra vào' : doorText;
        rulerDoor.style.visibility = doorText ? '' : 'hidden';
      }
      ruler.style.display = teacherText || doorText ? '' : 'none';
    }
  }

  function applyLiveOptions() {
    setAisleLabels(els.grid, exportOptions.aisleLabel);
    applyFrontSection(els.diagramPrint, exportOptions.teacherLabel, exportOptions.doorLabel);
    const footer = els.diagramPrint.querySelector('.diagram-footer');
    if (footer) footer.style.display = exportOptions.showFooter ? '' : 'none';
  }

  function applyTheme(theme, save = false) {
    ui.theme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = ui.theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', ui.theme === 'dark' ? '#101728' : '#315efb');
    els.themeToggleIcon.innerHTML = ui.theme === 'dark'
      ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>'
      : '<path d="M21 12.8A8.5 8.5 0 1 1 11.2 3 6.7 6.7 0 0 0 21 12.8Z"/>';
    els.themeToggle.title = ui.theme === 'dark' ? 'Giao diện tối' : 'Giao diện sáng';
    els.themeToggle.setAttribute('aria-label', els.themeToggle.title);
    document.querySelectorAll('[data-theme-choice]').forEach((button) => {
      const active = button.dataset.themeChoice === ui.theme;
      button.classList.toggle('active', active);
      button.setAttribute('aria-checked', String(active));
    });
    if (save) saveLocal();
  }

  function closeThemeMenu() {
    els.themeMenu.hidden = true;
    els.themeToggle.setAttribute('aria-expanded', 'false');
  }

  function saveLocal() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 2, savedAt: Date.now(), sourceFingerprint, data, ui: { zoom: ui.zoom, theme: ui.theme }
      }));
    } catch (error) {
      /* trình duyệt đầy hoặc chặn localStorage: bỏ qua */
    }
  }

  function readLocal() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return saved && saved.data && Array.isArray(saved.data.seats) ? saved : null;
    } catch (error) {
      return null;
    }
  }

  function updateHistoryButtons() {
    els.undoBtn.disabled = undoStack.length === 0;
    els.redoBtn.disabled = redoStack.length === 0;
  }

  // Kích thước được tính bằng JavaScript để các ô tự đổi tỉ lệ khi xoay/đổi màn hình.
  // Ở điện thoại, giới hạn tối thiểu giữ tên học sinh còn đọc được và cho phép cuộn ngang.
  function applyZoomStyles() {
    const isFullscreen = els.workspace.classList.contains('fullscreen-board');
    const compact = !isFullscreen && window.matchMedia('(max-width: 560px)').matches;
    const seatMin = isFullscreen
      ? Math.max(92, ui.zoom)
      : (compact ? Math.max(58, Math.round(ui.zoom * 0.72)) : ui.zoom);
    const seatHeight = compact
      ? Math.max(70, Math.min(105, Math.round(ui.zoom * 0.78)))
      : Math.max(84, Math.min(128, Math.round(ui.zoom * 0.96)));
    const seatFont = compact
      ? Math.max(9, Math.min(13, Math.round(ui.zoom * 0.12)))
      : Math.max(9, Math.min(14, Math.round(ui.zoom * 0.132)));
    const root = document.documentElement.style;
    root.setProperty('--seat-size', `${ui.zoom}px`);
    root.setProperty('--seat-height', `${seatHeight}px`);
    root.setProperty('--seat-font', `${seatFont}px`);
    els.grid.style.setProperty('--seat-min', `${seatMin}px`);
    els.grid.style.minWidth = `${data.cols * seatMin + Math.max(0, data.cols - 1) + 2}px`;
  }

  function pushHistory() {
    undoStack.push(JSON.stringify(data));
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack = [];
    updateHistoryButtons();
  }

  function transact(message, mutate) {
    const before = JSON.stringify(data);
    mutate();
    data = normaliseData(data);
    if (JSON.stringify(data) === before) return false;
    undoStack.push(before);
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack = [];
    ui.selected = null;
    render();
    saveLocal();
    updateHistoryButtons();
    if (message) showToast(message);
    return true;
  }

  function undo() {
    if (!undoStack.length) return;
    redoStack.push(JSON.stringify(data));
    data = normaliseData(JSON.parse(undoStack.pop()));
    ui.selected = null;
    render();
    saveLocal();
    updateHistoryButtons();
    showToast('Đã hoàn tác thao tác gần nhất.');
  }

  function redo() {
    if (!redoStack.length) return;
    undoStack.push(JSON.stringify(data));
    data = normaliseData(JSON.parse(redoStack.pop()));
    ui.selected = null;
    render();
    saveLocal();
    updateHistoryButtons();
    showToast('Đã làm lại thao tác.');
  }

  function updateTextOnly() {
    const count = studentIndexes().length;
    const capacity = usableIndexes().length;
    const empty = capacity - count;
    const occupancy = capacity ? Math.round((count / capacity) * 100) : 0;

    els.studentCount.textContent = count;
    els.emptyCount.textContent = empty;
    els.occupancyCount.textContent = `${occupancy}%`;
    els.layoutDescription.textContent = `${data.rows} hàng · ${data.cols - data.aisleCols.length} dãy bàn · ${data.aisleCols.length} lối đi`;
    els.workspaceTitle.textContent = formatWorkspaceTitle(data.title);
    els.diagramTitle.textContent = formatDiagramTitle(data.title);
    els.diagramStudents.textContent = `${count} học sinh`;
    document.title = `Sơ đồ lớp · ${data.title}`;

    const date = new Date();
    const dateText = '';
    els.diagramDate.textContent = dateText;
    els.diagramDate.hidden = !dateText;
    if (els.diagramMetaSep) els.diagramMetaSep.hidden = !dateText;
    const year = date.getMonth() >= 7 ? date.getFullYear() : date.getFullYear() - 1;
    els.schoolYear.textContent = `${year} — ${year + 1}`;
  }

  function renderGrid() {
    els.grid.style.setProperty('--grid-cols', data.cols);
    els.grid.style.setProperty('--grid-rows', data.rows);
    els.grid.innerHTML = '';
    const fragment = document.createDocumentFragment();

    for (let index = 0; index < data.rows * data.cols; index += 1) {
      if (isAisle(index)) {
        const aisle = document.createElement('div');
        aisle.className = 'aisle';
        aisle.setAttribute('aria-label', `Lối đi cột ${index % data.cols + 1}`);
        const aisleText = String(exportOptions.aisleLabel || '').trim();
        if (aisleText) {
          const span = document.createElement('span');
          span.className = 'aisle-label';
          span.textContent = aisleText;
          aisle.appendChild(span);
        }
        fragment.appendChild(aisle);
        continue;
      }

      const name = cleanName(data.seats[index]);
      const seatNum = displaySeatNumber(index);
      const seat = document.createElement('div');
      seat.className = `seat${name ? '' : ' empty'}${ui.selected === index ? ' selected' : ''}`;
      seat.dataset.index = String(index);
      seat.draggable = true;
      seat.tabIndex = 0;
      seat.setAttribute('role', 'button');
      seat.setAttribute('aria-label', name ? `Chỗ ${seatNum}, ${name}` : `Chỗ ${seatNum} đang trống`);
      seat.title = name ? `${name} — ${getPosition(index)}\nNhấp đúp để sửa` : `Chỗ trống — ${getPosition(index)}\nNhấp đúp để thêm tên`;

      const number = document.createElement('span');
      number.className = 'seat-number';
      number.textContent = seatNum;
      seat.appendChild(number);

      const content = document.createElement('span');
      content.className = 'seat-name';
      content.textContent = name || 'TRỐNG';
      seat.appendChild(content);

      const edit = document.createElement('button');
      edit.className = 'seat-edit';
      edit.type = 'button';
      edit.setAttribute('aria-label', `Sửa chỗ ${seatNum}`);
      edit.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
      edit.addEventListener('click', (event) => { event.stopPropagation(); openEdit(index); });
      seat.appendChild(edit);

      seat.addEventListener('click', () => {
        if (suppressSeatClick) return;
        handleSeatSelection(index);
      });
      seat.addEventListener('dblclick', () => openEdit(index));
      seat.addEventListener('keydown', (event) => {
        if (event.target !== seat) return;
        if (event.key === 'Enter') { event.preventDefault(); openEdit(index); }
        if (event.key === ' ') { event.preventDefault(); handleSeatSelection(index); }
      });
      seat.addEventListener('dragstart', (event) => {
        draggedIndex = index;
        seat.classList.add('dragging');
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', String(index));
      });
      seat.addEventListener('dragend', () => {
        draggedIndex = null;
        suppressSeatClick = true;
        setTimeout(() => { suppressSeatClick = false; }, 50);
        document.querySelectorAll('.seat').forEach((item) => item.classList.remove('dragging', 'over'));
      });
      seat.addEventListener('dragover', (event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        if (draggedIndex !== null && draggedIndex !== index) seat.classList.add('over');
      });
      seat.addEventListener('dragleave', (event) => {
        if (!seat.contains(event.relatedTarget)) seat.classList.remove('over');
      });
      seat.addEventListener('drop', (event) => {
        event.preventDefault();
        seat.classList.remove('over');
        const from = draggedIndex;
        if (from === null || from === index || isAisle(from) || isAisle(index)) return;
        if (cleanName(data.seats[from]) === cleanName(data.seats[index])) return;
        transact('Đã đổi chỗ ngồi.', () => {
          [data.seats[from], data.seats[index]] = [data.seats[index], data.seats[from]];
        });
      });
      fragment.appendChild(seat);
    }
    els.grid.appendChild(fragment);
  }

  function renderRoster() {
    const rawQuery = ui.search.trim().toLocaleLowerCase('vi');
    const foldedQuery = foldVietnamese(rawQuery);
    const hasDiacritics = rawQuery !== foldedQuery;
    const students = studentIndexes().map((index) => ({ index, name: data.seats[index] }));
    const filtered = rawQuery
      ? students.filter((student) => (hasDiacritics
        ? student.name.toLocaleLowerCase('vi').includes(rawQuery)
        : foldVietnamese(student.name).includes(foldedQuery)))
      : students;
    els.rosterCount.textContent = students.length;
    els.rosterList.innerHTML = '';
    els.rosterEmpty.textContent = rawQuery ? 'Không tìm thấy học sinh phù hợp.' : 'Chưa có học sinh nào trong sơ đồ.';
    els.rosterEmpty.hidden = filtered.length !== 0;
    els.clearSearchBtn.hidden = !ui.search;

    const fragment = document.createDocumentFragment();
    filtered.forEach(({ index, name }) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = `roster-item${ui.selected === index ? ' active' : ''}`;
      item.innerHTML = `<span class="roster-seat">${displaySeatNumber(index)}</span><span style="min-width:0"><span class="roster-name"></span><span class="roster-position">${getPosition(index)}</span></span>`;
      item.querySelector('.roster-name').textContent = name;
      item.addEventListener('click', () => {
        if (ui.selected === index) {
          setSelection(null);
          return;
        }
        setSelection(index);
        const seat = els.grid.querySelector(`[data-index="${index}"]`);
        seat?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
      });
      fragment.appendChild(item);
    });
    els.rosterList.appendChild(fragment);
  }

  function renderSelection() {
    if (ui.selected === null || isAisle(ui.selected)) {
      els.selectionBar.hidden = true;
      return;
    }
    const name = cleanName(data.seats[ui.selected]);
    els.selectionText.textContent = name ? `Đã chọn: ${name}. Chọn chỗ đích để đổi.` : `Đã chọn chỗ trống. Chọn chỗ có học sinh để chuyển.`;
    els.selectionBar.hidden = false;
  }

  function render() {
    applyZoomStyles();
    els.className.value = data.title;
    els.rowsInput.value = data.rows;
    els.colsInput.value = data.cols;
    els.aisleInput.value = data.aisleCols.map((column) => column + 1).join(', ');
    els.zoomRange.value = ui.zoom;
    updateTextOnly();
    renderGrid();
    applyLiveOptions();
    renderRoster();
    renderSelection();
    updateHistoryButtons();
  }

  function setSelection(nextIndex) {
    ui.selected = nextIndex;
    renderGrid();
    renderRoster();
    renderSelection();
  }

  function handleSeatSelection(index) {
    if (ui.selected === null) {
      setSelection(index);
      return;
    }
    if (ui.selected === index) {
      setSelection(null);
      return;
    }
    const from = ui.selected;
    if (!cleanName(data.seats[from]) && !cleanName(data.seats[index])) {
      setSelection(null);
      return;
    }
    const swapped = transact('Đã chuyển chỗ ngồi.', () => {
      [data.seats[from], data.seats[index]] = [data.seats[index], data.seats[from]];
    });
    if (!swapped) setSelection(null);
  }

  function rememberFocus() {
    lastFocusBeforeModal = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeThemeMenu();
  }

  function restoreFocus() {
    const target = lastFocusBeforeModal;
    lastFocusBeforeModal = null;
    if (target && document.contains(target)) {
      try { target.focus({ preventScroll: true }); } catch (error) { /* bỏ qua */ }
    }
  }

  function openEdit(index) {
    if (index === null || isAisle(index)) return;
    rememberFocus();
    editingIndex = index;
    ui.selected = null;
    renderGrid();
    renderRoster();
    renderSelection();
    els.editPosition.textContent = `CHỖ ${displaySeatNumber(index)} · ${getPosition(index)}`;
    els.editName.value = data.seats[index] || '';
    els.deleteSeatBtn.disabled = !cleanName(data.seats[index]);
    els.editModal.hidden = false;
    setTimeout(() => { els.editName.focus(); els.editName.select(); }, 40);
  }

  function closeEdit(restore = true) {
    els.editModal.hidden = true;
    editingIndex = null;
    if (restore) restoreFocus();
  }

  function saveEdit() {
    if (editingIndex === null) return;
    const index = editingIndex;
    const value = cleanName(els.editName.value);
    closeEdit(false);
    transact(value ? 'Đã cập nhật chỗ ngồi.' : 'Đã để trống chỗ ngồi.', () => { data.seats[index] = value; });
    restoreFocus();
  }

  function addStudent() {
    const index = usableIndexes().find((seatIndex) => !cleanName(data.seats[seatIndex]));
    if (index === undefined) { showToast('Lớp đã hết chỗ trống.'); return; }
    openEdit(index);
  }

  function shuffle(items) {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  // Phân bổ đều theo hàng; thứ tự các hàng nhận thêm một học sinh được xáo trộn.
  function evenlyDistributedSeats(subject, students) {
    const result = Array(subject.rows * subject.cols).fill('');
    const rows = Array.from({ length: subject.rows }, (_, row) =>
      usableIndexes(subject).filter((index) => Math.floor(index / subject.cols) === row));
    const order = shuffle(rows.map((_, i) => i));
    const base = Math.floor(students.length / subject.rows);
    const extra = students.length % subject.rows;
    const names = shuffle(students);
    let pos = 0;
    rows.forEach((indexes, row) => {
      const count = base + (order.indexOf(row) < extra ? 1 : 0);
      shuffle(indexes).slice(0, count).forEach((index) => { result[index] = names[pos++]; });
    });
    return result;
  }

  let randomRunning = false;
  function randomiseSeats() {
    if (!studentIndexes().length) { showToast('Chưa có học sinh để xáo trộn.'); return; }
    rememberFocus();
    els.randomModal.hidden = false;
    $('#randomStatus').textContent = '';
    els.randomDuration.focus();
  }
  function closeRandom() {
    if (randomRunning) return;
    els.randomModal.hidden = true;
    restoreFocus();
  }
  async function runRandom() {
    if (randomRunning) return;
    const indexes = usableIndexes();
    const occupied = studentIndexes();
    const single = els.randomReveal.checked;
    if (indexes.length < 2 || (!single && occupied.length < 2)) {
      showToast('Cần ít nhất 2 chỗ và 2 học sinh để xáo trộn toàn bộ.'); return;
    }
    const source = single && occupied.includes(ui.selected) ? ui.selected : shuffle(occupied)[0];
    const target = single ? shuffle(indexes.filter((index) => index !== source))[0] : null;
    const name = data.seats[source];
    const next = single ? [...data.seats] : evenlyDistributedSeats(data, occupied.map((index) => data.seats[index]));
    if (single) [next[source], next[target]] = [next[target], next[source]];
    randomRunning = true;
    const controls = [...els.randomForm.querySelectorAll('button, input')];
    controls.forEach((control) => { control.disabled = true; });
    const duration = Number(els.randomDuration.value) * 1000;
    const start = Date.now();
    while (Date.now() - start < duration) {
      const sample = data.seats[shuffle(occupied)[0]];
      $('#randomStatus').textContent = `Đang random… ${sample}`;
      await new Promise((resolve) => setTimeout(resolve, Math.min(100, duration - (Date.now() - start))));
    }
    transact(single ? `Đã random ${name} đến ${getPosition(target)}.` : 'Đã xáo trộn chỗ ngồi. Bạn có thể hoàn tác nếu cần.', () => { data.seats = next; });
    controls.forEach((control) => { control.disabled = false; });
    randomRunning = false;
    els.randomModal.hidden = true;
    restoreFocus();
  }

  function openQuickInput() {
    rememberFocus();
    els.quickRows.value = data.rows;
    els.quickCols.value = data.cols;
    els.quickAisle.value = data.aisleCols.map((col) => col + 1).join(', ');
    els.quickInputModal.hidden = false;
    els.quickNames.focus();
  }
  function closeQuickInput() { els.quickInputModal.hidden = true; restoreFocus(); }
  async function submitQuickInput() {
    const rows = Number(els.quickRows.value), cols = Number(els.quickCols.value);
    if (!Number.isInteger(rows) || rows < 1 || rows > 20 || !Number.isInteger(cols) || cols < 1 || cols > 20) {
      showToast('Số hàng và cột phải từ 1 đến 20.'); return;
    }
    const text = els.quickAisle.value.trim();
    if (text && !/^\d+(?:\s*[,;]\s*\d+)*$/.test(text)) { showToast('Cột lối đi phải là số, cách nhau bằng dấu phẩy.'); return; }
    const aisleNumbers = text ? text.split(/[,;]/).map(Number) : [];
    if (aisleNumbers.some((n) => n < 1 || n > cols)) { showToast('Cột lối đi phải nằm trong phạm vi số cột.'); return; }
    const aisleCols = parseAisles(text, cols);
    if (aisleCols.length >= cols) { showToast('Cần ít nhất một cột bàn học.'); return; }
    const names = els.quickNames.value.split(/\r?\n/).map(cleanName).filter(Boolean);
    if (names.some((name) => name.length > 80)) { showToast('Mỗi tên không được dài quá 80 ký tự.'); return; }
    const capacity = rows * (cols - aisleCols.length);
    if (names.length > capacity) { showToast(`Có ${names.length} học sinh nhưng chỉ có ${capacity} chỗ. Hãy tăng số chỗ.`); return; }
    const method = els.quickInputForm.elements.quickPlace.value;
    const originalFocus = lastFocusBeforeModal;
    const accepted = await askConfirm('Tạo sơ đồ mới?', 'Danh sách và bố cục hiện tại sẽ được thay thế. Bạn có thể hoàn tác.', 'Tạo sơ đồ');
    lastFocusBeforeModal = originalFocus;
    if (!accepted) return;
    const next = { title: data.title, rows, cols, aisleCols, seats: Array(rows * cols).fill('') };
    if (method === 'random') next.seats = evenlyDistributedSeats(next, names);
    else usableIndexes(next).forEach((index, i) => { next.seats[index] = names[i] || ''; });
    transact('Đã tạo sơ đồ từ danh sách nhập nhanh.', () => { data = next; });
    closeQuickInput();
  }

  function parseAisles(input, cols) {
    const numbers = String(input || '').match(/\d+/g) || [];
    return [...new Set(numbers.map(Number).filter((number) => number >= 1 && number <= cols).map((number) => number - 1))].sort((a, b) => a - b);
  }

  async function applyLayout() {
    const rows = clamp(Number.parseInt(els.rowsInput.value, 10) || data.rows, 1, 20);
    const cols = clamp(Number.parseInt(els.colsInput.value, 10) || data.cols, 1, 20);
    const aisleCols = parseAisles(els.aisleInput.value, cols);
    if (aisleCols.length >= cols) {
      showToast('Cần để lại ít nhất 1 cột bàn học (không thể đặt tất cả cột làm lối đi).');
      return;
    }
    els.rowsInput.value = rows;
    els.colsInput.value = cols;
    els.aisleInput.value = aisleCols.map((column) => column + 1).join(', ');

    const oldStudents = studentIndexes().map((index) => data.seats[index]);
    const capacity = rows * (cols - aisleCols.length);
    const lost = Math.max(0, oldStudents.length - capacity);
    const structureChanged = rows !== data.rows || cols !== data.cols || JSON.stringify(aisleCols) !== JSON.stringify(data.aisleCols);
    if (!structureChanged) { showToast('Bố cục chưa thay đổi.'); return; }

    const message = lost
      ? `Bố cục mới chỉ có ${capacity} chỗ. ${lost} học sinh cuối danh sách sẽ không còn chỗ ngồi. Bạn vẫn có thể hoàn tác.`
      : `Chuyển sang sơ đồ ${rows} hàng × ${cols} cột. Tên học sinh được tự xếp lại theo thứ tự hiện tại.`;
    if (!(await askConfirm('Áp dụng bố cục mới?', message, 'Áp dụng'))) return;

    transact('Đã áp dụng bố cục phòng học mới.', () => {
      const next = { title: data.title, rows, cols, aisleCols, seats: Array(rows * cols).fill('') };
      usableIndexes(next).forEach((index, position) => { next.seats[index] = oldStudents[position] || ''; });
      data = next;
    });
  }

  function clearAll() {
    if (!studentIndexes().length) {
      showToast('Sơ đồ hiện chưa có tên học sinh nào.');
      return;
    }
    askConfirm('Xóa toàn bộ tên?', 'Tất cả tên học sinh sẽ được xóa, nhưng bố cục bàn ghế vẫn được giữ lại. Bạn có thể hoàn tác thao tác này.', 'Xóa toàn bộ').then((accepted) => {
      if (!accepted) return;
      transact('Đã xóa tất cả tên học sinh.', () => {
        usableIndexes().forEach((index) => { data.seats[index] = ''; });
      });
    });
  }

  function askConfirm(title, message, acceptText = 'Xác nhận') {
    if (confirmResolver) {
      const prev = confirmResolver;
      confirmResolver = null;
      prev(false);
    }
    rememberFocus();
    els.confirmTitle.textContent = title;
    els.confirmMessage.textContent = message;
    els.confirmAcceptBtn.textContent = acceptText;
    els.confirmModal.hidden = false;
    setTimeout(() => els.confirmAcceptBtn.focus(), 20);
    return new Promise((resolve) => { confirmResolver = resolve; });
  }

  function settleConfirm(value) {
    if (els.confirmModal.hidden) return;
    els.confirmModal.hidden = true;
    const resolver = confirmResolver;
    confirmResolver = null;
    restoreFocus();
    resolver?.(value);
  }

  function showLoadError() {
    rememberFocus();
    els.loadErrorModal.hidden = false;
    setTimeout(() => els.createNewFromErrorBtn.focus(), 20);
  }

  function closeLoadError() {
    els.loadErrorModal.hidden = true;
    restoreFocus();
  }

  function createNewFromMissingFile() {
    data = normaliseData(createEmptyLayout());
    sourceFingerprint = null;
    ui.selected = null;
    undoStack = [];
    redoStack = [];
    closeLoadError();
    render();
    saveLocal();
    showToast('Đã tạo sơ đồ trống. Hãy thiết lập bố cục và thêm học sinh.');
    document.querySelector('.sidebar')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function downloadBlob(blob, filename) { 
    const anchor = document.createElement('a');
    anchor.href = URL.createObjectURL(blob);
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(anchor.href), 1200);
  }

  function filename(extension) {
    const clean = data.title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'lop';
    return `so-do-lop-${clean}.${extension}`;
  }

  function exportJSON() {
    const output = { ...clone(data), format: 'classroom-layout', exportedAt: new Date().toISOString() };
    downloadBlob(new Blob([JSON.stringify(output, null, 2)], { type: 'application/json;charset=utf-8' }), filename('json'));
    showToast(`Đã xuất JSON. Hãy cập nhật file ${activeSeedFile} lên dự án.`);
  }

  function csvValue(value) {
    const text = String(value ?? '');
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }

  function exportCSV() {
    const rows = [['Số chỗ', 'Hàng', 'Cột', 'Vị trí', 'Học sinh']];
    usableIndexes().forEach((index, usablePos) => rows.push([
      usablePos + 1, Math.floor(index / data.cols) + 1, (index % data.cols) + 1, getPosition(index), data.seats[index] || ''
    ]));
    const content = `\uFEFF${rows.map((row) => row.map(csvValue).join(',')).join('\n')}`;
    downloadBlob(new Blob([content], { type: 'text/csv;charset=utf-8' }), filename('csv'));
    showToast('Đã xuất danh sách CSV.');
  }

  async function importFile(file) {
    if (!file) return;
    try {
      const payload = JSON.parse(await file.text());
      if (!payload || !Array.isArray(payload.seats)) throw new Error('invalid');
      pushHistory();
      data = normaliseData(payload);
      sourceFingerprint = null;
      ui.selected = null;
      render();
      saveLocal();
      showToast(`Đã tải sơ đồ “${data.title}”.`);
    } catch (error) {
      showToast('Không thể đọc file JSON này. Hãy kiểm tra lại định dạng.');
    } finally {
      els.jsonFile.value = '';
    }
  }

  function waitForScript(src, test) {
    if (test()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const existing = [...document.scripts].find((item) => item.src === src);
      let script = existing;
      if (existing && !existing.dataset.loading) {
        existing.remove();
        script = null;
      }
      if (!script) {
        script = Object.assign(document.createElement('script'), { src, async: true });
        script.dataset.loading = '1';
      }
      const timeout = setTimeout(() => {
        delete script.dataset.loading;
        reject(new Error('timeout'));
      }, 9000);
      script.addEventListener('load', () => {
        clearTimeout(timeout);
        delete script.dataset.loading;
        resolve();
      }, { once: true });
      script.addEventListener('error', () => {
        clearTimeout(timeout);
        delete script.dataset.loading;
        reject(new Error('network'));
      }, { once: true });
      if (!script.isConnected) document.head.appendChild(script);
    });
  }

  async function ensureExportLibraries(pdf = false) {
    await waitForScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js', () => Boolean(window.html2canvas));
    if (pdf) await waitForScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', () => Boolean(window.jspdf?.jsPDF));
  }

  // Kích thước bàn ghế CỐ ĐỊNH cho bản xuất: không phụ thuộc thiết bị, mức zoom
  // hay kích thước màn hình, để ảnh/PDF tải từ điện thoại luôn giống hệt máy tính.
  const EXPORT_SEAT = { min: 92, height: 88, font: 12 };

  // Dựng một bản sao sơ đồ ngoài màn hình với chiều rộng cố định kiểu desktop,
  // áp dụng tùy chọn bố cục đã chọn. Nhờ vậy ảnh/PDF xuất ra từ điện thoại
  // giống hệt ảnh xuất từ máy tính (không còn lệch cỡ chữ, missing nhãn cửa…).
  function buildExportClone() {
    const { min: seatMin, height: seatHeight, font: seatFont } = EXPORT_SEAT;
    const frame = document.createElement('div');
    frame.className = 'export-frame';
    const border = clamp(Number(exportOptions.border) || 1, 1, 3);
    frame.style.width = `${Math.max(1000, data.cols * seatMin + Math.max(0, data.cols - 1) * border + 2 * border + 64)}px`;
    frame.style.setProperty('--seat-size', `${seatMin}px`);
    frame.style.setProperty('--seat-height', `${seatHeight}px`);
    frame.style.setProperty('--seat-font', `${clamp(Number(exportOptions.fontSize) || seatFont, 9, 20)}px`);
    if (exportOptions.font) frame.style.fontFamily = exportOptions.font;

    const clone = els.diagramPrint.cloneNode(true);
    clone.removeAttribute('id');
    clone.querySelectorAll('[id]').forEach((element) => element.removeAttribute('id'));
    clone.querySelectorAll('[hidden]').forEach((element) => element.remove());
    clone.querySelectorAll('.seat-edit').forEach((element) => element.remove());
    if (!exportOptions.seatNumbers) clone.querySelectorAll('.seat-number').forEach((element) => element.remove());
    clone.querySelectorAll('.seat').forEach((seat) => seat.classList.remove('selected', 'over', 'dragging'));

    const grid = clone.querySelector('.seat-grid');
    if (grid) {
      grid.style.setProperty('--seat-min', `${seatMin}px`);
      grid.style.minWidth = '';
      grid.style.width = '100%';
      grid.style.gap = `${border}px`;
      grid.style.borderWidth = `${border}px`;
      if (exportOptions.teacherView) {
        const children = Array.from(grid.children);
        // Xoay bố cục 180 độ bằng cách đảo vị trí, không xoay chữ trong ô.
        children.reverse().forEach((child) => grid.appendChild(child));
        const gridFrame = clone.querySelector('.grid-frame');
        const front = clone.querySelector('.front-of-room');
        if (gridFrame && front) gridFrame.after(front);
        const ruler = clone.querySelector('.grid-ruler');
        const viewport = clone.querySelector('.grid-viewport');
        if (ruler && viewport) { viewport.after(ruler); ruler.style.flexDirection = 'row-reverse'; }
        if (front) { front.style.marginTop = '19px'; front.style.marginBottom = '0'; front.style.flexDirection = 'row-reverse'; }
      }
    }
    setAisleLabels(clone, exportOptions.aisleLabel);
    applyFrontSection(clone, exportOptions.teacherLabel, exportOptions.doorLabel);
    if (!exportOptions.showFooter) clone.querySelector('.diagram-footer')?.remove();

    frame.appendChild(clone);
    document.body.appendChild(frame);
    return frame;
  }

  async function createCanvas() {
    await ensureExportLibraries(false);
    const frame = buildExportClone();
    try {
      const canvas = await window.html2canvas(frame.firstElementChild, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
        // Luôn xuất bản nền trắng: bỏ giao diện tối trong bản sao trước khi vẽ.
        onclone: (doc) => doc.documentElement.removeAttribute('data-theme')
      });
      if (exportOptions.color === 'bw') {
        const ctx = canvas.getContext('2d');
        const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
        for (let i = 0; i < image.data.length; i += 4) {
          const gray = Math.round(image.data[i] * .299 + image.data[i + 1] * .587 + image.data[i + 2] * .114);
          image.data[i] = image.data[i + 1] = image.data[i + 2] = gray;
        }
        ctx.putImageData(image, 0, 0);
      }
      return canvas;
    } finally {
      frame.remove();
    }
  }

  let previewCanvas = null;
  let previewKind = null;
  const exportKinds = {
    png: { kicker: 'XUẤT ẢNH PNG' },
    pdf: { kicker: 'XUẤT FILE PDF' }
  };

  function requestExport(kind) {
    const config = exportKinds[kind];
    if (!config || isExporting) return;
    rememberFocus();
    els.exportKindText.textContent = config.kicker;
    els.exportAcceptBtn.textContent = 'Xem trước';
    els.optSeatNumbers.checked = Boolean(exportOptions.seatNumbers);
    els.optAisleLabel.value = exportOptions.aisleLabel;
    els.optTeacherLabel.value = exportOptions.teacherLabel;
    els.optDoorLabel.value = exportOptions.doorLabel;
    els.optFooter.checked = Boolean(exportOptions.showFooter);
    els.optTeacherView.checked = Boolean(exportOptions.teacherView);
    els.optBorder.value = String(exportOptions.border);
    els.optFont.value = exportOptions.font;
    els.optColor.value = exportOptions.color;
    els.optFontSize.value = exportOptions.fontSize;
    els.optFontSizeVal.textContent = `${els.optFontSize.value}px`;
    pendingExport = kind;
    els.exportModal.hidden = false;
    setTimeout(() => els.optAisleLabel.focus(), 20);
  }

  function closeExportModal(restore = true) {
    if (restore && isExporting) return;
    els.exportModal.hidden = true;
    pendingExport = null;
    if (restore) restoreFocus();
  }

  async function submitExportOptions() {
    if (isExporting) return;
    exportOptions = {
      seatNumbers: els.optSeatNumbers.checked,
      aisleLabel: cleanName(els.optAisleLabel.value),
      teacherLabel: cleanName(els.optTeacherLabel.value),
      doorLabel: cleanName(els.optDoorLabel.value),
      showFooter: els.optFooter.checked,
      teacherView: els.optTeacherView.checked,
      border: Number(els.optBorder.value), font: els.optFont.value,
      color: els.optColor.value, fontSize: Number(els.optFontSize.value)
    };
    saveExportOptions();
    applyLiveOptions();
    const kind = pendingExport;
    if (!exportKinds[kind]) return;
    isExporting = true;
    els.exportAcceptBtn.disabled = true;
    els.exportAcceptBtn.textContent = 'Đang tạo…';
    try {
      const canvas = await createCanvas();
      previewCanvas = canvas;
      previewKind = kind;
      els.previewImg.src = canvas.toDataURL('image/png');
      $('#previewKind').textContent = kind === 'pdf' ? 'XEM TRƯỚC NỘI DUNG PDF A4' : 'XEM TRƯỚC ẢNH PNG';
      closeExportModal(false);
      els.previewModal.hidden = false;
      els.previewDownloadBtn.focus();
    } catch (error) {
      console.error(error);
      showToast('Không thể tạo ảnh xem trước. Hãy kiểm tra kết nối Internet rồi thử lại.');
    } finally {
      isExporting = false;
      els.exportAcceptBtn.disabled = false;
      els.exportAcceptBtn.textContent = 'Xem trước';
    }
  }
  function closePreview(back = false) {
    if (isExporting) return;
    els.previewModal.hidden = true;
    els.previewImg.removeAttribute('src');
    previewCanvas = null;
    const kind = previewKind;
    previewKind = null;
    if (back && kind) {
      // Giữ tiêu điểm gốc để có thể trở về khi đóng hộp thoại.
      const previousFocus = lastFocusBeforeModal;
      requestExport(kind);
      lastFocusBeforeModal = previousFocus;
    } else restoreFocus();
  }
  async function downloadPreview() {
    if (!previewCanvas || isExporting) return;
    isExporting = true;
    els.previewDownloadBtn.disabled = true;
    try {
      if (previewKind === 'pdf') {
        await ensureExportLibraries(true);
        const { jsPDF } = window.jspdf;
        const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
        const pageW = 297, pageH = 210, margin = 7;
        let width = pageW - margin * 2, height = width * previewCanvas.height / previewCanvas.width;
        if (height > pageH - margin * 2) { height = pageH - margin * 2; width = height * previewCanvas.width / previewCanvas.height; }
        pdf.addImage(previewCanvas.toDataURL('image/png'), 'PNG', (pageW - width) / 2, (pageH - height) / 2, width, height, undefined, 'FAST');
        pdf.save(filename('pdf'));
      } else {
        const blob = await new Promise((resolve) => previewCanvas.toBlob(resolve, 'image/png'));
        if (!blob) throw new Error('Không tạo được ảnh');
        downloadBlob(blob, filename('png'));
      }
      showToast('Đã xuất file.');
      isExporting = false;
      closePreview();
    } catch (error) {
      console.error(error);
      showToast('Không thể tải file. Hãy kiểm tra kết nối Internet rồi thử lại.');
    } finally {
      isExporting = false;
      els.previewDownloadBtn.disabled = false;
    }
  }

  // In dùng luôn bố cục đang chọn; số thứ tự chỉ hiện khi được bật trong tùy chọn.
  function printDiagram() {
    els.diagramPrint.classList.toggle('show-numbers', Boolean(exportOptions.seatNumbers));
    window.print();
  }

  // Thử lần lượt các tên file dữ liệu để tương thích dù file được đặt tên
  // latest.json hay lastest.json trong repository.
  async function fetchSeed() {
    let payload = null;
    for (const file of ['./latest.json', './lastest.json']) {
      try {
        const response = await fetch(file, { cache: 'no-store' });
        if (!response.ok) continue;
        const parsed = await response.json();
        if (parsed && Array.isArray(parsed.seats)) {
          payload = parsed;
          activeSeedFile = file.replace(/^\.\//, '');
          break;
        }
      } catch (error) { /* thử tên tiếp theo */ }
    }
    if (!payload) throw new Error('Seed not found');
    return normaliseData(payload);
  }

  async function reloadSeed(ask = true) {
    if (ask && !(await askConfirm('Khôi phục bản mẫu?', `Sơ đồ hiện tại sẽ được thay bằng dữ liệu trong file ${activeSeedFile}. Bản hiện tại vẫn có thể hoàn tác trong phiên này.`, 'Tải bản mẫu'))) return;
    try {
      const seed = await fetchSeed();
      pushHistory();
      data = seed;
      sourceFingerprint = fingerprint(seed);
      ui.selected = null;
      render();
      saveLocal();
      showToast(`Đã tải dữ liệu từ ${activeSeedFile}.`);
    } catch (error) {
      showLoadError();
    }
  }

  function toggleFullscreen() {
    const full = els.workspace.classList.toggle('fullscreen-board');
    document.body.style.overflow = full ? 'hidden' : '';
    els.fullscreenBtn.title = full ? 'Thoát toàn màn hình (Esc)' : 'Toàn màn hình';
    els.fullscreenBtn.setAttribute('aria-label', els.fullscreenBtn.title);
    els.fullscreenBtn.setAttribute('aria-pressed', String(full));
    if (els.fullscreenIcon) {
      els.fullscreenIcon.innerHTML = full
        ? '<path d="M8 3v5H3M16 3v5h5M21 16h-5v5M3 16h5v5"/>'
        : '<path d="M8 3H3v5M16 3h5v5M21 16v5h-5M3 16v5h5"/>';
    }
    applyZoomStyles();
    if (full) els.workspace.scrollTop = 0;
  }

  function bindEvents() {
    els.themeToggle.addEventListener('click', (event) => {
      event.stopPropagation();
      const open = els.themeMenu.hidden;
      els.themeMenu.hidden = !open;
      els.themeToggle.setAttribute('aria-expanded', String(open));
    });
    els.themeMenu.addEventListener('click', (event) => {
      const choice = event.target.closest('[data-theme-choice]');
      if (!choice) return;
      applyTheme(choice.dataset.themeChoice, true);
      closeThemeMenu();
    });
    document.addEventListener('click', (event) => {
      if (!event.target.closest('.theme-picker')) closeThemeMenu();
    });
    els.closeLoadErrorBtn.addEventListener('click', closeLoadError);
    els.createNewFromErrorBtn.addEventListener('click', createNewFromMissingFile);
    els.loadErrorModal.addEventListener('click', (event) => { if (event.target === els.loadErrorModal) closeLoadError(); });

    els.closeExportBtn.addEventListener('click', () => closeExportModal(true));
    els.cancelExportBtn.addEventListener('click', () => closeExportModal(true));
    els.exportForm.addEventListener('submit', (event) => { event.preventDefault(); submitExportOptions(); });
    els.exportModal.addEventListener('click', (event) => { if (event.target === els.exportModal) closeExportModal(true); });

    els.optFontSize.addEventListener('input', () => { els.optFontSizeVal.textContent = `${els.optFontSize.value}px`; });
    els.previewDownloadBtn.addEventListener('click', downloadPreview);
    els.previewCloseBtn.addEventListener('click', () => closePreview());
    els.previewCancelBtn.textContent = 'Sửa tùy chọn';
    els.previewCancelBtn.addEventListener('click', () => closePreview(true));
    els.previewModal.addEventListener('click', (event) => { if (event.target === els.previewModal) closePreview(); });
    els.randomForm.addEventListener('submit', (event) => { event.preventDefault(); runRandom(); });
    els.randomDuration.addEventListener('input', () => { els.randomDurationVal.textContent = `${Number(els.randomDuration.value).toFixed(1)}s`; });
    els.randomCloseBtn.addEventListener('click', closeRandom);
    els.randomCancelBtn.addEventListener('click', closeRandom);
    els.randomModal.addEventListener('click', (event) => { if (event.target === els.randomModal) closeRandom(); });
    els.quickInputBtn.addEventListener('click', openQuickInput);
    els.quickInputCloseBtn.addEventListener('click', closeQuickInput);
    els.quickInputCancelBtn.addEventListener('click', closeQuickInput);
    els.quickInputForm.addEventListener('submit', (event) => { event.preventDefault(); submitQuickInput(); });
    els.quickInputModal.addEventListener('click', (event) => { if (event.target === els.quickInputModal) closeQuickInput(); });

    $('#addStudentTopBtn').addEventListener('click', addStudent);
    $('#addStudentRosterBtn').addEventListener('click', addStudent);
    $('#shuffleBtn').addEventListener('click', randomiseSeats);
    $('#clearBtn').addEventListener('click', clearAll);
    $('#resetBtn').addEventListener('click', () => reloadSeed(true));
    $('#loadSeedBtn').addEventListener('click', () => reloadSeed(true));
    $('#applyLayoutBtn').addEventListener('click', applyLayout);
    $('#importBtn').addEventListener('click', () => els.jsonFile.click());
    $('#exportJsonBtn').addEventListener('click', exportJSON);
    $('#exportCsvBtn').addEventListener('click', exportCSV);
    $('#exportPngBtn').addEventListener('click', () => requestExport('png'));
    $('#exportPdfBtn').addEventListener('click', () => requestExport('pdf'));
    $('#printBtn').addEventListener('click', printDiagram);
    window.addEventListener('beforeprint', () => {
      els.diagramPrint.classList.toggle('show-numbers', Boolean(exportOptions.seatNumbers));
    });
    window.addEventListener('afterprint', () => {
      els.diagramPrint.classList.remove('show-numbers');
    });
    els.jsonFile.addEventListener('change', (event) => importFile(event.target.files[0]));
    els.undoBtn.addEventListener('click', undo);
    els.redoBtn.addEventListener('click', redo);
    els.fullscreenBtn.addEventListener('click', toggleFullscreen);
    $('#cancelSelectionBtn').addEventListener('click', () => setSelection(null));

    els.className.addEventListener('focus', () => { titleBeforeEdit = data.title; });
    els.className.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') { event.preventDefault(); els.className.blur(); }
    });
    els.className.addEventListener('input', () => {
      const raw = cleanName(els.className.value).slice(0, 50);
      const preview = raw || titleBeforeEdit || 'Lớp mới';
      els.workspaceTitle.textContent = formatWorkspaceTitle(preview);
      els.diagramTitle.textContent = formatDiagramTitle(preview);
      document.title = `Sơ đồ lớp · ${preview}`;
    });
    els.className.addEventListener('change', () => {
      data.title = safeTitle(els.className.value);
      els.workspaceTitle.textContent = formatWorkspaceTitle(data.title);
      els.diagramTitle.textContent = formatDiagramTitle(data.title);
      document.title = `Sơ đồ lớp · ${data.title}`;
      if (data.title !== titleBeforeEdit) {
        undoStack.push(JSON.stringify({ ...data, title: titleBeforeEdit }));
        if (undoStack.length > MAX_HISTORY) undoStack.shift();
        redoStack = [];
        titleBeforeEdit = data.title;
        updateHistoryButtons();
        saveLocal();
        showToast('Đã đổi tên lớp.');
      }
      els.className.value = data.title;
    });
    $('#editClassBtn').addEventListener('click', () => { els.className.focus(); els.className.select(); });

    els.searchInput.addEventListener('input', () => { ui.search = els.searchInput.value; renderRoster(); });
    els.clearSearchBtn.addEventListener('click', () => { ui.search = ''; els.searchInput.value = ''; renderRoster(); els.searchInput.focus(); });
    els.zoomRange.addEventListener('input', () => {
      ui.zoom = Number(els.zoomRange.value);
      applyZoomStyles();
      saveLocal();
    });
    window.addEventListener('resize', applyZoomStyles, { passive: true });

    els.editForm.addEventListener('submit', (event) => { event.preventDefault(); saveEdit(); });
    $('#closeEditBtn').addEventListener('click', () => closeEdit(true));
    $('#cancelEditBtn').addEventListener('click', () => closeEdit(true));
    els.deleteSeatBtn.addEventListener('click', () => {
      if (editingIndex === null) return;
      els.editName.value = '';
      saveEdit();
    });
    els.editModal.addEventListener('click', (event) => { if (event.target === els.editModal) closeEdit(true); });

    els.confirmAcceptBtn.addEventListener('click', () => settleConfirm(true));
    els.confirmCancelBtn.addEventListener('click', () => settleConfirm(false));
    els.confirmModal.addEventListener('click', (event) => { if (event.target === els.confirmModal) settleConfirm(false); });

    $('#mobileAddBtn').addEventListener('click', addStudent);
    $('#mobileShuffleBtn').addEventListener('click', randomiseSeats);
    $('#mobileExportBtn').addEventListener('click', exportJSON);
    $('#mobileMoreBtn').addEventListener('click', () => document.querySelector('.sidebar').scrollIntoView({ behavior: 'smooth', block: 'start' }));

    window.addEventListener('keydown', (event) => {
      const meta = event.ctrlKey || event.metaKey;
      const isEditable = event.target instanceof Element && Boolean(event.target.closest('input, textarea, select, [contenteditable="true"]'));
      const anyModalOpen = !els.editModal.hidden || !els.exportModal.hidden || !els.confirmModal.hidden || !els.loadErrorModal.hidden || !els.randomModal.hidden || !els.quickInputModal.hidden || !els.previewModal.hidden;
      if (!isEditable && !anyModalOpen && meta && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        event.shiftKey ? redo() : undo();
      }
      if (!isEditable && !anyModalOpen && meta && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redo();
      }
      if (event.key === 'Escape') {
        if (!els.confirmModal.hidden) settleConfirm(false);
        else if (!els.previewModal.hidden && !isExporting) closePreview();
        else if (!els.randomModal.hidden) closeRandom();
        else if (!els.quickInputModal.hidden) closeQuickInput();
        else if (!els.editModal.hidden) closeEdit(true);
        else if (!els.exportModal.hidden) closeExportModal(true);
        else if (!els.confirmModal.hidden) settleConfirm(false);
        else if (!els.loadErrorModal.hidden) closeLoadError();
        else if (!els.themeMenu.hidden) closeThemeMenu();
        else if (els.workspace.classList.contains('fullscreen-board')) toggleFullscreen();
        else if (ui.selected !== null) setSelection(null);
      }
    });
  }

  async function bootstrap() {
    bindEvents();
    const local = readLocal();
    let initialLoadFailed = false;
    if (local?.ui) {
      ui.zoom = clamp(Number(local.ui.zoom) || 92, 64, 132);
      ui.theme = local.ui.theme === 'dark' ? 'dark' : 'light';
    }
    try {
      const seed = await fetchSeed();
      const remoteFingerprint = fingerprint(seed);
      if (local && (!local.sourceFingerprint || local.sourceFingerprint === remoteFingerprint)) {
        data = normaliseData(local.data);
        sourceFingerprint = local.sourceFingerprint || null;
      } else {
        data = seed;
        sourceFingerprint = remoteFingerprint;
        saveLocal();
      }
    } catch (error) {
      initialLoadFailed = true;
      if (local) {
        data = normaliseData(local.data);
        sourceFingerprint = local.sourceFingerprint || null;
      } else {
        data = normaliseData(createEmptyLayout());
      }
    }
    applyTheme(ui.theme);
    render();
    if (initialLoadFailed) showLoadError();
  }

  bootstrap();
})();
