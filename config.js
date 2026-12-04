/**
 * config.js — ตั้งค่าลิงก์ Google Sheets CSV และเกณฑ์แจ้งเตือน Alarm
 */
window.ALARM_CONFIG = {
  csvUrl: '/api/data.csv',
  alarmMinBar: 7.1,
  normalMinBar: 7.6,
  refreshIntervalMs: 5000, // ดึงข้อมูลใหม่ทุก 5 วินาที
  sites: [
    { id: 'boiler', name: 'Boiler (เมนหลัก)', csvUrl: '/api/boiler.csv', columns: ['boiler', 'boilermain', 'boilerpressure', 'boiler value'] },
    { id: 'line1', name: 'Line 1', csvUrl: '/api/line1.csv', columns: ['line1', 'line 1', 'line1pressure', 'line1 value'] },
    { id: 'line2', name: 'Line 2', csvUrl: '/api/line2.csv', columns: ['line2', 'line 2', 'line2pressure', 'line2 value'] },
    { id: 'line3', name: 'Line 3', csvUrl: '/api/line3.csv', columns: ['line3', 'line 3', 'line3pressure', 'line3 value'] },
    { id: 'line4', name: 'Line 4', csvUrl: '/api/line4.csv', columns: ['line4', 'line 4', 'line4pressure', 'line4 value'] }
  ]
};
