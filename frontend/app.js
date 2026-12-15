(() => {
  const state = {
    activeTab: 'students', // 'students' | 'staff'
    searchQuery: '',
    statusFilter: 'ALL',
    alertFilter: 'ALL',
    editingKey: null, // e.g. 'STUDENT:4' or 'STAFF:2'
    lastScannedTag: null,
    dashboard: {
      attendanceDate: '',
      settings: { student_cutoff_time: '09:00', staff_cutoff_time: '09:30', updated_by: 'HOD' },
      kpis: {
        totalStudents: 30,
        presentStudents: 0,
        absentStudents: 0,
        pendingStudents: 30,
        totalStaff: 5,
        presentStaff: 0,
        pendingStaff: 5,
        parentAlertsSent: 0,
        staffRemindersSent: 0,
      },
      students: [],
      staff: [],
      alerts: [],
    },
  };

  const els = {
    liveClock: document.getElementById('live-clock-value'),
    currentDate: document.getElementById('current-date-label'),
    studentCutoffInput: document.getElementById('student-cutoff-input'),
    staffCutoffInput: document.getElementById('staff-cutoff-input'),
    cutoffForm: document.getElementById('cutoff-form'),
    policyUpdatedMeta: document.getElementById('policy-updated-meta'),
    badgeStudentCutoff: document.getElementById('badge-student-cutoff'),
    badgeStaffCutoff: document.getElementById('badge-staff-cutoff'),

    kpiTotalStudents: document.getElementById('kpi-total-students'),
    kpiPresentStudents: document.getElementById('kpi-present-students'),
    kpiPresentBar: document.getElementById('kpi-present-bar'),
    kpiPresentPct: document.getElementById('kpi-present-pct'),
    kpiAbsentStudents: document.getElementById('kpi-absent-students'),
    kpiPendingStudents: document.getElementById('kpi-pending-students'),
    kpiParentAlerts: document.getElementById('kpi-parent-alerts'),
    kpiStaffSummary: document.getElementById('kpi-staff-summary'),
    kpiStaffReminders: document.getElementById('kpi-staff-reminders'),

    segmentedThumb: document.getElementById('segmented-thumb'),
    tabButtons: document.querySelectorAll('.seg-tab'),
    tabStudentCount: document.getElementById('tab-student-count'),
    tabStaffCount: document.getElementById('tab-staff-count'),
    studentsPanel: document.getElementById('students-panel'),
    staffPanel: document.getElementById('staff-panel'),
    studentsTbody: document.getElementById('students-tbody'),
    staffTbody: document.getElementById('staff-tbody'),

    searchInput: document.getElementById('table-search-input'),
    statusFilter: document.getElementById('status-filter-select'),

    quickSelectPerson: document.getElementById('quick-select-person'),
    rfidTagInput: document.getElementById('rfid-tag-input'),
    scanForm: document.getElementById('scan-form'),
    virtualCard: document.getElementById('virtual-rfid-card'),
    readerPad: document.getElementById('rfid-reader-pad'),
    cardPreviewRole: document.getElementById('card-preview-role'),
    cardPreviewName: document.getElementById('card-preview-name'),
    cardPreviewTag: document.getElementById('card-preview-tag'),

    simulateCutoffBtn: document.getElementById('simulate-cutoff-btn'),
    resetDemoBtn: document.getElementById('reset-demo-btn'),
    alertsFeed: document.getElementById('alerts-feed'),
    alertFilterButtons: document.querySelectorAll('[data-alert-filter]'),
    toastContainer: document.getElementById('toast-container'),

    addRecordBtn: document.getElementById('add-record-btn'),
    addModal: document.getElementById('add-modal'),
    addModalTitle: document.getElementById('add-modal-title'),
    addRoleType: document.getElementById('add-role-type'),
    addRecordForm: document.getElementById('add-record-form'),
    addRfidTag: document.getElementById('add-rfid-tag'),
    addNameLabel: document.getElementById('add-name-label'),
    addPersonName: document.getElementById('add-person-name'),
    addClassGroup: document.getElementById('add-class-group'),
    addAssignedClass: document.getElementById('add-assigned-class'),
    addPhoneLabel: document.getElementById('add-phone-label'),
    addPhone: document.getElementById('add-phone'),
    closeAddModal: document.getElementById('close-add-modal'),
    cancelAddModal: document.getElementById('cancel-add-modal'),

    openHardwareModalBtn: document.getElementById('open-hardware-modal-btn'),
    hardwareModal: document.getElementById('hardware-modal'),
    closeHardwareModal: document.getElementById('close-hardware-modal'),
    hardwareEndpointUrl: document.getElementById('hardware-endpoint-url'),
  };

  function formatTime12h(timeStr) {
    if (!timeStr) return '—';
    const parts = String(timeStr).trim().split(':');
    if (parts.length < 2) return timeStr;
    const h24 = Number.parseInt(parts[0], 10);
    const m = parts[1];
    if (Number.isNaN(h24)) return timeStr;
    const period = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    const sec = parts[2] ? `:${parts[2]}` : '';
    return `${String(h12).padStart(2, '0')}:${m}${sec} ${period}`;
  }

  function escapeHtml(text) {
    return String(text ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function apiRequest(url, options = {}) {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  function showToast(title, body, variant = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast-card ${variant}`;
    toast.innerHTML = `
      <div class="toast-title">${escapeHtml(title)}</div>
      <div class="toast-body">${escapeHtml(body)}</div>
    `;

    // Swipe-to-dismiss Gesture on Toasts
    let startX = 0;
    let currentX = 0;
    let dragging = false;

    toast.addEventListener('pointerdown', (e) => {
      dragging = true;
      startX = e.clientX;
      toast.setPointerCapture(e.pointerId);
      toast.style.transition = 'none';
    });

    toast.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      currentX = e.clientX - startX;
      if (currentX > -20) {
        toast.style.transform = `translateX(${currentX}px)`;
        toast.style.opacity = String(Math.max(0.15, 1 - Math.abs(currentX) / 220));
      }
    });

    const finishToastDrag = () => {
      if (!dragging) return;
      dragging = false;
      toast.style.transition = 'transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease';
      if (Math.abs(currentX) > 75) {
        toast.style.transform = `translateX(${currentX > 0 ? 280 : -280}px)`;
        toast.style.opacity = '0';
        setTimeout(() => toast.remove(), 220);
      } else {
        toast.style.transform = 'translateX(0)';
        toast.style.opacity = '1';
      }
      currentX = 0;
    };

    toast.addEventListener('pointerup', finishToastDrag);
    toast.addEventListener('pointercancel', finishToastDrag);

    els.toastContainer.prepend(toast);
    while (els.toastContainer.children.length > 5) {
      els.toastContainer.lastElementChild.remove();
    }

    setTimeout(() => {
      if (toast.isConnected) {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(40px)';
        setTimeout(() => toast.remove(), 240);
      }
    }, 5200);
  }

  function updateClock() {
    const now = new Date();
    els.liveClock.textContent = now.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    els.currentDate.textContent = now.toLocaleDateString([], {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  async function refreshDashboard(preserveInputs = false) {
    const snapshot = await apiRequest('/api/dashboard');
    state.dashboard = snapshot;
    renderAll(preserveInputs);
  }

  function renderAll(preserveInputs = false) {
    renderSettings(preserveInputs);
    renderKpis();
    renderQuickPersonSelector();
    renderStudentsTable();
    renderStaffTable();
    renderAlertsFeed();
  }

  function renderSettings(preserveInputs) {
    const { settings } = state.dashboard;
    if (!preserveInputs) {
      els.studentCutoffInput.value = settings.student_cutoff_time;
      els.staffCutoffInput.value = settings.staff_cutoff_time;
    }
    els.badgeStudentCutoff.textContent = formatTime12h(settings.student_cutoff_time);
    els.badgeStaffCutoff.textContent = formatTime12h(settings.staff_cutoff_time);
    els.policyUpdatedMeta.textContent = `Updated by ${settings.updated_by || 'HOD'} • ${settings.updated_at || ''}`;
  }

  function renderKpis() {
    const k = state.dashboard.kpis;
    const pct = k.totalStudents > 0 ? Math.round((k.presentStudents / k.totalStudents) * 100) : 0;

    els.kpiTotalStudents.textContent = k.totalStudents;
    els.kpiPresentStudents.textContent = k.presentStudents;
    els.kpiPresentBar.style.width = `${pct}%`;
    els.kpiPresentPct.textContent = `${pct}% checked in`;
    els.kpiAbsentStudents.textContent = k.absentStudents;
    els.kpiPendingStudents.textContent = `${k.pendingStudents} awaiting scan`;
    els.kpiParentAlerts.textContent = k.parentAlertsSent;
    els.kpiStaffSummary.textContent = `${k.presentStaff} / ${k.totalStaff}`;
    els.kpiStaffReminders.textContent = `${k.staffRemindersSent} reminders issued`;

    els.tabStudentCount.textContent = k.totalStudents;
    els.tabStaffCount.textContent = k.totalStaff;
  }

  function renderQuickPersonSelector() {
    const previousValue = els.quickSelectPerson.value;
    const options = [];

    options.push('<optgroup label="Students (30)">');
    for (const s of state.dashboard.students) {
      options.push(
        `<option value="${escapeHtml(s.rfid_tag)}" data-role="STUDENT" data-name="${escapeHtml(s.student_name)}">${escapeHtml(s.id)}. ${escapeHtml(s.student_name)} (${escapeHtml(s.rfid_tag)})</option>`
      );
    }
    options.push('</optgroup>');

    options.push('<optgroup label="Teaching Staff">');
    for (const m of state.dashboard.staff) {
      options.push(
        `<option value="${escapeHtml(m.rfid_tag)}" data-role="STAFF" data-name="${escapeHtml(m.staff_name)}">${escapeHtml(m.staff_name)} (${escapeHtml(m.rfid_tag)})</option>`
      );
    }
    options.push('</optgroup>');

    els.quickSelectPerson.innerHTML = options.join('');

    if (previousValue && els.quickSelectPerson.querySelector(`option[value="${CSS.escape(previousValue)}"]`)) {
      els.quickSelectPerson.value = previousValue;
    } else if (state.dashboard.students[0]) {
      els.quickSelectPerson.value = state.dashboard.students[0].rfid_tag;
    }

    syncCardPreviewWithSelection();
  }

  function syncCardPreviewWithSelection() {
    const selectedOpt = els.quickSelectPerson.selectedOptions[0];
    if (!selectedOpt) return;
    const tag = selectedOpt.value;
    const role = selectedOpt.dataset.role || 'STUDENT';
    const name = selectedOpt.dataset.name || tag;

    els.rfidTagInput.value = tag;
    els.cardPreviewTag.textContent = tag;
    els.cardPreviewName.textContent = name;
    els.cardPreviewRole.textContent = role;
  }

  function renderStatusBadge(status) {
    if (status === 'PRESENT') {
      return '<span class="status-pill status-present">Present</span>';
    }
    if (status === 'ABSENT') {
      return '<span class="status-pill status-absent">Absent</span>';
    }
    return '<span class="status-pill status-pending">Pending</span>';
  }

  function matchesFilters(row, role) {
    const q = state.searchQuery.trim().toLowerCase();
    const statusOk = state.statusFilter === 'ALL' || row.status === state.statusFilter;
    if (!statusOk) return false;
    if (!q) return true;

    if (role === 'STUDENT') {
      return (
        String(row.id).includes(q) ||
        row.rfid_tag.toLowerCase().includes(q) ||
        row.student_name.toLowerCase().includes(q) ||
        row.parent_phone.toLowerCase().includes(q)
      );
    }

    return (
      String(row.id).includes(q) ||
      row.rfid_tag.toLowerCase().includes(q) ||
      row.staff_name.toLowerCase().includes(q) ||
      row.assigned_class.toLowerCase().includes(q) ||
      row.staff_phone.toLowerCase().includes(q)
    );
  }

  function attachRowSwipeGesture(tr, { rfidTag, editKey }) {
    let startX = 0;
    let startY = 0;
    let deltaX = 0;
    let tracking = false;
    let horizontalLocked = false;

    tr.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, input, select')) return;
      tracking = true;
      horizontalLocked = false;
      startX = e.clientX;
      startY = e.clientY;
      deltaX = 0;
      tr.style.transition = 'none';
    });

    tr.addEventListener('pointermove', (e) => {
      if (!tracking) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;

      if (!horizontalLocked) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
          tracking = false;
          return;
        }
        if (Math.abs(dx) > 12) {
          horizontalLocked = true;
        }
      }

      if (horizontalLocked) {
        deltaX = Math.max(-110, Math.min(110, dx));
        tr.style.transform = `translateX(${deltaX}px)`;
        tr.classList.toggle('swipe-hint-scan', deltaX > 52);
        tr.classList.toggle('swipe-hint-edit', deltaX < -52);
      }
    });

    const releaseRow = async () => {
      if (!tracking) return;
      tracking = false;
      const triggeredDelta = deltaX;
      deltaX = 0;
      tr.style.transition = 'transform 0.25s cubic-bezier(0.22, 1, 0.36, 1)';
      tr.style.transform = 'translateX(0)';
      tr.classList.remove('swipe-hint-scan', 'swipe-hint-edit');

      if (triggeredDelta > 64) {
        await triggerRfidScan(rfidTag, 'ROW_SWIPE_GESTURE');
      } else if (triggeredDelta < -64) {
        state.editingKey = editKey;
        renderStudentsTable();
        renderStaffTable();
      }
    };

    tr.addEventListener('pointerup', releaseRow);
    tr.addEventListener('pointercancel', releaseRow);
  }

  function renderStudentsTable() {
    const rows = state.dashboard.students.filter((s) => matchesFilters(s, 'STUDENT'));
    els.studentsTbody.innerHTML = '';

    if (rows.length === 0) {
      els.studentsTbody.innerHTML =
        '<tr><td colspan="8" style="text-align:center;color:#6c7c93;padding:24px;">No matching student records.</td></tr>';
      return;
    }

    for (const s of rows) {
      const editKey = `STUDENT:${s.id}`;
      const isEditing = state.editingKey === editKey;
      const tr = document.createElement('tr');
      if (state.lastScannedTag && state.lastScannedTag.toUpperCase() === s.rfid_tag.toUpperCase()) {
        tr.classList.add('row-flash');
      }

      const smsBadge =
        s.alert_status === 'SENT_SIMULATED'
          ? '<span class="status-pill status-absent">SMS Sent</span>'
          : '<span class="status-pill status-neutral">Not Sent</span>';

      if (isEditing) {
        tr.innerHTML = `
          <td><strong>${s.id}</strong></td>
          <td><input class="inline-edit-input mono" data-field="rfid_tag" value="${escapeHtml(s.rfid_tag)}" /></td>
          <td><input class="inline-edit-input" data-field="student_name" value="${escapeHtml(s.student_name)}" /></td>
          <td><input class="inline-edit-input" data-field="parent_phone" value="${escapeHtml(s.parent_phone)}" /></td>
          <td>${escapeHtml(formatTime12h(s.checkin_time))}</td>
          <td>${renderStatusBadge(s.status)}</td>
          <td>${smsBadge}</td>
          <td>
            <div class="row-actions">
              <button type="button" class="mini-btn save" data-action="save-student" data-id="${s.id}">Save</button>
              <button type="button" class="mini-btn" data-action="cancel-edit">Cancel</button>
            </div>
          </td>
        `;
      } else {
        tr.innerHTML = `
          <td><strong>${s.id}</strong></td>
          <td><span class="rfid-chip mono">${escapeHtml(s.rfid_tag)}</span></td>
          <td><strong>${escapeHtml(s.student_name)}</strong></td>
          <td class="mono">${escapeHtml(s.parent_phone)}</td>
          <td>${escapeHtml(formatTime12h(s.checkin_time))}</td>
          <td>${renderStatusBadge(s.status)}</td>
          <td>${smsBadge}</td>
          <td>
            <div class="row-actions">
              <button type="button" class="mini-btn" data-action="scan-tag" data-tag="${escapeHtml(s.rfid_tag)}">Scan</button>
              <button type="button" class="mini-btn" data-action="edit-row" data-key="${editKey}">Edit</button>
            </div>
          </td>
        `;
        attachRowSwipeGesture(tr, { rfidTag: s.rfid_tag, editKey });
      }

      els.studentsTbody.appendChild(tr);
    }
  }

  function renderStaffTable() {
    const rows = state.dashboard.staff.filter((m) => matchesFilters(m, 'STAFF'));
    els.staffTbody.innerHTML = '';

    if (rows.length === 0) {
      els.staffTbody.innerHTML =
        '<tr><td colspan="9" style="text-align:center;color:#6c7c93;padding:24px;">No matching staff records.</td></tr>';
      return;
    }

    for (const m of rows) {
      const editKey = `STAFF:${m.id}`;
      const isEditing = state.editingKey === editKey;
      const tr = document.createElement('tr');
      if (state.lastScannedTag && state.lastScannedTag.toUpperCase() === m.rfid_tag.toUpperCase()) {
        tr.classList.add('row-flash');
      }

      const reminderBadge =
        m.reminder_status === 'SENT_SIMULATED'
          ? '<span class="status-pill status-pending">Reminder Sent</span>'
          : '<span class="status-pill status-neutral">None</span>';

      if (isEditing) {
        tr.innerHTML = `
          <td><strong>${m.id}</strong></td>
          <td><input class="inline-edit-input mono" data-field="rfid_tag" value="${escapeHtml(m.rfid_tag)}" /></td>
          <td><input class="inline-edit-input" data-field="staff_name" value="${escapeHtml(m.staff_name)}" /></td>
          <td><input class="inline-edit-input" data-field="assigned_class" value="${escapeHtml(m.assigned_class)}" /></td>
          <td><input class="inline-edit-input" data-field="staff_phone" value="${escapeHtml(m.staff_phone)}" /></td>
          <td>${escapeHtml(formatTime12h(m.checkin_time))}</td>
          <td>${renderStatusBadge(m.status)}</td>
          <td>${reminderBadge}</td>
          <td>
            <div class="row-actions">
              <button type="button" class="mini-btn save" data-action="save-staff" data-id="${m.id}">Save</button>
              <button type="button" class="mini-btn" data-action="cancel-edit">Cancel</button>
            </div>
          </td>
        `;
      } else {
        tr.innerHTML = `
          <td><strong>${m.id}</strong></td>
          <td><span class="rfid-chip mono">${escapeHtml(m.rfid_tag)}</span></td>
          <td><strong>${escapeHtml(m.staff_name)}</strong></td>
          <td>${escapeHtml(m.assigned_class)}</td>
          <td class="mono">${escapeHtml(m.staff_phone)}</td>
          <td>${escapeHtml(formatTime12h(m.checkin_time))}</td>
          <td>${renderStatusBadge(m.status)}</td>
          <td>${reminderBadge}</td>
          <td>
            <div class="row-actions">
              <button type="button" class="mini-btn" data-action="scan-tag" data-tag="${escapeHtml(m.rfid_tag)}">Scan</button>
              <button type="button" class="mini-btn" data-action="edit-row" data-key="${editKey}">Edit</button>
            </div>
          </td>
        `;
        attachRowSwipeGesture(tr, { rfidTag: m.rfid_tag, editKey });
      }

      els.staffTbody.appendChild(tr);
    }
  }

  function renderAlertsFeed() {
    const filtered = state.dashboard.alerts.filter(
      (a) => state.alertFilter === 'ALL' || a.recipient_type === state.alertFilter
    );

    if (filtered.length === 0) {
      els.alertsFeed.innerHTML =
        '<div class="empty-feed">No alerts dispatched yet today. Scan cards or simulate a cut-off timeout.</div>';
      return;
    }

    els.alertsFeed.innerHTML = filtered
      .map((a) => {
        const isParent = a.recipient_type === 'PARENT';
        return `
          <article class="alert-item">
            <div class="alert-item-top">
              <span class="alert-type-tag ${isParent ? 'alert-type-parent' : 'alert-type-staff'}">
                ${isParent ? 'PARENT SMS' : 'STAFF REMINDER'}
              </span>
              <span class="alert-time">${escapeHtml(a.triggered_at)}</span>
            </div>
            <div class="alert-recipient">${escapeHtml(a.recipient_name)} • <span class="mono">${escapeHtml(a.phone_number)}</span></div>
            <p class="alert-message">${escapeHtml(a.message)}</p>
          </article>
        `;
      })
      .join('');
  }

  function switchTab(tab) {
    state.activeTab = tab;
    state.editingKey = null;
    els.tabButtons.forEach((btn) => {
      const isActive = btn.dataset.tab === tab;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });

    els.segmentedThumb.style.transform = tab === 'staff' ? 'translateX(100%)' : 'translateX(0%)';
    els.studentsPanel.classList.toggle('hidden', tab !== 'students');
    els.staffPanel.classList.toggle('hidden', tab !== 'staff');
  }

  async function triggerRfidScan(rfidTag, readerId = 'WEB_SIMULATOR') {
    try {
      const result = await apiRequest('/api/rfid/scan', {
        method: 'POST',
        body: JSON.stringify({ rfid_tag: rfidTag, reader_id: readerId }),
      });

      state.lastScannedTag = result.person?.rfid_tag || rfidTag;
      await refreshDashboard(true);
      showToast(
        `${result.role === 'STAFF' ? 'Staff' : 'Student'} Check-In Recorded`,
        result.message,
        'success'
      );

      setTimeout(() => {
        state.lastScannedTag = null;
      }, 1500);
    } catch (err) {
      showToast('RFID Scan Failed', err.message, 'error');
    }
  }

  function setupCardDragAndDropGesture() {
    const card = els.virtualCard;
    const pad = els.readerPad;
    let dragging = false;
    let startX = 0;
    let startY = 0;

    card.addEventListener('pointerdown', (e) => {
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      card.setPointerCapture(e.pointerId);
      card.classList.add('dragging');
      card.style.transition = 'none';
    });

    card.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      const tilt = Math.max(-8, Math.min(8, dx * 0.06));
      card.style.transform = `translate3d(${dx}px, ${dy}px, 0) rotate(${tilt}deg) scale(1.03)`;

      const padRect = pad.getBoundingClientRect();
      const overPad =
        e.clientX >= padRect.left - 14 &&
        e.clientX <= padRect.right + 14 &&
        e.clientY >= padRect.top - 14 &&
        e.clientY <= padRect.bottom + 14;
      pad.classList.toggle('drop-active', overPad);
    });

    const endCardDrag = async (e) => {
      if (!dragging) return;
      dragging = false;
      card.classList.remove('dragging');
      const padRect = pad.getBoundingClientRect();
      const droppedOnPad =
        e.clientX >= padRect.left - 14 &&
        e.clientX <= padRect.right + 14 &&
        e.clientY >= padRect.top - 14 &&
        e.clientY <= padRect.bottom + 14;

      pad.classList.remove('drop-active');
      card.style.transition = 'transform 0.3s cubic-bezier(0.22, 1, 0.36, 1)';
      card.style.transform = 'translate3d(0, 0, 0) rotate(0deg) scale(1)';

      if (droppedOnPad) {
        const tag = els.rfidTagInput.value.trim();
        if (tag) {
          await triggerRfidScan(tag, 'GESTURE_READER_PAD');
        }
      }
    };

    card.addEventListener('pointerup', endCardDrag);
    card.addEventListener('pointercancel', endCardDrag);

    // Click or tap on Reader Pad also scans the currently loaded card
    pad.addEventListener('click', async () => {
      const tag = els.rfidTagInput.value.trim();
      if (tag) {
        pad.classList.add('drop-active');
        setTimeout(() => pad.classList.remove('drop-active'), 260);
        await triggerRfidScan(tag, 'READER_PAD_TAP');
      }
    });
  }

  function bindEvents() {
    // Segmented Tab Switching
    els.tabButtons.forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Preset Cut-Off Chips
    document.querySelectorAll('[data-student-preset]').forEach((chip) => {
      chip.addEventListener('click', () => {
        els.studentCutoffInput.value = chip.dataset.studentPreset;
      });
    });
    document.querySelectorAll('[data-staff-preset]').forEach((chip) => {
      chip.addEventListener('click', () => {
        els.staffCutoffInput.value = chip.dataset.staffPreset;
      });
    });

    // Save HOD Cut-Off Times
    els.cutoffForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const updated = await apiRequest('/api/settings', {
          method: 'PUT',
          body: JSON.stringify({
            student_cutoff_time: els.studentCutoffInput.value,
            staff_cutoff_time: els.staffCutoffInput.value,
            updated_by: 'HOD',
          }),
        });
        await refreshDashboard(false);
        showToast(
          'HOD Cut-Off Policy Saved',
          `Student: ${formatTime12h(updated.student_cutoff_time)} | Staff: ${formatTime12h(updated.staff_cutoff_time)}`,
          'success'
        );
      } catch (err) {
        showToast('Unable to Save Cut-Off', err.message, 'error');
      }
    });

    // Search and Filters
    els.searchInput.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      renderStudentsTable();
      renderStaffTable();
    });

    els.statusFilter.addEventListener('change', (e) => {
      state.statusFilter = e.target.value;
      renderStudentsTable();
      renderStaffTable();
    });

    // Quick person dropdown -> card & input sync
    els.quickSelectPerson.addEventListener('change', syncCardPreviewWithSelection);

    // Manual Scan Form
    els.scanForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const tag = els.rfidTagInput.value.trim();
      if (!tag) return;
      await triggerRfidScan(tag, 'SIMULATOR_FORM');
    });

    // Simulate Cut-Off Timeout
    els.simulateCutoffBtn.addEventListener('click', async () => {
      try {
        const result = await apiRequest('/api/attendance/evaluate-cutoff', {
          method: 'POST',
          body: JSON.stringify({ simulated: true, target: 'ALL' }),
        });
        await refreshDashboard(true);
        showToast(
          'Cut-Off Evaluation Complete',
          `${result.studentsMarkedAbsent} students marked Absent, ${result.parentAlertsSent} parent SMS & ${result.staffRemindersSent} staff reminders sent.`,
          result.parentAlertsSent > 0 || result.staffRemindersSent > 0 ? 'warning' : 'info'
        );
      } catch (err) {
        showToast('Cut-Off Evaluation Error', err.message, 'error');
      }
    });

    // Reset Daily Demo
    els.resetDemoBtn.addEventListener('click', async () => {
      try {
        await apiRequest('/api/attendance/reset', { method: 'POST' });
        state.lastScannedTag = null;
        await refreshDashboard(true);
        showToast('Daily Demo Reset', 'All attendance logs set back to Pending and today’s alert log cleared.', 'info');
      } catch (err) {
        showToast('Reset Failed', err.message, 'error');
      }
    });

    // Alert Filter Pills
    els.alertFilterButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.alertFilter = btn.dataset.alertFilter;
        els.alertFilterButtons.forEach((b) => b.classList.toggle('active', b === btn));
        renderAlertsFeed();
      });
    });

    // Table Action Delegation (Scan / Edit / Save / Cancel)
    const handleTableClick = async (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;

      if (action === 'scan-tag') {
        await triggerRfidScan(btn.dataset.tag, 'TABLE_QUICK_SCAN');
      } else if (action === 'edit-row') {
        state.editingKey = btn.dataset.key;
        renderStudentsTable();
        renderStaffTable();
      } else if (action === 'cancel-edit') {
        state.editingKey = null;
        renderStudentsTable();
        renderStaffTable();
      } else if (action === 'save-student') {
        const tr = btn.closest('tr');
        const payload = {};
        tr.querySelectorAll('input[data-field]').forEach((inp) => {
          payload[inp.dataset.field] = inp.value.trim();
        });
        try {
          await apiRequest(`/api/students/${btn.dataset.id}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          });
          state.editingKey = null;
          await refreshDashboard(true);
          showToast('Student Updated', `${payload.student_name} saved to SQLite database.`, 'success');
        } catch (err) {
          showToast('Update Failed', err.message, 'error');
        }
      } else if (action === 'save-staff') {
        const tr = btn.closest('tr');
        const payload = {};
        tr.querySelectorAll('input[data-field]').forEach((inp) => {
          payload[inp.dataset.field] = inp.value.trim();
        });
        try {
          await apiRequest(`/api/staff/${btn.dataset.id}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          });
          state.editingKey = null;
          await refreshDashboard(true);
          showToast('Staff Updated', `${payload.staff_name} saved to SQLite database.`, 'success');
        } catch (err) {
          showToast('Update Failed', err.message, 'error');
        }
      }
    };

    els.studentsTbody.addEventListener('click', handleTableClick);
    els.staffTbody.addEventListener('click', handleTableClick);

    // Add Record Modal
    els.addRecordBtn.addEventListener('click', () => {
      const isStaff = state.activeTab === 'staff';
      els.addRoleType.value = isStaff ? 'STAFF' : 'STUDENT';
      els.addModalTitle.textContent = isStaff ? 'Add Teaching Staff Record' : 'Add Student Record';
      els.addNameLabel.textContent = isStaff ? 'Staff Name' : 'Student Name';
      els.addPhoneLabel.textContent = isStaff ? 'Staff Phone Number' : 'Parent Phone Number';
      els.addClassGroup.classList.toggle('hidden', !isStaff);
      els.addAssignedClass.required = isStaff;
      els.addRecordForm.reset();
      els.addModal.classList.remove('hidden');
    });

    const closeAdd = () => els.addModal.classList.add('hidden');
    els.closeAddModal.addEventListener('click', closeAdd);
    els.cancelAddModal.addEventListener('click', closeAdd);

    els.addRecordForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const role = els.addRoleType.value;
      try {
        if (role === 'STAFF') {
          await apiRequest('/api/staff', {
            method: 'POST',
            body: JSON.stringify({
              rfid_tag: els.addRfidTag.value.trim(),
              staff_name: els.addPersonName.value.trim(),
              assigned_class: els.addAssignedClass.value.trim(),
              staff_phone: els.addPhone.value.trim(),
            }),
          });
        } else {
          await apiRequest('/api/students', {
            method: 'POST',
            body: JSON.stringify({
              rfid_tag: els.addRfidTag.value.trim(),
              student_name: els.addPersonName.value.trim(),
              parent_phone: els.addPhone.value.trim(),
            }),
          });
        }
        closeAdd();
        await refreshDashboard(true);
        showToast('Record Added', `${els.addPersonName.value.trim()} added successfully.`, 'success');
      } catch (err) {
        showToast('Add Record Failed', err.message, 'error');
      }
    });

    // Hardware Integration Modal
    els.hardwareEndpointUrl.textContent = `${window.location.origin}/api/rfid/scan`;
    els.openHardwareModalBtn.addEventListener('click', () => els.hardwareModal.classList.remove('hidden'));
    els.closeHardwareModal.addEventListener('click', () => els.hardwareModal.classList.add('hidden'));
    els.hardwareModal.addEventListener('click', (e) => {
      if (e.target === els.hardwareModal) els.hardwareModal.classList.add('hidden');
    });
    els.addModal.addEventListener('click', (e) => {
      if (e.target === els.addModal) closeAdd();
    });
  }

  async function init() {
    updateClock();
    setInterval(updateClock, 1000);
    bindEvents();
    setupCardDragAndDropGesture();

    try {
      await refreshDashboard(false);
    } catch (err) {
      showToast('Backend Connection Error', err.message, 'error');
    }

    // Periodic silent refresh so physical ESP32 hardware scans appear live on screen
    setInterval(() => {
      if (!state.editingKey) {
        refreshDashboard(true).catch(() => {});
      }
    }, 5000);
  }

  init();
})();
