import type { SwiftMessagePayload } from '../../types/swift';

/**
 * Creates a valid default MT103 payload (Single Customer Credit Transfer)
 */
export function createDefaultMt103Payload(): SwiftMessagePayload {
  const today = new Date().toISOString().slice(0, 10);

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
      message_type: '103',
      destination_address: 'CHASUS33XXXX',
      receiver_bic: 'CHASUS33',
      priority: 'N',
    },
    message_type: '103',
    fields: {
      '20': { reference: `PAY${today.replace(/-/g, '')}001` },
      '23B': { instruction_code: 'CRED' },
      '32A': {
        value_date: today,
        currency: 'USD',
        amount: 10000,
      },
      '50K': {
        account: '1234567890',
        name_and_address: [
          'ACME CORPORATION',
          '123 MAIN STREET',
          'FRANKFURT',
          'DE',
        ],
      },
      '52A': { bic: 'DEUTDEFF' },
      '57A': { bic: 'CHASUS33' },
      '59': {
        account: 'US64SVBKUS6S3300958879',
        name_and_address: [
          'GLOBAL IMPORTS INC',
          '456 MARKET STREET',
          'NEW YORK',
          'US',
        ],
      },
      '70': { narrative: ['INVOICE PAYMENT INV-2026-001'] },
      '71A': { code: 'SHA' },
    },
  };
}
