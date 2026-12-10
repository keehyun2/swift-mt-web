import type { SwiftMessagePayload } from '../../types/swift';

/**
 * Creates a valid default MT202 payload (General Financial Institution Transfer)
 */
export function createDefaultMt202Payload(): SwiftMessagePayload {
  const today = new Date().toISOString().slice(0, 10);
  const compactDate = today.replace(/-/g, '');

  return {
    basic_header: {
      application_id: 'F',
      service_id: '01',
      logical_terminal: 'DEUTDEFFXXXX',
      sender_bic: 'DEUTDEFF',
      session_number: '0001',
      sequence_number: '000001',
    },
    application_header: {
      direction: 'I',
      message_type: '202',
      destination_address: 'CHASUS33XXXX',
      receiver_bic: 'CHASUS33',
      priority: 'N',
    },
    message_type: '202',
    fields: {
      '20': { reference: `FI${compactDate}001` },
      '21': { reference: `REL${compactDate}001` },
      '32A': {
        value_date: today,
        currency: 'USD',
        amount: 250000,
      },
      '58A': { bic: 'CITIUS33' },
    },
  };
}
