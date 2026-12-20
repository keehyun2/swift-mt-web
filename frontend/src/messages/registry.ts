import type React from 'react';
import type { Locale } from '../i18n/translations';
import type { MxEquivalentSpec, ScenarioInfo, SwiftMessagePayload } from '../types/swift';
import { createDefaultMt103Payload } from './mt103/defaults';
import { Mt103Form } from './mt103/Mt103Form';
import { createDefaultMt202Payload } from './mt202/defaults';
import { Mt202Form } from './mt202/Mt202Form';
import { createDefaultMt300Payload } from './mt300/defaults';
import { Mt300Form } from './mt300/Mt300Form';
import { createDefaultMt320Payload } from './mt320/defaults';
import { Mt320Form } from './mt320/Mt320Form';
import { createDefaultMt940Payload } from './mt940/defaults';
import { Mt940Form } from './mt940/Mt940Form';
import { createDefaultMt950Payload } from './mt950/defaults';
import { Mt950Form } from './mt950/Mt950Form';

export interface MessageFormProps {
  fields: Record<string, any>;
  onChangeFields: (next: Record<string, any>) => void;
}

export interface RegisteredMessageUI {
  code: string;
  label: string;
  category: string;
  description: Record<Locale, string>;
  defaultScenario: string;
  fallbackScenarios: ScenarioInfo[];
  createDefaultPayload: () => SwiftMessagePayload;
  FormComponent: React.ComponentType<MessageFormProps>;
  /** Offline fallback used until `/api/v1/messages` resolves with authoritative specs. */
  mxEquivalent?: MxEquivalentSpec;
}

/**
 * Frontend Message Registry.
 * Registered in sorted MT code order matching backend BTreeMap order.
 */
export const MESSAGE_UI_REGISTRY: Record<string, RegisteredMessageUI> = {
  MT103: {
    code: 'MT103',
    label: 'MT103 — Customer Credit Transfer',
    category: 'Category 1 · Customer Payments',
    description: {
      ko: '단일 고객 해외송금 전문 (STP, FX Conversion, Cover Payment)',
      en: 'Single Customer Credit Transfer (STP, FX Conversion, Cover Payment)',
      zh: '单笔客户汇款报文（STP、外汇兑换、头寸覆盖支付）',
      vi: 'Điện chuyển tiền khách hàng đơn lẻ (STP, quy đổi ngoại tệ, thanh toán cover)',
    },
    defaultScenario: 'standard',
    fallbackScenarios: [
      { id: 'standard', name: 'Standard Credit Transfer', description: '' },
      { id: 'stp', name: 'STP Payment', description: '' },
      { id: 'fx_conversion', name: 'FX Conversion', description: '' },
      { id: 'cover_payment', name: 'Cover Payment', description: '' },
      { id: 'minimal', name: 'Minimal MT103', description: '' },
    ],
    createDefaultPayload: createDefaultMt103Payload,
    FormComponent: Mt103Form,
    mxEquivalent: {
      code: 'pacs.008',
      message_definition: 'pacs.008.001.08',
      name: 'FIToFICustomerCreditTransfer',
      supports_cov: false,
    },
  },
  MT202: {
    code: 'MT202',
    label: 'MT202 — FI Transfer & COV',
    category: 'Category 2 · Financial Institution Transfers',
    description: {
      ko: '금융기관 간 자금이체 및 MT202 COV 커버 결제 (Sequence A + Sequence B)',
      en: 'General Financial Institution Transfer & MT202 COV Cover Payment (Sequence A + Sequence B)',
      zh: '金融机构间资金划转及 MT202 COV 头寸覆盖支付（Sequence A + Sequence B）',
      vi: 'Chuyển tiền giữa các định chế tài chính và thanh toán cover MT202 COV (Sequence A + Sequence B)',
    },
    defaultScenario: 'standard',
    fallbackScenarios: [
      { id: 'standard', name: 'Standard FI Transfer', description: '' },
      { id: 'cbpr_cov_standard', name: 'MT202 COV (Cover Payment)', description: '' },
      { id: 'cbpr_serial_payment', name: 'Serial Payment', description: '' },
      { id: 'return', name: 'Return Payment', description: '' },
    ],
    createDefaultPayload: createDefaultMt202Payload,
    FormComponent: Mt202Form,
    mxEquivalent: {
      code: 'pacs.009',
      message_definition: 'pacs.009.001.08',
      name: 'FIToFICustomerCreditTransfer',
      supports_cov: true,
    },
  },
  MT300: {
    code: 'MT300',
    label: 'MT300 — FX Confirmation',
    category: 'Category 3 · Treasury Markets',
    description: {
      ko: '외환거래 확인서 (Spot, Forward, Swap, NDF, Split Settlement)',
      en: 'Foreign Exchange Confirmation (Spot, Forward, Swap, NDF, Split Settlement)',
      zh: '外汇交易确认书（即期、远期、掉期、NDF、分拆交割）',
      vi: 'Xác nhận giao dịch ngoại hối (Spot, Forward, Swap, NDF, thanh toán tách phần)',
    },
    defaultScenario: 'standard',
    fallbackScenarios: [
      { id: 'standard', name: 'Standard FX Deal', description: '' },
      { id: 'broker', name: 'Brokered FX Deal', description: '' },
      { id: 'ndf_open', name: 'NDF Opening Confirmation', description: '' },
      { id: 'split_settlement', name: 'Split Settlement', description: '' },
    ],
    createDefaultPayload: createDefaultMt300Payload,
    FormComponent: Mt300Form,
  },
  MT320: {
    code: 'MT320',
    label: 'MT320 — Fixed Loan/Deposit',
    category: 'Category 3 · Treasury Markets',
    description: {
      ko: '정기 예금·대출 거래 확인서 (신규 CONF, 롤오버 ROLL, 만기 MATU, 중개·세금·추가금액)',
      en: 'Fixed Loan/Deposit Confirmation (CONF, ROLL, MATU, Broker, Tax & Additional Amounts)',
      zh: '定期存款/贷款交易确认书（新交易 CONF、展期 ROLL、到期 MATU、经纪、税费及附加金额）',
      vi: 'Xác nhận tiền gửi/cho vay có kỳ hạn (mới CONF, gia hạn ROLL, đáo hạn MATU, môi giới, thuế và khoản bổ sung)',
    },
    defaultScenario: 'standard',
    fallbackScenarios: [
      { id: 'standard', name: 'Standard Confirmation (CONF)', description: '' },
      { id: 'rollover', name: 'Rollover (ROLL)', description: '' },
      { id: 'maturity', name: 'Maturity / Liquidation (MATU)', description: '' },
      { id: 'broker_and_fees', name: 'Brokered & Full Sequences (E–I)', description: '' },
    ],
    createDefaultPayload: createDefaultMt320Payload,
    FormComponent: Mt320Form,
  },
  MT940: {
    code: 'MT940',
    label: 'MT940 — Customer Statement',
    category: 'Category 9 · Cash Management & Customer Status',
    description: {
      ko: '고객 계좌 거래내역서 (개시/마감 잔액, 거래내역 :61:/:86:, 가용잔액 :64:/:65:)',
      en: 'Customer Statement Message (Opening/Closing Balances, Statement Lines :61:/:86:, Available Balances :64:/:65:)',
      zh: '客户账户对账单报文（期初/期末余额、交易明细 :61:/:86:、可用余额 :64:/:65:）',
      vi: 'Điện sao kê tài khoản khách hàng (số dư đầu/cuối kỳ, giao dịch :61:/:86:, số dư khả dụng :64:/:65:)',
    },
    defaultScenario: 'daily_account_statement',
    fallbackScenarios: [
      { id: 'daily_account_statement', name: 'Daily Account Statement', description: '' },
      { id: 'interim_statement_intraday', name: 'Interim Intraday Statement', description: '' },
      { id: 'year_end_statement', name: 'Year-End Statement', description: '' },
      { id: 'repeated_sequence_issues', name: 'Repeated Sequence', description: '' },
    ],
    createDefaultPayload: createDefaultMt940Payload,
    FormComponent: Mt940Form,
    mxEquivalent: {
      code: 'camt.053',
      message_definition: 'camt.053.001.08',
      name: 'BankToCustomerStatement',
      supports_cov: false,
    },
  },
  MT950: {
    code: 'MT950',
    label: 'MT950 — Statement Message',
    category: 'Category 9 · Cash Management & Customer Status',
    description: {
      ko: '금융기관 계좌 거래내역서 (Nostro/Vostro, 60F/60M, 61 반복, 62F/62M, 64)',
      en: 'Financial Institution Statement Message (Nostro/Vostro, 60F/60M, repeating :61:, 62F/62M, 64)',
      zh: '金融机构账户对账单报文（Nostro/Vostro、60F/60M、:61: 重复、62F/62M、64）',
      vi: 'Điện sao kê tài khoản định chế tài chính (Nostro/Vostro, 60F/60M, :61: lặp lại, 62F/62M, 64)',
    },
    defaultScenario: 'simplified_statement',
    fallbackScenarios: [
      { id: 'simplified_statement', name: 'Simplified Statement', description: '' },
      { id: 'correspondent_banking', name: 'Correspondent Banking', description: '' },
      { id: 'high_volume_batch', name: 'High Volume Batch', description: '' },
    ],
    createDefaultPayload: createDefaultMt950Payload,
    FormComponent: Mt950Form,
    mxEquivalent: {
      code: 'camt.053',
      message_definition: 'camt.053.001.08',
      name: 'BankToCustomerStatement',
      supports_cov: false,
    },
  },
};
