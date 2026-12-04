/**
 * ui.js — ส่วนแสดงผลสถานะแรงดัน กราฟ และประวัติ Alarm
 */
window.AlarmUI = (function () {
  let toastTimer = null;
  const svgNamespace = 'http://www.w3.org/2000/svg';

  function updateSiteLabels(siteName) {
    document.getElementById('latestCardTitle').textContent =
      'แรงดันไอน้ำปัจจุบัน - ' + siteName;
  }

  function clearLatestCard(siteName) {
    document.getElementById('statusCard').className = 'card is-invalid';
    document.getElementById('latestValue').textContent = '--';
    document.getElementById('latestUnit').textContent = 'Bar';
    document.getElementById('statusBadge').textContent = 'ไม่มีข้อมูล';
    document.getElementById('statusText').textContent =
      'ยังไม่พบข้อมูลแรงดันสำหรับ ' + siteName;
    document.getElementById('lastTime').textContent = 'อัปเดตล่าสุด: -';
    document.getElementById('alarmBanner').hidden = true;
    updateSiteLabels(siteName);
  }

  function updateLatestCard(latest, config) {
    const status = window.AlarmEvaluator.classifyValue(
      latest.value,
      config.alarmMinBar,
      config.normalMinBar
    );
    const card = document.getElementById('statusCard');
    const banner = document.getElementById('alarmBanner');
    const statusBadge = document.getElementById('statusBadge');
    const statusText = document.getElementById('statusText');

    card.className = 'card is-' + status;
    document.getElementById('latestValue').textContent =
      Number.isFinite(latest.value) ? latest.value.toFixed(1) : '--';
    document.getElementById('latestUnit').textContent = latest.unit || 'Bar';
    document.getElementById('lastTime').textContent =
      'อัปเดตล่าสุด: ' + latest.date + ' ' + latest.time;

    const statusDetails = {
      normal: ['ปกติ', 'แรงดันอยู่ในช่วงปกติ'],
      warning: ['เฝ้าระวัง', 'แรงดันอยู่ระหว่าง ' + config.alarmMinBar + ' ถึงต่ำกว่า ' + config.normalMinBar + ' Bar'],
      alarm: ['ALARM', 'แรงดันต่ำกว่าเกณฑ์ ' + config.alarmMinBar + ' Bar'],
      stopped: ['หยุดผลิต', 'เครื่องหยุดผลิต (0.0 Bar) — ไม่แจ้งเตือน'],
      invalid: ['ข้อมูลผิดปกติ', 'ค่าที่ได้รับไม่ถูกต้อง']
    };
    statusBadge.textContent = statusDetails[status][0];
    statusText.textContent = statusDetails[status][1];
    banner.hidden = status !== 'alarm';

    if (status === 'alarm') {
      const message =
        latest.value.toFixed(1) + ' ' + (latest.unit || 'Bar') + ' เวลา ' + latest.time;
      document.getElementById('alarmMessage').textContent = message;
    }
  }

  function initializeDateFilter(latestDate, previousLatestDate) {
    const selectedDate = document.getElementById('selectedDate');
    if (!selectedDate.value || selectedDate.value === previousLatestDate) {
      selectedDate.value = latestDate;
    }
  }

  function renderPressureChart(rows, alarmMinBar, normalMinBar) {
    const svg = document.getElementById('pressureChart');
    const emptyMessage = document.getElementById('chartEmpty');
    const summary = document.getElementById('rangeSummary');
    while (svg.firstChild) svg.removeChild(svg.firstChild);

    if (!rows.length) {
      svg.hidden = true;
      emptyMessage.hidden = false;
      summary.textContent = 'ไม่มีข้อมูลในวันที่และช่วงเวลาที่เลือก';
      return;
    }

    svg.hidden = false;
    emptyMessage.hidden = true;
    const values = rows.map(function (row) { return row.value; }).filter(function (value) {
      return Number.isFinite(value) && value >= 0;
    });
    const total = values.reduce(function (sum, value) { return sum + value; }, 0);
    const alarmCount = values.filter(function (value) {
      return window.AlarmEvaluator.classifyValue(value, alarmMinBar, normalMinBar) === 'alarm';
    }).length;
    summary.textContent = 'แสดง ' + rows.length.toLocaleString() + ' จุดข้อมูล';
    if (values.length) {
      summary.textContent += ' · เฉลี่ย ' + (total / values.length).toFixed(2) + ' Bar' +
        ' · ต่ำสุด ' + Math.min.apply(null, values).toFixed(1) + ' Bar' +
        ' · สูงสุด ' + Math.max.apply(null, values).toFixed(1) + ' Bar';
    }
    summary.textContent += ' · Alarm ' + alarmCount.toLocaleString() + ' ครั้ง';

    const width = 900;
    const height = 300;
    const margin = { top: 20, right: 24, bottom: 42, left: 58 };
    const plotWidth = width - margin.left - margin.right;
    const plotHeight = height - margin.top - margin.bottom;
    const chartValues = rows.map(function (row) { return row.value; }).filter(function (value) {
      return value > 0;
    });
    let minValue = Math.min.apply(null, chartValues.concat([alarmMinBar]));
    let maxValue = Math.max.apply(null, chartValues.concat([normalMinBar]));
    const padding = Math.max((maxValue - minValue) * 0.12, 0.2);
    minValue = Math.max(0, minValue - padding);
    maxValue += padding;

    function yPosition(value) {
      const boundedValue = Math.max(minValue, Math.min(maxValue, value));
      return margin.top + ((maxValue - boundedValue) / (maxValue - minValue)) * plotHeight;
    }

    function addSvgElement(name, attributes, text) {
      const element = document.createElementNS(svgNamespace, name);
      Object.keys(attributes).forEach(function (key) {
        element.setAttribute(key, attributes[key]);
      });
      if (text !== undefined) element.textContent = text;
      svg.appendChild(element);
      return element;
    }

    for (let tick = 0; tick <= 4; tick += 1) {
      const value = minValue + ((maxValue - minValue) * tick) / 4;
      const y = yPosition(value);
      addSvgElement('line', {
        x1: margin.left, y1: y, x2: width - margin.right, y2: y, class: 'chart-grid'
      });
      addSvgElement('text', {
        x: margin.left - 10, y: y + 4, 'text-anchor': 'end', class: 'chart-axis-label'
      }, value.toFixed(1));
    }

    [
      { value: normalMinBar, className: 'chart-threshold warning-threshold' },
      { value: alarmMinBar, className: 'chart-threshold alarm-threshold' }
    ].forEach(function (threshold) {
      const y = yPosition(threshold.value);
      addSvgElement('line', {
        x1: margin.left, y1: y, x2: width - margin.right, y2: y, class: threshold.className
      });
    });

    const chartIndexes = getChartIndexes(rows);
    const path = chartIndexes.map(function (index, pointIndex) {
      const x = margin.left + (rows.length === 1 ? 0 : (index / (rows.length - 1)) * plotWidth);
      const y = yPosition(rows[index].value);
      return (pointIndex === 0 ? 'M ' : 'L ') + x.toFixed(2) + ' ' + y.toFixed(2);
    }).join(' ');
    addSvgElement('path', { d: path, class: 'chart-pressure-line' });

    const first = rows[0];
    const last = rows[rows.length - 1];
    addSvgElement('text', {
      x: margin.left, y: height - 12, 'text-anchor': 'start', class: 'chart-axis-label'
    }, first.date + ' ' + first.time);
    addSvgElement('text', {
      x: width - margin.right, y: height - 12, 'text-anchor': 'end', class: 'chart-axis-label'
    }, last.date + ' ' + last.time);
  }

  function getChartIndexes(rows) {
    const maxBuckets = 400;
    if (rows.length <= maxBuckets) {
      return rows.map(function (_row, index) { return index; });
    }

    const indexes = new Set([0, rows.length - 1]);
    for (let bucket = 0; bucket < maxBuckets; bucket += 1) {
      const start = Math.floor((bucket * rows.length) / maxBuckets);
      const end = Math.floor(((bucket + 1) * rows.length) / maxBuckets);
      let minIndex = start;
      let maxIndex = start;
      for (let index = start + 1; index < end; index += 1) {
        if (rows[index].value < rows[minIndex].value) minIndex = index;
        if (rows[index].value > rows[maxIndex].value) maxIndex = index;
      }
      indexes.add(minIndex);
      indexes.add(maxIndex);
    }
    return Array.from(indexes).sort(function (a, b) { return a - b; });
  }

  function renderHistoryTable(rows, config, requestedPage, pageSize) {
    const tbody = document.getElementById('alarmHistoryBody');
    const summary = document.getElementById('alarmHistorySummary');
    const previousButton = document.getElementById('prevHistoryBtn');
    const nextButton = document.getElementById('nextHistoryBtn');
    const pageInfo = document.getElementById('historyPageInfo');
    const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
    const page = Math.max(0, Math.min(requestedPage, totalPages - 1));
    while (tbody.firstChild) tbody.removeChild(tbody.firstChild);

    const counts = { normal: 0, warning: 0, alarm: 0, stopped: 0, invalid: 0 };
    rows.forEach(function (row) {
      const status = window.AlarmEvaluator.classifyValue(
        row.value,
        config.alarmMinBar,
        config.normalMinBar
      );
      counts[status] += 1;
    });

    summary.textContent = 'ทั้งหมด ' + rows.length.toLocaleString() +
      ' รายการ — Normal ' + counts.normal.toLocaleString() +
      ' · Warning ' + counts.warning.toLocaleString() +
      ' · Alarm ' + counts.alarm.toLocaleString() +
      ' · หยุดผลิต ' + counts.stopped.toLocaleString();
    if (counts.invalid) {
      summary.textContent += ' · ข้อมูลผิดปกติ ' + counts.invalid.toLocaleString();
    }

    if (!rows.length) appendEmptyRow(tbody, 'ไม่มีข้อมูลในช่วงวันที่เลือก');
    const firstItem = page * pageSize;
    const endItem = Math.min(firstItem + pageSize, rows.length);
    for (let item = firstItem; item < endItem; item += 1) {
      const row = rows[rows.length - 1 - item];
      const status = window.AlarmEvaluator.classifyValue(
        row.value,
        config.alarmMinBar,
        config.normalMinBar
      );
      const statusLabels = {
        normal: 'Normal',
        warning: 'Warning',
        alarm: 'Alarm',
        stopped: 'หยุดผลิต',
        invalid: 'ข้อมูลผิดปกติ'
      };
      const tableRow = document.createElement('tr');
      [row.date, row.time, row.value.toFixed(1) + ' ' + (row.unit || 'Bar')].forEach(function (value, index) {
        const cell = document.createElement('td');
        cell.textContent = value;
        if (index === 2) cell.className = status === 'alarm' ? 'alarm-val' : 'pressure-val';
        tableRow.appendChild(cell);
      });
      const statusCell = document.createElement('td');
      const badge = document.createElement('span');
      badge.className = 'badge-status badge-' + status;
      badge.textContent = statusLabels[status];
      statusCell.appendChild(badge);
      tableRow.appendChild(statusCell);
      tbody.appendChild(tableRow);
    }

    previousButton.disabled = page === 0;
    nextButton.disabled = page >= totalPages - 1 || !rows.length;
    pageInfo.textContent = rows.length
      ? 'หน้า ' + (page + 1) + ' / ' + totalPages +
        ' — รายการ ' + (firstItem + 1) + '–' + endItem + ' จาก ' + rows.length.toLocaleString()
      : 'ไม่มีรายการ';
    return page;
  }

  function appendEmptyRow(tbody, message) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 4;
    cell.className = 'empty-row';
    cell.textContent = message;
    row.appendChild(cell);
    tbody.appendChild(row);
  }

  function showError(message) {
    document.getElementById('statusText').textContent = 'ดึงข้อมูลไม่สำเร็จ: ' + message;
  }

  function showToast(message) {
    const toast = document.getElementById('alarmToast');
    document.getElementById('alarmToastMessage').textContent = message;
    toast.hidden = false;
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toast.hidden = true;
      toastTimer = null;
    }, 10000);
  }

  function sendBrowserNotification(latest) {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('แจ้งเตือนแรงดันไอน้ำ Alarm', {
        body: 'ค่าแรงดันต่ำ: ' + latest.value.toFixed(1) + ' ' +
          (latest.unit || 'Bar') + ' (' + latest.date + ' ' + latest.time + ')'
      });
    }
  }

  function showAlarmNotification(siteName, latest) {
    const message =
      siteName + ': ' + latest.value.toFixed(1) + ' ' + (latest.unit || 'Bar') +
      ' เวลา ' + latest.date + ' ' + latest.time;
    document.getElementById('alarmToastTitle').textContent =
      'แจ้งเตือนจุดติดตั้ง ' + siteName;
    showToast('ALARM จุดติดตั้ง ' + message);
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('Alarm - ' + siteName, {
        body: 'แรงดันต่ำ ' + latest.value.toFixed(1) + ' ' +
          (latest.unit || 'Bar') + ' (' + latest.date + ' ' + latest.time + ')'
      });
    }
  }

  function requestNotificationPermission() {
    if (!('Notification' in window)) {
      showToast('เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือนระบบ');
      return;
    }

    if (Notification.permission === 'granted') {
      showToast('เปิดการแจ้งเตือนระบบไว้แล้ว');
      return;
    }
    if (Notification.permission === 'denied') {
      showToast('การแจ้งเตือนถูกบล็อก กรุณาอนุญาตในการตั้งค่าเว็บไซต์ของเบราว์เซอร์');
      return;
    }

    Notification.requestPermission().then(function (permission) {
      updateNotificationButton();
      showToast(permission === 'granted'
        ? 'เปิดการแจ้งเตือนระบบแล้ว'
        : 'ยังไม่ได้รับอนุญาตให้ส่งการแจ้งเตือนระบบ');
    });
  }

  function updateNotificationButton() {
    const button = document.getElementById('notificationBtn');
    if (!button) return;
    if (!('Notification' in window)) {
      button.textContent = 'ไม่รองรับการแจ้งเตือน';
      button.disabled = true;
    } else if (Notification.permission === 'granted') {
      button.textContent = 'เปิดแจ้งเตือนแล้ว';
      button.disabled = true;
    } else if (Notification.permission === 'denied') {
      button.textContent = 'การแจ้งเตือนถูกบล็อก';
      button.disabled = false;
    } else {
      button.textContent = 'เปิดแจ้งเตือน';
      button.disabled = false;
    }
  }

  function initializeNotificationControls() {
    updateNotificationButton();
    const button = document.getElementById('notificationBtn');
    if (button) button.addEventListener('click', requestNotificationPermission);
    const closeButton = document.getElementById('closeAlarmToast');
    if (closeButton) {
      closeButton.addEventListener('click', function () {
        document.getElementById('alarmToast').hidden = true;
        if (toastTimer !== null) {
          window.clearTimeout(toastTimer);
          toastTimer = null;
        }
      });
    }
  }

  return {
    updateSiteLabels: updateSiteLabels,
    clearLatestCard: clearLatestCard,
    updateLatestCard: updateLatestCard,
    initializeDateFilter: initializeDateFilter,
    renderPressureChart: renderPressureChart,
    renderHistoryTable: renderHistoryTable,
    showError: showError,
    showAlarmNotification: showAlarmNotification,
    initializeNotificationControls: initializeNotificationControls
  };
})();
