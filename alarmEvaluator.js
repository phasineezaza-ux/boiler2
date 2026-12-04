/**
 * alarmEvaluator.js — ส่วนจัดประเภทสถานะแรงดัน
 */
window.AlarmEvaluator = (function () {
  function classifyValue(value, alarmMinBar, normalMinBar) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      return 'invalid';
    }
    if (value === 0) return 'stopped';
    if (value < alarmMinBar) return 'alarm';
    if (value < normalMinBar) return 'warning';
    return 'normal';
  }

  function isAlarm(value, alarmMinBar) {
    return classifyValue(value, alarmMinBar, alarmMinBar) === 'alarm';
  }

  function filterAlarmRows(rows, alarmMinBar) {
    return rows
      .filter(function (row) {
        return isAlarm(row.value, alarmMinBar);
      })
      .reverse(); // เรียงเหตุการณ์ล่าสุดขึ้นก่อน
  }

  return {
    classifyValue: classifyValue,
    isAlarm: isAlarm,
    filterAlarmRows: filterAlarmRows
  };
})();
