/**
 * dataService.js — ส่วนดึงข้อมูลและแปลง CSV จาก Google Sheets
 */
window.AlarmDataService = (function () {
  function normalizeHeader(value) {
    return String(value || '').trim().toLowerCase().replace(/[^a-z0-9ก-ฮะ-์]/g, '');
  }

  function findHeaderIndex(headers, names) {
    for (let index = 0; index < headers.length; index += 1) {
      if (names.indexOf(headers[index]) >= 0) return index;
    }
    return -1;
  }

  function parseCsvRecords(csvText, sites, defaultSite) {
    let headers = null;
    let dateIndex = -1;
    let timeIndex = -1;
    let valueIndex = -1;
    let unitIndex = -1;
    let siteIndex = -1;
    let normalizedHeaders = [];
    let wideSiteIndexes = {};
    const records = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    function finishRow() {
      if (headers === null) {
        headers = row.map(function (header) { return header.trim().toLowerCase(); });
        normalizedHeaders = headers.map(normalizeHeader);
        dateIndex = findHeaderIndex(normalizedHeaders, ['date', 'วันที่']);
        timeIndex = findHeaderIndex(normalizedHeaders, ['time', 'เวลา']);
        valueIndex = findHeaderIndex(normalizedHeaders, ['value', 'pressure', 'pressurebar', 'ค่าแรงดัน']);
        unitIndex = findHeaderIndex(normalizedHeaders, ['unit', 'หน่วย']);
        siteIndex = findHeaderIndex(normalizedHeaders, ['site', 'location', 'installation', 'จุดติดตั้ง', 'point']);
        if (siteIndex < 0) {
          (sites || []).forEach(function (site) {
            site.columns.forEach(function (columnName) {
              const columnIndex = findHeaderIndex(
                normalizedHeaders,
                [normalizeHeader(columnName), normalizeHeader(columnName).replace(/pressure/g, '')]
              );
              if (columnIndex >= 0) {
                wideSiteIndexes[site.id] = columnIndex;
              }
            });
          });
        }
      } else {
        const rawValue = (row[valueIndex] || '').trim();
        const date = (row[dateIndex] || '').trim();
        const time = (row[timeIndex] || '').trim();
        if (!date || !time) return;

        const unit = unitIndex < 0 || !(row[unitIndex] || '').trim()
          ? 'Bar'
          : row[unitIndex].trim();

        if (siteIndex >= 0) {
          const siteName = normalizeHeader(row[siteIndex]);
          const matchedSite = (sites || []).find(function (site) {
            return site.id === siteName ||
              normalizeHeader(site.name) === siteName ||
              site.columns.some(function (columnName) {
                return normalizeHeader(columnName) === siteName;
              });
          });
          if (!matchedSite) return;
          const value = rawValue === '' ? NaN : Number(rawValue);
          if (Number.isFinite(value)) {
            records.push({ date: date, time: time, value: value, unit: unit, site: matchedSite.id });
          }
        } else if (Object.keys(wideSiteIndexes).length) {
          Object.keys(wideSiteIndexes).forEach(function (siteId) {
            const columnValue = (row[wideSiteIndexes[siteId]] || '').trim();
            if (columnValue === '') return;
            const value = Number(columnValue);
            if (Number.isFinite(value)) {
              records.push({ date: date, time: time, value: value, unit: unit, site: siteId });
            }
          });
        } else {
          const value = rawValue === '' ? NaN : Number(rawValue);
          if (Number.isFinite(value)) {
            records.push({ date: date, time: time, value: value, unit: unit, site: defaultSite || 'boiler' });
          }
        }
      }
      row = [];
      field = '';
    }

    for (let index = 0; index < csvText.length; index += 1) {
      const character = csvText[index];
      if (inQuotes) {
        if (character === '"' && csvText[index + 1] === '"') {
          field += '"';
          index += 1;
        } else if (character === '"') {
          inQuotes = false;
        } else {
          field += character;
        }
      } else if (character === '"' && field === '') {
        inQuotes = true;
      } else if (character === ',') {
        row.push(field);
        field = '';
      } else if (character === '\n' || character === '\r') {
        row.push(field);
        finishRow();
        if (character === '\r' && csvText[index + 1] === '\n') index += 1;
      } else {
        field += character;
      }
    }

    if (inQuotes) throw new Error('CSV มีเครื่องหมายคำพูดไม่ครบ');
    if (field !== '' || row.length) {
      row.push(field);
      finishRow();
    }
    return { headers: headers || [], records: records };
  }

  async function fetchCsvRows(csvUrl, sites, defaultSite) {
    const urlWithNoCache = csvUrl + (csvUrl.includes('?') ? '&' : '?') + '_t=' + Date.now();
    const response = await fetch(urlWithNoCache, { cache: 'no-store' });
    if (!response.ok) {
      throw new Error('ไม่สามารถดึงข้อมูล CSV ได้ (HTTP ' + response.status + ')');
    }

    const csvText = (await response.text()).replace(/^\uFEFF/, '');
    const parsed = parseCsvRecords(csvText, sites, defaultSite);
    if (!parsed.headers.length) return [];
    const normalizedHeaders = parsed.headers.map(normalizeHeader);
    if (
      normalizedHeaders.indexOf('date') < 0 &&
      normalizedHeaders.indexOf('วันที่') < 0
    ) {
      throw new Error('CSV ต้องมีคอลัมน์ Date หรือ วันที่');
    }
    if (
      normalizedHeaders.indexOf('time') < 0 &&
      normalizedHeaders.indexOf('เวลา') < 0
    ) {
      throw new Error('CSV ต้องมีคอลัมน์ Time หรือ เวลา');
    }
    if (
      normalizedHeaders.indexOf('value') < 0 &&
      normalizedHeaders.indexOf('pressure') < 0 &&
      normalizedHeaders.indexOf('pressurebar') < 0 &&
      normalizedHeaders.indexOf('ค่าแรงดัน') < 0 &&
      !normalizedHeaders.some(function (header) {
        return ['boiler', 'line1', 'line2', 'line3', 'line4'].some(function (site) {
          return header.indexOf(site) >= 0;
        });
      })
    ) {
      throw new Error('CSV ต้องมีคอลัมน์แรงดันหรือคอลัมน์ของจุดติดตั้ง');
    }
    return parsed.records;
  }

  return {
    fetchCsvRows: fetchCsvRows
  };
})();
