import type { SwiftMessagePayload } from '../../types/swift';

/**
 * Creates a valid default MT950 payload (Financial Institution Statement Message)
 */
export function createDefaultMt950Payload(): SwiftMessagePayload {
  const today = new Date().toISOString().slice(0, 10);
  const mmdd = today.slice(5, 7) + today.slice(8, 10);

  return {
    basic_header: {
      application_id: 'F',
      service_id: '01',
      logical_terminal: 'CHASUS33XXXX',
      sender_bic: 'CHASUS33',
      session_number: '0001',
      sequence_number: '000001',
    },
    application_header: {
      direction: 'I',
      message_type: '950',
      destination_address: 'DEUTDEFFXXXX',
      receiver_bic: 'DEUTDEFF',
      priority: 'N',
    },
    message_type: '950',
    fields: {
      '20': { reference: `STMT${today.replace(/-/g, '')}` },
      '25': { authorisation: 'NOSTROUSD00123456' },
      '28C': { statement_number: 1, sequence_number: 1 },
      '60': {
        F: {
          debit_credit_mark: 'C',
          value_date: today,
          currency: 'USD',
          amount: 250000,
        },
      },
      '61': [
        {
          value_date: today,
          entry_date: mmdd,
          debit_credit_mark: 'C',
          amount: 15000,
          transaction_type: 'NTRF',
          customer_reference: 'INV20261210001',
          bank_reference: 'BA1-20260001',
        },
      ],
      '62': {
        F: {
          debit_credit_mark: 'C',
          value_date: today,
          currency: 'USD',
          amount: 265000,
        },
      },
      '64': {
        debit_credit_mark: 'C',
        value_date: today,
        currency: 'USD',
        amount: 265000,
      },
    },
  };
}
