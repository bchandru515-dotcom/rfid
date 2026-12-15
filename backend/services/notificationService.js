const { AlertLog } = require('../db/models');
const { getNextNumericId } = require('../db/database');
const { getLocalTimestampString } = require('../utils/time');

/**
 * Pluggable SMS gateway abstraction.
 * Defaults to local simulation (`SENT_SIMULATED`), while allowing Fast2SMS
 * or Twilio adapters to be attached via SMS_PROVIDER in .env.
 */
class SmsGateway {
  constructor() {
    this.provider = (process.env.SMS_PROVIDER || 'SIMULATED').toUpperCase();
  }

  async send({ phoneNumber, message }) {
    if (this.provider === 'FAST2SMS' && process.env.FAST2SMS_API_KEY) {
      return { status: 'SENT_SIMULATED', provider: 'FAST2SMS_STUB' };
    }

    if (this.provider === 'TWILIO' && process.env.TWILIO_ACCOUNT_SID) {
      return { status: 'SENT_SIMULATED', provider: 'TWILIO_STUB' };
    }

    void phoneNumber;
    void message;
    return { status: 'SENT_SIMULATED', provider: 'SIMULATED' };
  }
}

const gateway = new SmsGateway();

function buildParentAlertMessage(studentName, cutoffTimeFormatted) {
  return `Alert: Your ward ${studentName} has not reached college by ${cutoffTimeFormatted}.`;
}

function buildStaffReminderMessage(assignedClass, cutoffTimeFormatted) {
  return `Reminder: Please report to ${assignedClass} immediately. Cut-off time ${cutoffTimeFormatted} exceeded.`;
}

/**
 * Batch-inserts deduplicated alerts into MongoDB for the given date.
 */
async function dispatchAlertsBatch(attendanceDate, candidates) {
  if (!candidates || candidates.length === 0) {
    return [];
  }

  const existingAlerts = await AlertLog.find(
    { attendance_date: attendanceDate },
    { recipient_type: 1, recipient_name: 1, phone_number: 1 }
  ).lean();

  const existingKeys = new Set(
    existingAlerts.map((a) => `${a.recipient_type}::${a.recipient_name}::${a.phone_number}`)
  );

  const toInsert = [];
  let nextId = await getNextNumericId(AlertLog);
  const triggeredAt = getLocalTimestampString();

  for (const item of candidates) {
    const key = `${item.recipientType}::${item.recipientName}::${item.phoneNumber}`;
    if (existingKeys.has(key)) {
      continue;
    }
    existingKeys.add(key);

    void gateway.send({ phoneNumber: item.phoneNumber, message: item.message });

    toInsert.push({
      id: nextId++,
      attendance_date: attendanceDate,
      recipient_type: item.recipientType,
      recipient_name: item.recipientName,
      phone_number: item.phoneNumber,
      message: item.message,
      triggered_at: triggeredAt,
      status: 'SENT_SIMULATED',
    });
  }

  if (toInsert.length === 0) {
    return [];
  }

  await AlertLog.insertMany(toInsert, { ordered: false });
  return toInsert;
}

module.exports = {
  SmsGateway,
  buildParentAlertMessage,
  buildStaffReminderMessage,
  dispatchAlertsBatch,
};
