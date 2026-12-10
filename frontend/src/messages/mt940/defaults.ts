import type { SwiftMessagePayload } from '../../types/swift';

/**
 * Creates a valid default MT940 payload (Customer Statement Message)
 */
export function createDefaultMt940Payload(): SwiftMessagePayload {
  const today = new Date().toISOString().slice(0, 10);
  const mmdd = today.slice(5, 7) + today.slice(8, 10);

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
      message_type: '940',
      destination_address: 'CHASUS33XXXX',
      receiver_bic: 'CHASUS33',
      priority: 'N',
    },
    message_type: '940',
    fields: {
      '20': { reference: `STMT${today.replace(/-/g, '')}` },
      '21': { reference: 'DAILY' },
      '25': { authorisation: 'DE89370400440532013000' },
      '28C': { statement_number: 1, sequence_number: 1 },
      '60F': {
        debit_credit_mark: 'C',
        value_date: today,
        currency: 'EUR',
        amount: 100000,
      },
      '#': [
        {
          '61': {
            value_date: today,
            entry_date: mmdd,
            debit_credit_mark: 'C',
            amount: 25000,
            transaction_type: 'NTRF',
            customer_reference: 'WIREIN000001',
            bank_reference: 'BA1-20260001',
          },
          '86': {
            narrative: [
              '/ORIGINATOR/GLOBAL IMPORTS LTD',
              '/REMI/INVOICE SETTLEMENT 2026-001',
            ],
          },
        },
      ],
      '62F': {
        debit_credit_mark: 'C',
        value_date: today,
        currency: 'EUR',
        amount: 125000,
      },
      '64': {
        debit_credit_mark: 'C',
        value_date: today,
        currency: 'EUR',
        amount: 125000,
      },
    },
  };
}

export interface BalanceValue {
  debit_credit_mark: string;
  value_date: string;
  currency: string;
  amount: number;
}

/**
 * Calculates the closing balance from opening balance (:60F:) and statement lines (:61:).
 * Credit (C) and Reversal of Debit (RD) increase the signed balance;
 * Debit (D) and Reversal of Credit (RC) decrease the signed balance.
 */
export function calculateClosingBalance(
  opening: BalanceValue,
  lines: Array<{ '61'?: { debit_credit_mark?: string; amount?: number } }>,
): { debit_credit_mark: 'C' | 'D'; amount: number } {
  let signed =
    (opening.debit_credit_mark === 'D' ? -1 : 1) * (Number(opening.amount) || 0);

  for (const line of lines) {
    const f61 = line['61'];
    if (!f61) continue;
    const amt = Number(f61.amount) || 0;
    const mark = f61.debit_credit_mark ?? 'C';
    if (mark === 'C' || mark === 'RD') {
      signed += amt;
    } else if (mark === 'D' || mark === 'RC') {
      signed -= amt;
    }
  }

  const rounded = Math.round(signed * 100) / 100;
  return {
    debit_credit_mark: rounded < 0 ? 'D' : 'C',
    amount: Math.abs(rounded),
  };
}
