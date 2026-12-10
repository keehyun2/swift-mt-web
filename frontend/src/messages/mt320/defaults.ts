import type { SwiftMessagePayload } from '../../types/swift';

/**
 * Creates a valid default MT320 payload (Standard Fixed Loan/Deposit Confirmation)
 */
export function createDefaultMt320Payload(): SwiftMessagePayload {
  const today = new Date().toISOString().slice(0, 10);
  const valueDate = new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10);
  const maturityDate = new Date(Date.now() + 92 * 86400_000).toISOString().slice(0, 10);

  return {
    basic_header: {
      application_id: 'F',
      service_id: '01',
      logical_terminal: 'BSUICH22XXXX',
      sender_bic: 'BSUICH22',
      session_number: '0001',
      sequence_number: '000001',
    },
    application_header: {
      direction: 'I',
      message_type: '320',
      destination_address: 'CITICHZZXXXX',
      receiver_bic: 'CITICHZZ',
      priority: 'N',
    },
    message_type: '320',
    fields: {
      '15A': {},
      '20': { reference: `LD${today.replace(/-/g, '')}001` },
      '22A': { operation_type: 'NEWT' },
      '22B': { event_type: 'CONF' },
      '22C': {
        party_code_1: 'BSUI22',
        reference_code: '0042',
        party_code_2: 'CITIZZ',
      },
      '82A': { bic: 'BSUICH22' },
      '87A': { bic: 'CITICHZZ' },
      '15B': {},
      '17R': { indicator: 'B' },
      '30T': { trade_date: today },
      '30V': { value_date: valueDate },
      '30P': { maturity_date: maturityDate },
      '32B': { currency: 'USD', amount: 5000000 },
      '30X': { next_interest_due_date: maturityDate },
      '34E': { negative: false, currency: 'USD', amount: 52500 },
      '37G': { negative: false, rate: 4.2 },
      '14D': { day_count_fraction: 'ACT/360' },
      sequence_c: {
        '15C': {},
        '53A': { bic: 'BSUICH22' },
        '57A': { bic: 'CITICHZZ' },
      },
      sequence_d: {
        '15D': {},
        '57A': { bic: 'BSUICH22' },
      },
    },
  };
}

/**
 * SWIFT T96 sort key: letters A–Z come before digits 0–9.
 */
function compareT96(a: string, b: string): number {
  const rank = (ch: string): number => {
    const code = ch.charCodeAt(0);
    if (code >= 65 && code <= 90) return code - 65; // A-Z -> 0..25
    if (code >= 48 && code <= 57) return 26 + (code - 48); // 0-9 -> 26..35
    return 36 + code;
  };
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const diff = rank(a[i]) - rank(b[i]);
    if (diff !== 0) return diff;
  }
  return a.length - b.length;
}

/**
 * Computes SWIFT MT320 Field 22C (Common Reference) from Party A BIC, Party B BIC, and Interest Rate (37G).
 * Rule T95/T96: 4-char bank code + 2-char location code from each BIC, sorted with letters before digits.
 * Rule T22: 4-digit number from the rightmost non-zero digit of field 37G preceded by 3 digits (zero-padded).
 */
export function computeMt320CommonReference(
  bicA: string,
  bicB: string,
  rate: number,
): { party_code_1: string; reference_code: string; party_code_2: string } | null {
  const cleanA = bicA.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const cleanB = bicB.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleanA.length < 8 || cleanB.length < 8) return null;

  const codeA = cleanA.slice(0, 4) + cleanA.slice(6, 8);
  const codeB = cleanB.slice(0, 4) + cleanB.slice(6, 8);
  const [first, second] = compareT96(codeA, codeB) <= 0 ? [codeA, codeB] : [codeB, codeA];

  const digits = Number.isFinite(rate) ? String(Math.abs(rate)).replace(/\D/g, '') : '';
  let rightmost = -1;
  for (let i = digits.length - 1; i >= 0; i--) {
    if (digits[i] !== '0') {
      rightmost = i;
      break;
    }
  }
  const ref4 =
    rightmost >= 0
      ? digits.slice(Math.max(0, rightmost - 3), rightmost + 1).padStart(4, '0')
      : '0000';

  return {
    party_code_1: first,
    reference_code: ref4,
    party_code_2: second,
  };
}
