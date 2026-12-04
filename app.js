/**
 * app.js — ตัวควบคุมหลักสำหรับดึงข้อมูลและอัปเดต Dashboard
 */
(function () {
  const config = window.ALARM_CONFIG;
  const historyPageSize = 100;
  let allRows = [];
  let latestDate = null;
  let latestSnapshotKey = null;
  let isRefreshing = false;
  let historyPage = 0;
  let selectedSite = 'boiler';
  const activeAlarmKeys = new Set();
  const rowsBySite = {};

  function restoreHistory() {
    try {
      const saved = JSON.parse(window.localStorage.getItem('boilerMonitorHistory') || '{}');
      config.sites.forEach(function (site) {
        if (Array.isArray(saved[site.id])) {
          rowsBySite[site.id] = saved[site.id];
        }
      });
    } catch (_error) {
      // Start with an empty history if browser storage is unavailable or invalid.
    }
  }

  function saveHistory() {
    try {
      window.localStorage.setItem('boilerMonitorHistory', JSON.stringify(rowsBySite));
    } catch (_error) {
      // The page can still use the in-memory history.
    }
  }

  function getSelectedSiteName() {
    const site = config.sites.find(function (item) { return item.id === selectedSite; });
    return site ? site.name : selectedSite;
  }

  function getSelectedSiteCsvUrl() {
    const site = config.sites.find(function (item) { return item.id === selectedSite; });
    return site && site.csvUrl ? site.csvUrl : config.csvUrl;
  }

  // แปลงวันที่ + เวลาเป็นตัวเลข เพื่อให้ 9:59:37 มาก่อน 12:00:00
  function toTimeValue(row) {
    const d = String(row.date).split('-').map(Number);
    const t = String(row.time).split(':').map(Number);
    return Date.UTC(d[0], d[1] - 1, d[2], t[0] || 0, t[1] || 0, t[2] || 0);
  }

  function getInputTimeValue(date, time, includeMinuteEnd) {
    if (!date) return null;
    const dateParts = date.split('-').map(Number);
    const timeParts = String(time || '00:00').split(':').map(Number);
    if (includeMinuteEnd && time === '23:00') {
      timeParts[1] = 59;
      timeParts[2] = 59;
    }
    return Date.UTC(
      dateParts[0],
      dateParts[1] - 1,
      dateParts[2],
      timeParts[0] || 0,
      timeParts[1] || 0,
      includeMinuteEnd ? 59 : 0
    );
  }

  function populateTimeOptions() {
    const fromTime = document.getElementById('fromTime');
    const toTime = document.getElementById('toTime');
    for (let hour = 0; hour < 24; hour += 1) {
      const time = String(hour).padStart(2, '0') + ':00';
      [fromTime, toTime].forEach(function (select) {
        const option = document.createElement('option');
        option.value = time;
        option.textContent = time;
        select.appendChild(option);
      });
    }
    fromTime.value = '00:00';
    toTime.value = '23:00';
  }

  // rows ถูกเรียงตามเวลาแล้ว แถวสุดท้ายคือค่าล่าสุด
  function getLatestRow(rows) {
    return rows.length ? rows[rows.length - 1] : null;
  }

  function clearSelectedSiteData() {
    latestDate = null;
    historyPage = 0;
    document.getElementById('selectedDate').value = '';
    window.AlarmUI.clearLatestCard(getSelectedSiteName());
    window.AlarmUI.renderPressureChart([], config.alarmMinBar, config.normalMinBar);
    window.AlarmUI.renderHistoryTable([], config, 0, historyPageSize);
  }

  // รวมข้อมูลใหม่กับของเดิม ตัดแถวซ้ำ แล้วเรียงตามเวลาจริง
  function mergeRows(existingRows, incomingRows) {
    const byTime = new Map();
    (existingRows || []).concat(incomingRows).forEach(function (row) {
      byTime.set(row.date + ' ' + row.time, row);
    });
    return Array.from(byTime.values()).sort(function (a, b) {
      return toTimeValue(a) - toTimeValue(b);
    });
  }

  function renderSelectedRange(resetHistoryPage) {
    if (resetHistoryPage) historyPage = 0;
    const selectedDate = document.getElementById('selectedDate').value;
    const fromTime = document.getElementById('fromTime').value;
    const toTime = document.getElementById('toTime').value;
    const start = getInputTimeValue(selectedDate, fromTime, false);
    const end = getInputTimeValue(selectedDate, toTime, true);
    const selectedRows = allRows.filter(function (row) {
      const timestamp = toTimeValue(row);
      return row.site === selectedSite &&
        row.date === selectedDate &&
        timestamp >= start &&
        timestamp <= end;
    });

    window.AlarmUI.renderPressureChart(selectedRows, config.alarmMinBar, config.normalMinBar);
    historyPage = window.AlarmUI.renderHistoryTable(
      selectedRows,
      config,
      historyPage,
      historyPageSize
    );
  }

  async function refreshMonitor() {
    if (window.location.protocol === 'file:') {
      window.AlarmUI.showError('กรุณารัน server.ps1 แล้วเปิด http://127.0.0.1:8001');
      return;
    }
    if (isRefreshing) return;

    isRefreshing = true;
    try {
      const siteResults = await Promise.all(config.sites.map(async function (site) {
        try {
          const rows = await window.AlarmDataService.fetchCsvRows(
            site.csvUrl || config.csvUrl,
            config.sites,
            site.id
          );
          return { site: site, rows: rows };
        } catch (_error) {
          return { site: site, rows: [] };
        }
      }));

      const rows = [];
      const latestBySite = {};
      siteResults.forEach(function (result) {
        // เรียงใหม่ทุกครั้ง รวมถึงประวัติที่บันทึกไว้ในเบราว์เซอร์
        rowsBySite[result.site.id] = mergeRows(
          rowsBySite[result.site.id],
          result.rows
        );
        const siteRows = (rowsBySite[result.site.id] || []).map(function (row) {
          return Object.assign({}, row, { site: result.site.id });
        });
        siteRows.forEach(function (row) { rows.push(row); });
        if (siteRows.length) latestBySite[result.site.id] = getLatestRow(siteRows);
      });
      saveHistory();

      const newlyAlarmed = [];
      const currentAlarmKeys = new Set();
      config.sites.forEach(function (site) {
        const latest = latestBySite[site.id];
        if (!latest) return;
        const status = window.AlarmEvaluator.classifyValue(
          latest.value,
          config.alarmMinBar,
          config.normalMinBar
        );
        if (status === 'alarm') {
          const key = site.id;
          currentAlarmKeys.add(key);
          if (!activeAlarmKeys.has(key)) newlyAlarmed.push({ site: site, latest: latest });
        }
      });

      Array.from(activeAlarmKeys).forEach(function (key) {
        if (!currentAlarmKeys.has(key)) activeAlarmKeys.delete(key);
      });
      newlyAlarmed.forEach(function (alarm) {
        activeAlarmKeys.add(alarm.site.id);
        window.AlarmUI.showAlarmNotification(alarm.site.name, alarm.latest);
      });

      const selectedRows = rows.filter(function (row) { return row.site === selectedSite; });
      const latest = getLatestRow(selectedRows);
      const snapshotValue = latest ? JSON.stringify([latest.date, latest.time, latest.value, latest.unit]) : 'no-data';
      const snapshotKey = JSON.stringify([
        rows.length,
        selectedSite,
        snapshotValue
      ]);
      if (snapshotKey === latestSnapshotKey) return;

      const previousLatestDate = latestDate;
      latestSnapshotKey = snapshotKey;
      allRows = rows;
      if (latest) {
        window.AlarmUI.updateLatestCard(latest, config);
        window.AlarmUI.updateSiteLabels(getSelectedSiteName());
        window.AlarmUI.initializeDateFilter(latest.date, previousLatestDate);
        latestDate = latest.date;
      } else {
        window.AlarmUI.clearLatestCard(getSelectedSiteName());
      }
      renderSelectedRange(false);
    } catch (error) {
      latestSnapshotKey = JSON.stringify([selectedSite, 'no-data']);
      clearSelectedSiteData();
    } finally {
      isRefreshing = false;
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    restoreHistory();
    populateTimeOptions();
    window.AlarmUI.initializeNotificationControls();

    document.getElementById('siteSelect').addEventListener('change', function (event) {
      selectedSite = event.target.value;
      latestSnapshotKey = null;
      latestDate = null;
      historyPage = 0;
      window.AlarmUI.updateSiteLabels(getSelectedSiteName());
      clearSelectedSiteData();
      refreshMonitor();
    });

    const refreshButton = document.getElementById('refreshBtn');
    if (refreshButton) refreshButton.addEventListener('click', refreshMonitor);
    window.AlarmUI.updateSiteLabels(getSelectedSiteName());
    document.getElementById('applyRangeBtn').addEventListener('click', function () {
      renderSelectedRange(true);
    });
    document.getElementById('prevHistoryBtn').addEventListener('click', function () {
      historyPage = Math.max(0, historyPage - 1);
      renderSelectedRange(false);
    });
    document.getElementById('nextHistoryBtn').addEventListener('click', function () {
      historyPage += 1;
      renderSelectedRange(false);
    });

    refreshMonitor();
    setInterval(refreshMonitor, config.refreshIntervalMs);
  });
})();
