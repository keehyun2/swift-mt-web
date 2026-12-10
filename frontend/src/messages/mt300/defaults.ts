import type { SwiftMessagePayload } from '../../types/swift';

/**
 * Creates a valid default MT300 payload (Standard FX Confirmation)
 */
export function createDefaultMt300Payload(): SwiftMessagePayload {
  const today = new Date().toISOString().slice(0, 10);
  const valueDateObj = new Date(Date.now() + 2 * 86400_000);
  const valueDate = valueDateObj.toISOString().slice(0, 10);

  return {
    basic_header: {
      application_id: 'F',
      service_id: '01',
      logical_terminal: 'BANKDEFFXXXX',
      sender_bic: 'BANKDEFF',
      session_number: '0001',
      sequence_number: '000001',
    },
    application_header: {
      direction: 'I',
      message_type: '300',
      destination_address: 'CHASUS33XXXX',
      receiver_bic: 'CHASUS33',
      priority: 'N',
    },
    message_type: '300',
    fields: {
      '15A': {},
      '20': { reference: `FX${today.replace(/-/g, '')}001` },
      '22A': { operation_type: 'NEWT' },
      '22C': {
        party_code_1: 'BANKFF',
        reference_code: '1085',
        party_code_2: 'CHAS33',
      },
      '82A': { bic: 'BANKDEFF' },
      '87A': { bic: 'CHASUS33' },
      '15B': {},
      '30T': { trade_date: today },
      '30V': { value_date: valueDate },
      '36': { rate: 1.1085 },
      b1: {
        '32B': { currency: 'EUR', amount: 1000000 },
        '57A': { bic: 'DEUTDEFF' },
      },
      b2: {
        '33B': { currency: 'USD', amount: 1108500 },
        '57A': { bic: 'CHASUS33' },
      },
    },
  };
}

/**
 * Computes SWIFT MT300 Field 22C (Common Reference) from Party A BIC, Party B BIC, and Exchange Rate.
 * Rule: 4-char bank code + 2-char location code from each BIC, sorted alphabetically,
 * separated by the 4 rightmost non-zero digits of the exchange rate.
 */
export function computeCommonReference(
  bicA: string,
  bicB: string,
  rate: number,
): { party_code_1: string; reference_code: string; party_code_2: string } | null {
  const cleanA = bicA.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const cleanB = bicB.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleanA.length < 8 || cleanB.length < 8) return null;

  const codeA = cleanA.slice(0, 4) + cleanA.slice(6, 8);
  const codeB = cleanB.slice(0, 4) + cleanB.slice(6, 8);
  const [first, second] = codeA <= codeB ? [codeA, codeB] : [codeB, codeA];

  // Extract digits from rate, strip trailing zeros, take rightmost 4 digits (pad left with 0)
  const digits = String(rate).replace('.', '').replace(/0+$/, '');
  const ref4 = digits.slice(-4).padStart(4, '0');

  return {
    party_code_1: first,
    reference_code: ref4,
    party_code_2: second,
  };
}
