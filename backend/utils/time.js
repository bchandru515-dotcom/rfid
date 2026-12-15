/**
 * Time and date helpers using the host's local timezone so cut-off rules
 * and hardware check-in timestamps match campus wall-clock hours.
 */

function pad2(num) {
  return String(num).padStart(2, '0');
}

function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  return `${year}-${month}-${day}`;
}

function getLocalTimeString(date = new Date()) {
  const hours = pad2(date.getHours());
  const minutes = pad2(date.getMinutes());
  const seconds = pad2(date.getSeconds());
  return `${hours}:${minutes}:${seconds}`;
}

function getLocalTimestampString(date = new Date()) {
  return `${getLocalDateString(date)} ${getLocalTimeString(date)}`;
}

function getLocalHHMM(date = new Date()) {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function isValidHHMM(value) {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value.trim());
}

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
  return `${pad2(h12)}:${m}${sec} ${period}`;
}

module.exports = {
  getLocalDateString,
  getLocalTimeString,
  getLocalTimestampString,
  getLocalHHMM,
  isValidHHMM,
  formatTime12h,
};
