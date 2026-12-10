import { Plus, Trash2, Wand2, X } from 'lucide-react';
import {
  FieldWrapper,
  inputClass,
  SectionCard,
  selectClass,
} from '../../components/swift/FormPrimitives';
import { PartyFieldInput } from '../../components/swift/PartyFieldInput';
import { useI18n } from '../../i18n/I18nContext';
import { computeMt320CommonReference } from './defaults';

interface Mt320FormProps {
  fields: Record<string, any>;
  onChangeFields: (next: Record<string, any>) => void;
}

interface SettlementAgentsBlockProps {
  container: Record<string, any>;
  onChangeContainer: (next: Record<string, any>) => void;
  with58: boolean;
}

function SettlementAgentsBlock({
  container,
  onChangeContainer,
  with58,
}: SettlementAgentsBlockProps) {
  const { pick } = useI18n();
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <PartyFieldInput
          baseTag="57"
          label="Receiving Agent"
          options={['A', 'D', 'J']}
          required
          container={container}
          onChangeContainer={onChangeContainer}
        />
        <PartyFieldInput
          baseTag="53"
          label="Delivery Agent"
          options={['A', 'D', 'J']}
          container={container}
          onChangeContainer={onChangeContainer}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <PartyFieldInput
          baseTag="56"
          label="Intermediary"
          options={['A', 'D', 'J']}
          container={container}
          onChangeContainer={onChangeContainer}
        />
        <div className="space-y-1">
          <PartyFieldInput
            baseTag="86"
            label="Intermediary 2"
            options={['A', 'D', 'J']}
            container={container}
            onChangeContainer={onChangeContainer}
          />
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {pick(
              'Rule C7 (E35): 56a가 지정된 경우에만 86a를 사용할 수 있습니다.',
              'Rule C7 (E35): Field 86a is only allowed when 56a is present.',
              'Rule C7 (E35)：仅当存在 56a 时才允许使用 86a。',
              'Rule C7 (E35): Trường 86a chỉ được dùng khi có 56a.',
            )}
          </p>
        </div>
      </div>

      {with58 && (
        <PartyFieldInput
          baseTag="58"
          label="Beneficiary Institution"
          options={['A', 'D', 'J']}
          container={container}
          onChangeContainer={onChangeContainer}
        />
      )}
    </div>
  );
}

export function Mt320Form({ fields, onChangeFields }: Mt320FormProps) {
  const { t, pick } = useI18n();
  const setField = (key: string, value: any) => {
    const next = { ...fields };
    if (value === undefined || value === null || value === '') {
      delete next[key];
    } else {
      next[key] = value;
    }
    onChangeFields(next);
  };

  const operationType: string = fields['22A']?.operation_type ?? 'NEWT';
  const eventType: string = fields['22B']?.event_type ?? 'CONF';
  const scope: string = fields['94A']?.scope ?? '';
  const principalCcy: string = fields['32B']?.currency || 'USD';
  const defaultValueDate: string =
    fields['30V']?.value_date || new Date().toISOString().slice(0, 10);

  const is21Required = !(eventType === 'CONF' && operationType === 'NEWT');
  const is21NRequired = scope === 'AGNT';
  const isBrokScope = scope === 'BROK';

  const seqC = fields.sequence_c ?? { '15C': {}, '57A': { bic: '' } };
  const seqD = fields.sequence_d ?? { '15D': {}, '57A': { bic: '' } };
  const seqE = fields.sequence_e;
  const seqF = fields.sequence_f;
  const seqG = fields.sequence_g;
  const seqH = fields.sequence_h;
  const seqI = fields.sequence_i;

  const handleAuto22C = () => {
    const bicA = fields['82A']?.bic ?? '';
    const bicB = fields['87A']?.bic ?? '';
    const rate = Number(fields['37G']?.rate ?? 0);
    const computed = computeMt320CommonReference(bicA, bicB, rate);
    if (computed) {
      setField('22C', computed);
    }
  };

  const toggleSeqE = (enabled: boolean) => {
    setField('sequence_e', enabled ? { '15E': {}, '57A': { bic: '' } } : undefined);
  };

  const toggleSeqF = (enabled: boolean) => {
    setField('sequence_f', enabled ? { '15F': {}, '57A': { bic: '' } } : undefined);
  };

  const toggleSeqG = (enabled: boolean) => {
    setField(
      'sequence_g',
      enabled
        ? {
            '15G': {},
            '37L': { rate: 0 },
            '33B': { currency: principalCcy, amount: 0 },
          }
        : undefined,
    );
  };

  const toggleSeqH = (enabled: boolean) => {
    setField('sequence_h', enabled ? { '15H': {} } : undefined);
  };

  const toggleSeqI = (enabled: boolean) => {
    setField(
      'sequence_i',
      enabled
        ? {
            '15I': {},
            '18A': { number: 1 },
            payments: [
              {
                '30F': { settlement_date: defaultValueDate },
                '32H': { negative: false, currency: principalCcy, amount: 0 },
              },
            ],
            '57A': { bic: '' },
          }
        : undefined,
    );
  };

  const updateSeqIPayments = (payments: any[]) => {
    setField('sequence_i', {
      ...(seqI ?? { '15I': {}, '57A': { bic: '' } }),
      '15I': seqI?.['15I'] ?? {},
      '18A': { number: payments.length },
      payments,
    });
  };

  return (
    <div className="space-y-4">
      {/* Sequence A: General Information */}
      <SectionCard
        title="Sequence A — General Information"
        subtitle={pick(
          '거래 기본 정보, 이벤트 유형(CONF/ROLL/MATU), 당사자(Party A/B/Fund)',
          'General deal info, event type (CONF/ROLL/MATU) and parties (Party A/B/Fund)',
          '交易基本信息、事件类型(CONF/ROLL/MATU)及交易双方(Party A/B/Fund)',
          'Thông tin giao dịch chung, loại sự kiện (CONF/ROLL/MATU) và các bên (Party A/B/Fund)',
        )}
        badge={t.common.required}
        defaultOpen={true}
      >
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
            <FieldWrapper tag="20" label="Sender's Reference" required hint="max 16x">
              <input
                className={inputClass}
                value={fields['20']?.reference ?? ''}
                onChange={(e) => setField('20', { reference: e.target.value.slice(0, 16) })}
                placeholder="LD20261210001"
                maxLength={16}
              />
            </FieldWrapper>

            <FieldWrapper tag="22A" label="Type of Operation" required>
              <select
                className={selectClass}
                value={operationType}
                onChange={(e) => setField('22A', { operation_type: e.target.value })}
              >
                <option value="NEWT">NEWT — New Confirmation</option>
                <option value="AMND">AMND — Amendment</option>
                <option value="CANC">CANC — Cancellation</option>
                <option value="DUPL">DUPL — Duplicate</option>
              </select>
            </FieldWrapper>

            <FieldWrapper tag="22B" label="Type of Event" required>
              <select
                className={selectClass}
                value={eventType}
                onChange={(e) => setField('22B', { event_type: e.target.value })}
              >
                <option value="CONF">CONF — Initial Confirmation</option>
                <option value="ROLL">ROLL — Rollover</option>
                <option value="MATU">MATU — Maturity / Liquidation</option>
              </select>
            </FieldWrapper>

            <FieldWrapper
              tag="21"
              label="Related Reference"
              required={is21Required}
              hint={
                is21Required
                  ? pick(
                      'CONF+NEWT 외 필수 (C1/D70)',
                      'Required unless CONF+NEWT (C1/D70)',
                      '除 CONF+NEWT 外必填 (C1/D70)',
                      'Bắt buộc trừ khi CONF+NEWT (C1/D70)',
                    )
                  : t.common.optional
              }
            >
              <input
                className={inputClass}
                value={fields['21']?.reference ?? ''}
                onChange={(e) =>
                  setField(
                    '21',
                    e.target.value ? { reference: e.target.value.slice(0, 16) } : undefined,
                  )
                }
                placeholder={pick(
                  '원거래 참조번호',
                  'Original deal reference',
                  '原交易参考号',
                  'Mã tham chiếu giao dịch gốc',
                )}
                maxLength={16}
              />
            </FieldWrapper>

            <FieldWrapper tag="94A" label="Scope of Operation" hint={t.common.optional}>
              <select
                className={selectClass}
                value={scope}
                onChange={(e) =>
                  setField('94A', e.target.value ? { scope: e.target.value } : undefined)
                }
              >
                <option value="">{t.common.unspecified}</option>
                <option value="BILA">BILA — Bilateral</option>
                <option value="BROK">BROK — Brokered</option>
                <option value="AGNT">AGNT — Agent</option>
              </select>
            </FieldWrapper>

            <FieldWrapper
              tag="21N"
              label="Contract Number Party A"
              required={is21NRequired}
              hint={
                is21NRequired
                  ? pick(
                      '94A=AGNT 시 필수 (C2/D72)',
                      'Required when 94A=AGNT (C2/D72)',
                      '94A=AGNT 时必填 (C2/D72)',
                      'Bắt buộc khi 94A=AGNT (C2/D72)',
                    )
                  : t.common.optionalWithHint('max 16x')
              }
            >
              <input
                className={inputClass}
                value={fields['21N']?.contract_number ?? ''}
                onChange={(e) =>
                  setField(
                    '21N',
                    e.target.value ? { contract_number: e.target.value.slice(0, 16) } : undefined,
                  )
                }
                placeholder="LN1234567890"
                maxLength={16}
              />
            </FieldWrapper>
          </div>

          {/* 22C Common Reference */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200">
                <span className="inline-flex items-center rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-500/30">
                  :22C:
                </span>
                <span>Common Reference</span>
                <span className="text-rose-500 dark:text-rose-400">*</span>
              </label>
              <button
                type="button"
                onClick={handleAuto22C}
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300"
                title={pick(
                  'Party A/B BIC(82A/87A)와 이자율(37G)로 자동 계산',
                  'Auto-calculate from Party A/B BIC (82A/87A) and interest rate (37G)',
                  '根据 Party A/B BIC(82A/87A)和利率(37G)自动计算',
                  'Tự động tính từ BIC Party A/B (82A/87A) và lãi suất (37G)',
                )}
              >
                <Wand2 className="h-3.5 w-3.5" />
                {pick('자동 계산 (BIC + 37G)', 'Auto-calc (BIC + 37G)', '自动计算 (BIC + 37G)', 'Tự tính (BIC + 37G)')}
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 md:max-w-md">
              <input
                className={inputClass}
                value={fields['22C']?.party_code_1 ?? ''}
                onChange={(e) =>
                  setField('22C', {
                    ...(fields['22C'] ?? {}),
                    party_code_1: e.target.value.toUpperCase().slice(0, 6),
                  })
                }
                placeholder="BSUI22"
                maxLength={6}
              />
              <input
                className={inputClass}
                value={fields['22C']?.reference_code ?? ''}
                onChange={(e) =>
                  setField('22C', {
                    ...(fields['22C'] ?? {}),
                    reference_code: e.target.value.replace(/\D/g, '').slice(0, 4),
                  })
                }
                placeholder="0042"
                maxLength={4}
              />
              <input
                className={inputClass}
                value={fields['22C']?.party_code_2 ?? ''}
                onChange={(e) =>
                  setField('22C', {
                    ...(fields['22C'] ?? {}),
                    party_code_2: e.target.value.toUpperCase().slice(0, 6),
                  })
                }
                placeholder="CITIZZ"
                maxLength={6}
              />
            </div>
          </div>

          {/* Parties */}
          <div className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-4 dark:border-slate-800/80 md:grid-cols-2">
            <PartyFieldInput
              baseTag="82"
              label="Party A"
              options={['A', 'D', 'J']}
              required
              container={fields}
              onChangeContainer={onChangeFields}
            />
            <PartyFieldInput
              baseTag="87"
              label="Party B"
              options={['A', 'D', 'J']}
              required
              container={fields}
              onChangeContainer={onChangeFields}
            />
            <PartyFieldInput
              baseTag="83"
              label="Fund or Instructing Party"
              options={['A', 'D', 'J']}
              container={fields}
              onChangeContainer={onChangeFields}
            />
            <FieldWrapper
              tag="77D"
              label="Terms and Conditions"
              hint={pick(
                '선택, 최대 6줄×35자',
                'Optional · max 6 lines × 35 chars',
                '选填，最多 6 行 × 35 字符',
                'Tùy chọn, tối đa 6 dòng × 35 ký tự',
              )}
            >
              <textarea
                className={`${inputClass} min-h-[84px] text-sm`}
                value={
                  Array.isArray(fields['77D']?.narrative) ? fields['77D'].narrative.join('\n') : ''
                }
                onChange={(e) => {
                  const raw = e.target.value;
                  if (raw.trim()) {
                    setField('77D', { narrative: raw.split('\n').slice(0, 6) });
                  } else {
                    setField('77D', undefined);
                  }
                }}
                placeholder="BILATERAL AGREEMENT DATED 1 JULY 2015"
              />
            </FieldWrapper>
          </div>
        </div>
      </SectionCard>

      {/* Sequence B: Transaction Details */}
      <SectionCard
        title="Sequence B — Transaction Details"
        subtitle={pick(
          'Party A 역할(차입/대여), 원금·이자율·만기일 및 정산 금액',
          "Party A's role (Borrower/Lender), principal, interest rate, maturity & settlement amount",
          'Party A 角色（借入方/贷出方）、本金、利率、到期日及结算金额',
          'Vai trò Party A (người vay/người cho vay), vốn gốc, lãi suất, ngày đáo hạn & số tiền thanh toán',
        )}
        badge={t.common.required}
        defaultOpen={true}
      >
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-4">
            <FieldWrapper tag="17R" label="Party A's Role" required>
              <select
                className={selectClass}
                value={fields['17R']?.indicator ?? 'B'}
                onChange={(e) => setField('17R', { indicator: e.target.value })}
              >
                <option value="B">{pick('B — Borrower (차입자)', 'B — Borrower', 'B — Borrower（借入方）', 'B — Borrower (người vay)')}</option>
                <option value="L">{pick('L — Lender (대여자)', 'L — Lender', 'L — Lender（贷出方）', 'L — Lender (người cho vay)')}</option>
              </select>
            </FieldWrapper>

            <FieldWrapper tag="30T" label="Trade Date" required>
              <input
                type="date"
                className={inputClass}
                value={fields['30T']?.trade_date ?? ''}
                onChange={(e) => setField('30T', { trade_date: e.target.value })}
              />
            </FieldWrapper>

            <FieldWrapper tag="30V" label="Value Date" required>
              <input
                type="date"
                className={inputClass}
                value={fields['30V']?.value_date ?? ''}
                onChange={(e) => setField('30V', { value_date: e.target.value })}
              />
            </FieldWrapper>

            <FieldWrapper tag="30P" label="Maturity Date" required>
              <input
                type="date"
                className={inputClass}
                value={fields['30P']?.maturity_date ?? ''}
                onChange={(e) => setField('30P', { maturity_date: e.target.value })}
              />
            </FieldWrapper>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* 32B Currency and Principal Amount */}
            <FieldWrapper tag="32B" label="Currency & Principal Amount" required>
              <div className="grid grid-cols-3 gap-2">
                <input
                  className={inputClass}
                  value={fields['32B']?.currency ?? ''}
                  onChange={(e) =>
                    setField('32B', {
                      ...(fields['32B'] ?? {}),
                      currency: e.target.value.toUpperCase().slice(0, 3),
                    })
                  }
                  placeholder="USD"
                  maxLength={3}
                />
                <input
                  type="number"
                  step="any"
                  className={`${inputClass} col-span-2`}
                  value={fields['32B']?.amount ?? ''}
                  onChange={(e) =>
                    setField('32B', {
                      ...(fields['32B'] ?? {}),
                      amount: e.target.value === '' ? 0 : Number(e.target.value),
                    })
                  }
                  placeholder="5000000"
                />
              </div>
            </FieldWrapper>

            {/* 32H Amount to be Settled (conditional) */}
            <FieldWrapper
              tag="32H"
              label="Amount to be Settled"
              required={eventType === 'ROLL' || eventType === 'MATU'}
              hint={
                eventType === 'CONF'
                  ? pick(
                      'CONF 시 미사용 (C3/D56)',
                      'Not allowed for CONF (C3/D56)',
                      'CONF 时不允许 (C3/D56)',
                      'Không dùng cho CONF (C3/D56)',
                    )
                  : pick(
                      'ROLL/MATU 필수 (C3/D56, C4/D57)',
                      'Required for ROLL/MATU (C3/D56, C4/D57)',
                      'ROLL/MATU 时必填 (C3/D56、C4/D57)',
                      'Bắt buộc với ROLL/MATU (C3/D56, C4/D57)',
                    )
              }
            >
              {fields['32H'] ? (
                <div className="flex items-center gap-2">
                  <select
                    className={`${selectClass} !w-20 shrink-0`}
                    value={fields['32H']?.negative ? 'N' : '+'}
                    onChange={(e) => {
                      const amt = Number(fields['32H']?.amount ?? 0);
                      setField('32H', {
                        ...fields['32H'],
                        negative: amt === 0 ? false : e.target.value === 'N',
                      });
                    }}
                  >
                    <option value="+">+</option>
                    <option value="N">N (-)</option>
                  </select>
                  <input
                    className={`${inputClass} !w-20 shrink-0`}
                    value={fields['32H']?.currency ?? ''}
                    onChange={(e) =>
                      setField('32H', {
                        ...fields['32H'],
                        currency: e.target.value.toUpperCase().slice(0, 3),
                      })
                    }
                    placeholder={principalCcy}
                    maxLength={3}
                  />
                  <input
                    type="number"
                    step="any"
                    className={inputClass}
                    value={fields['32H']?.amount ?? ''}
                    onChange={(e) => {
                      const amt = e.target.value === '' ? 0 : Number(e.target.value);
                      setField('32H', {
                        ...fields['32H'],
                        amount: amt,
                        negative: amt === 0 ? false : Boolean(fields['32H']?.negative),
                      });
                    }}
                    placeholder="1000000"
                  />
                  <button
                    type="button"
                    onClick={() => setField('32H', undefined)}
                    title={pick('32H 제거', 'Remove 32H', '删除 32H', 'Xóa 32H')}
                    className="rounded-lg border border-slate-300 p-2.5 text-slate-500 hover:bg-slate-100 hover:text-rose-600 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-rose-400"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setField('32H', {
                      negative: false,
                      currency: principalCcy,
                      amount: 0,
                    })
                  }
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-600 transition hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-400 dark:hover:border-indigo-500/60 dark:hover:bg-indigo-950/30 dark:hover:text-indigo-300"
                >
                  <Plus className="h-4 w-4" />
                  {pick('32H 정산 금액 추가', 'Add 32H Settlement Amount', '添加 32H 结算金额', 'Thêm số tiền thanh toán 32H')}
                </button>
              )}
            </FieldWrapper>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
            <FieldWrapper
              tag="30X"
              label="Next Interest Due Date"
              required={eventType === 'CONF' || eventType === 'ROLL'}
              hint={
                eventType === 'MATU'
                  ? pick(
                      'MATU 시 미사용 (C3/D56)',
                      'Not allowed for MATU (C3/D56)',
                      'MATU 时不允许 (C3/D56)',
                      'Không dùng cho MATU (C3/D56)',
                    )
                  : pick(
                      'CONF/ROLL 필수 (C3/D56)',
                      'Required for CONF/ROLL (C3/D56)',
                      'CONF/ROLL 时必填 (C3/D56)',
                      'Bắt buộc với CONF/ROLL (C3/D56)',
                    )
              }
            >
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  className={inputClass}
                  value={fields['30X']?.next_interest_due_date ?? ''}
                  onChange={(e) =>
                    setField(
                      '30X',
                      e.target.value ? { next_interest_due_date: e.target.value } : undefined,
                    )
                  }
                />
                {fields['30X'] && (
                  <button
                    type="button"
                    onClick={() => setField('30X', undefined)}
                    title={pick('30X 비우기', 'Clear 30X', '清空 30X', 'Xóa 30X')}
                    className="rounded-lg border border-slate-300 p-2.5 text-slate-500 hover:bg-slate-100 hover:text-rose-600 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-rose-400"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </FieldWrapper>

            <FieldWrapper tag="34E" label="Currency & Interest Amount" required>
              <div className="flex items-center gap-2">
                <select
                  className={`${selectClass} !w-20 shrink-0`}
                  value={fields['34E']?.negative ? 'N' : '+'}
                  onChange={(e) => {
                    const amt = Number(fields['34E']?.amount ?? 0);
                    setField('34E', {
                      ...(fields['34E'] ?? { currency: principalCcy, amount: 0 }),
                      negative: amt === 0 ? false : e.target.value === 'N',
                    });
                  }}
                >
                  <option value="+">+</option>
                  <option value="N">N (-)</option>
                </select>
                <input
                  className={`${inputClass} !w-20 shrink-0`}
                  value={fields['34E']?.currency ?? ''}
                  onChange={(e) =>
                    setField('34E', {
                      ...(fields['34E'] ?? { negative: false, amount: 0 }),
                      currency: e.target.value.toUpperCase().slice(0, 3),
                    })
                  }
                  placeholder="USD"
                  maxLength={3}
                />
                <input
                  type="number"
                  step="any"
                  className={inputClass}
                  value={fields['34E']?.amount ?? ''}
                  onChange={(e) => {
                    const amt = e.target.value === '' ? 0 : Number(e.target.value);
                    setField('34E', {
                      ...(fields['34E'] ?? { currency: principalCcy }),
                      amount: amt,
                      negative: amt === 0 ? false : Boolean(fields['34E']?.negative),
                    });
                  }}
                  placeholder="52500"
                />
              </div>
            </FieldWrapper>

            <FieldWrapper tag="37G" label="Interest Rate (%)" required>
              <div className="flex items-center gap-2">
                <select
                  className={`${selectClass} !w-20 shrink-0`}
                  value={fields['37G']?.negative ? 'N' : '+'}
                  onChange={(e) => {
                    const rate = Number(fields['37G']?.rate ?? 0);
                    setField('37G', {
                      ...(fields['37G'] ?? { rate: 0 }),
                      negative: rate === 0 ? false : e.target.value === 'N',
                    });
                  }}
                >
                  <option value="+">+</option>
                  <option value="N">N (-)</option>
                </select>
                <input
                  type="number"
                  step="any"
                  className={inputClass}
                  value={fields['37G']?.rate ?? ''}
                  onChange={(e) => {
                    const rate = e.target.value === '' ? 0 : Number(e.target.value);
                    setField('37G', {
                      rate,
                      negative: rate === 0 ? false : Boolean(fields['37G']?.negative),
                    });
                  }}
                  placeholder="4.2"
                />
              </div>
            </FieldWrapper>
          </div>

          <div className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-4 dark:border-slate-800/80 md:grid-cols-2 2xl:grid-cols-4">
            <FieldWrapper tag="14D" label="Day Count Fraction" required>
              <select
                className={selectClass}
                value={fields['14D']?.day_count_fraction ?? 'ACT/360'}
                onChange={(e) => setField('14D', { day_count_fraction: e.target.value })}
              >
                <option value="ACT/360">ACT/360</option>
                <option value="ACT/365">ACT/365</option>
                <option value="360/360">360/360</option>
                <option value="30E/360">30E/360</option>
                <option value="AFI/365">AFI/365</option>
              </select>
            </FieldWrapper>

            <FieldWrapper
              tag="30F"
              label="Last Day of 1st Interest Period"
              hint={pick(
                'MATU 불가, 38J와 쌍 (C5/C6)',
                'Not for MATU; paired with 38J (C5/C6)',
                'MATU 不可用，与 38J 成对 (C5/C6)',
                'Không dùng cho MATU; đi kèm 38J (C5/C6)',
              )}
            >
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  className={inputClass}
                  value={fields['30F']?.settlement_date ?? ''}
                  onChange={(e) =>
                    setField(
                      '30F',
                      e.target.value ? { settlement_date: e.target.value } : undefined,
                    )
                  }
                />
                {fields['30F'] && (
                  <button
                    type="button"
                    onClick={() => setField('30F', undefined)}
                    title={pick('30F 비우기', 'Clear 30F', '清空 30F', 'Xóa 30F')}
                    className="rounded-lg border border-slate-300 p-2.5 text-slate-500 hover:bg-slate-100 hover:text-rose-600 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-rose-400"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </FieldWrapper>

            <FieldWrapper
              tag="38J"
              label="Number of Days"
              required={Boolean(fields['30F'])}
              hint={pick(
                '30F 존재 시 필수 (C6/D60)',
                'Required when 30F is present (C6/D60)',
                '存在 30F 时必填 (C6/D60)',
                'Bắt buộc khi có 30F (C6/D60)',
              )}
            >
              <div className="flex items-center gap-2">
                <select
                  className={`${selectClass} !w-28 shrink-0`}
                  value={fields['38J']?.indicator ?? ''}
                  onChange={(e) => {
                    if (!e.target.value) {
                      setField('38J', undefined);
                    } else {
                      setField('38J', {
                        indicator: e.target.value,
                        number: Number(fields['38J']?.number ?? 30),
                      });
                    }
                  }}
                >
                  <option value="">{t.common.unused}</option>
                  <option value="D">D (Days)</option>
                  <option value="M">M (Months)</option>
                </select>
                {fields['38J'] && (
                  <input
                    type="number"
                    min={0}
                    max={999}
                    className={inputClass}
                    value={fields['38J']?.number ?? 0}
                    onChange={(e) => {
                      const raw = e.target.value === '' ? 0 : Math.trunc(Number(e.target.value));
                      const clamped = Math.max(0, Math.min(999, Number.isFinite(raw) ? raw : 0));
                      setField('38J', {
                        indicator: fields['38J']?.indicator || 'D',
                        number: clamped,
                      });
                    }}
                    placeholder="30"
                  />
                )}
              </div>
            </FieldWrapper>

            <FieldWrapper
              tag="39M"
              label="Payment Clearing Centre"
              hint={pick('선택, 2!a (예: HK)', 'Optional · 2!a (e.g. HK)', '选填，2!a（如 HK）', 'Tùy chọn, 2!a (vd. HK)')}
            >
              <input
                className={inputClass}
                value={fields['39M']?.country_code ?? ''}
                onChange={(e) => {
                  const v = e.target.value
                    .toUpperCase()
                    .replace(/[^A-Z]/g, '')
                    .slice(0, 2);
                  setField('39M', v ? { country_code: v } : undefined);
                }}
                placeholder="HK"
                maxLength={2}
              />
            </FieldWrapper>
          </div>
        </div>
      </SectionCard>

      {/* Sequence C: Settlement Instructions for Amounts Payable by Party A */}
      <SectionCard
        title="Sequence C — Settlement Instructions (Payable by Party A)"
        subtitle={pick(
          'Party A가 지급하는 금액의 결제 기관 정보',
          'Settlement agents for amounts payable by Party A',
          'Party A 应付金额的清算机构信息',
          'Đại lý thanh toán cho số tiền Party A phải trả',
        )}
        badge={t.common.required}
        defaultOpen={true}
      >
        <SettlementAgentsBlock
          container={seqC}
          onChangeContainer={(next) => setField('sequence_c', { ...next, '15C': {} })}
          with58={true}
        />
      </SectionCard>

      {/* Sequence D: Settlement Instructions for Amounts Payable by Party B */}
      <SectionCard
        title="Sequence D — Settlement Instructions (Payable by Party B)"
        subtitle={pick(
          'Party B가 지급하는 금액의 결제 기관 정보',
          'Settlement agents for amounts payable by Party B',
          'Party B 应付金额的清算机构信息',
          'Đại lý thanh toán cho số tiền Party B phải trả',
        )}
        badge={t.common.required}
        defaultOpen={true}
      >
        <SettlementAgentsBlock
          container={seqD}
          onChangeContainer={(next) => setField('sequence_d', { ...next, '15D': {} })}
          with58={true}
        />
      </SectionCard>

      {/* Sequence E: Settlement Instructions for Interests Payable by Party A */}
      <SectionCard
        title="Sequence E — Interest Settlement (Payable by Party A)"
        subtitle={pick(
          'Party A 지급 이자 결제 기관 (원금과 다를 때 사용)',
          'Settlement agents for interest payable by Party A (when different from principal)',
          'Party A 应付利息的清算机构（与本金不同时使用）',
          'Đại lý thanh toán tiền lãi Party A phải trả (khi khác với vốn gốc)',
        )}
        badge={t.common.optional}
        enabled={Boolean(seqE)}
        onToggle={toggleSeqE}
        defaultOpen={Boolean(seqE)}
      >
        {seqE && (
          <SettlementAgentsBlock
            container={seqE}
            onChangeContainer={(next) => setField('sequence_e', { ...next, '15E': {} })}
            with58={true}
          />
        )}
      </SectionCard>

      {/* Sequence F: Settlement Instructions for Interests Payable by Party B */}
      <SectionCard
        title="Sequence F — Interest Settlement (Payable by Party B)"
        subtitle={pick(
          'Party B 지급 이자 결제 기관 (원금과 다를 때 사용)',
          'Settlement agents for interest payable by Party B (when different from principal)',
          'Party B 应付利息的清算机构（与本金不同时使用）',
          'Đại lý thanh toán tiền lãi Party B phải trả (khi khác với vốn gốc)',
        )}
        badge={t.common.optional}
        enabled={Boolean(seqF)}
        onToggle={toggleSeqF}
        defaultOpen={Boolean(seqF)}
      >
        {seqF && (
          <SettlementAgentsBlock
            container={seqF}
            onChangeContainer={(next) => setField('sequence_f', { ...next, '15F': {} })}
            with58={true}
          />
        )}
      </SectionCard>

      {/* Sequence G: Tax Information */}
      <SectionCard
        title="Sequence G — Tax Information"
        subtitle={pick(
          '원천징수 세율(37L), 순이자금액(33B), 환율(36) 및 보고통화 세액(33E)',
          'Withholding tax rate (37L), net interest (33B), exchange rate (36) & tax amount (33E)',
          '预扣税率(37L)、净利息额(33B)、汇率(36)及申报货币税额(33E)',
          'Thuế suất khấu trừ (37L), lãi ròng (33B), tỷ giá (36) & số thuế theo tiền tệ báo cáo (33E)',
        )}
        badge={t.common.optional}
        enabled={Boolean(seqG)}
        onToggle={toggleSeqG}
        defaultOpen={Boolean(seqG)}
      >
        {seqG && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <FieldWrapper tag="37L" label="Tax Rate (%)" required>
              <input
                type="number"
                step="any"
                className={inputClass}
                value={seqG['37L']?.rate ?? ''}
                onChange={(e) =>
                  setField('sequence_g', {
                    ...seqG,
                    '37L': { rate: e.target.value === '' ? 0 : Number(e.target.value) },
                  })
                }
                placeholder="15.5"
              />
            </FieldWrapper>

            <FieldWrapper tag="33B" label="Net Interest Amount" required>
              <div className="grid grid-cols-3 gap-2">
                <input
                  className={inputClass}
                  value={seqG['33B']?.currency ?? ''}
                  onChange={(e) =>
                    setField('sequence_g', {
                      ...seqG,
                      '33B': {
                        ...(seqG['33B'] ?? {}),
                        currency: e.target.value.toUpperCase().slice(0, 3),
                      },
                    })
                  }
                  placeholder="EUR"
                  maxLength={3}
                />
                <input
                  type="number"
                  step="any"
                  className={`${inputClass} col-span-2`}
                  value={seqG['33B']?.amount ?? ''}
                  onChange={(e) =>
                    setField('sequence_g', {
                      ...seqG,
                      '33B': {
                        ...(seqG['33B'] ?? {}),
                        amount: e.target.value === '' ? 0 : Number(e.target.value),
                      },
                    })
                  }
                  placeholder="79218.75"
                />
              </div>
            </FieldWrapper>

            <FieldWrapper tag="36" label="Exchange Rate" hint={t.common.optional}>
              <input
                type="number"
                step="any"
                className={inputClass}
                value={seqG['36']?.rate ?? ''}
                onChange={(e) => {
                  const next = { ...seqG };
                  if (e.target.value === '') {
                    delete next['36'];
                  } else {
                    next['36'] = { rate: Number(e.target.value) };
                  }
                  setField('sequence_g', next);
                }}
                placeholder="1.085"
              />
            </FieldWrapper>

            <FieldWrapper tag="33E" label="Reporting Currency & Tax Amount" hint={t.common.optional}>
              <div className="grid grid-cols-3 gap-2">
                <input
                  className={inputClass}
                  value={seqG['33E']?.currency ?? ''}
                  onChange={(e) => {
                    const ccy = e.target.value.toUpperCase().slice(0, 3);
                    const next = { ...seqG };
                    if (!ccy) {
                      delete next['33E'];
                    } else {
                      next['33E'] = { currency: ccy, amount: seqG['33E']?.amount ?? 0 };
                    }
                    setField('sequence_g', next);
                  }}
                  placeholder="USD"
                  maxLength={3}
                />
                <input
                  type="number"
                  step="any"
                  className={`${inputClass} col-span-2`}
                  value={seqG['33E']?.amount ?? ''}
                  onChange={(e) => {
                    const ccy = seqG['33E']?.currency;
                    if (!ccy && e.target.value === '') return;
                    setField('sequence_g', {
                      ...seqG,
                      '33E': {
                        currency: ccy || 'USD',
                        amount: e.target.value === '' ? 0 : Number(e.target.value),
                      },
                    });
                  }}
                  placeholder="15766.40"
                />
              </div>
            </FieldWrapper>
          </div>
        )}
      </SectionCard>

      {/* Sequence H: Additional Information */}
      <SectionCard
        title="Sequence H — Additional Information"
        subtitle={pick(
          '연락처(29A), 거래방식(24D), 브로커(88a/71F), 수수료(34C), 전달문(72)',
          'Contact (29A), dealing method (24D), broker (88a/71F), commissions (34C) & info (72)',
          '联系方式(29A)、交易方式(24D)、经纪商(88a/71F)、费用(34C)、附言(72)',
          'Liên hệ (29A), phương thức giao dịch (24D), môi giới (88a/71F), phí (34C) & thông tin (72)',
        )}
        badge={isBrokScope ? pick('필수 (BROK)', 'Required (BROK)', '必填 (BROK)', 'Bắt buộc (BROK)') : t.common.optional}
        enabled={Boolean(seqH)}
        onToggle={toggleSeqH}
        defaultOpen={Boolean(seqH)}
      >
        {seqH && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <FieldWrapper
                tag="29A"
                label="Contact Information"
                hint={pick('최대 4줄×35자', 'Max 4 lines × 35 chars', '最多 4 行 × 35 字符', 'Tối đa 4 dòng × 35 ký tự')}
              >
                <textarea
                  className={`${inputClass} min-h-[84px] text-sm`}
                  value={
                    Array.isArray(seqH['29A']?.narrative) ? seqH['29A'].narrative.join('\n') : ''
                  }
                  onChange={(e) => {
                    const next = { ...seqH };
                    const raw = e.target.value;
                    if (raw.trim()) {
                      next['29A'] = { narrative: raw.split('\n').slice(0, 4) };
                    } else {
                      delete next['29A'];
                    }
                    setField('sequence_h', next);
                  }}
                  placeholder="/NAME/Jones/DEPT/FX Back Office"
                />
              </FieldWrapper>

              <FieldWrapper tag="24D" label="Dealing Method">
                <div className="grid grid-cols-2 gap-2">
                  <select
                    className={selectClass}
                    value={seqH['24D']?.method ?? ''}
                    onChange={(e) => {
                      const next = { ...seqH };
                      if (!e.target.value) {
                        delete next['24D'];
                      } else {
                        next['24D'] = { ...(seqH['24D'] ?? {}), method: e.target.value };
                      }
                      setField('sequence_h', next);
                    }}
                  >
                    <option value="">{t.common.unspecified}</option>
                    <option value="BROK">BROK — Broker</option>
                    <option value="ELEC">ELEC — Electronic</option>
                    <option value="FAXT">FAXT — Fax</option>
                    <option value="PHON">PHON — Phone</option>
                    <option value="TELX">TELX — Telex</option>
                  </select>
                  <input
                    className={inputClass}
                    value={seqH['24D']?.additional_information ?? ''}
                    onChange={(e) => {
                      if (!seqH['24D']?.method) return;
                      const next24 = { ...seqH['24D'] };
                      if (e.target.value) {
                        next24.additional_information = e.target.value.slice(0, 35);
                      } else {
                        delete next24.additional_information;
                      }
                      setField('sequence_h', { ...seqH, '24D': next24 });
                    }}
                    placeholder={pick(
                      '부가 정보 (예: VOICE)',
                      'Additional info (e.g. VOICE)',
                      '附加信息（如 VOICE）',
                      'Thông tin bổ sung (vd. VOICE)',
                    )}
                    maxLength={35}
                  />
                </div>
              </FieldWrapper>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <PartyFieldInput
                baseTag="84"
                label="Dealing Branch Party A"
                options={['A', 'B', 'D', 'J']}
                container={seqH}
                onChangeContainer={(next) => setField('sequence_h', { ...next, '15H': {} })}
              />
              <PartyFieldInput
                baseTag="85"
                label="Dealing Branch Party B"
                options={['A', 'B', 'D', 'J']}
                container={seqH}
                onChangeContainer={(next) => setField('sequence_h', { ...next, '15H': {} })}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <PartyFieldInput
                baseTag="88"
                label="Broker Identification"
                options={['A', 'D', 'J']}
                required={isBrokScope}
                container={seqH}
                onChangeContainer={(next) => setField('sequence_h', { ...next, '15H': {} })}
              />

              <FieldWrapper
                tag="71F"
                label="Broker's Commission"
                hint={
                  isBrokScope
                    ? pick('94A=BROK 선택', 'Optional when 94A=BROK', '94A=BROK 时选填', 'Tùy chọn khi 94A=BROK')
                    : pick(
                        '94A=BROK일 때만 허용 (C8/D74)',
                        'Allowed only when 94A=BROK (C8/D74)',
                        '仅当 94A=BROK 时允许 (C8/D74)',
                        'Chỉ cho phép khi 94A=BROK (C8/D74)',
                      )
                }
              >
                <div className="grid grid-cols-3 gap-2">
                  <input
                    className={inputClass}
                    value={seqH['71F']?.currency ?? ''}
                    onChange={(e) => {
                      const ccy = e.target.value.toUpperCase().slice(0, 3);
                      const next = { ...seqH };
                      if (!ccy) {
                        delete next['71F'];
                      } else {
                        next['71F'] = { currency: ccy, amount: seqH['71F']?.amount ?? 0 };
                      }
                      setField('sequence_h', next);
                    }}
                    placeholder="EUR"
                    maxLength={3}
                  />
                  <input
                    type="number"
                    step="any"
                    className={`${inputClass} col-span-2`}
                    value={seqH['71F']?.amount ?? ''}
                    onChange={(e) => {
                      const amt = e.target.value === '' ? 0 : Number(e.target.value);
                      setField('sequence_h', {
                        ...seqH,
                        '71F': { currency: seqH['71F']?.currency || principalCcy, amount: amt },
                      });
                    }}
                    placeholder="1250"
                  />
                </div>
              </FieldWrapper>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <FieldWrapper tag="26H" label="Counterparty's Reference" hint="max 16x">
                <input
                  className={inputClass}
                  value={seqH['26H']?.reference ?? ''}
                  onChange={(e) => {
                    const next = { ...seqH };
                    if (e.target.value) next['26H'] = { reference: e.target.value.slice(0, 16) };
                    else delete next['26H'];
                    setField('sequence_h', next);
                  }}
                  placeholder={pick(
                    '상대방 거래 참조번호',
                    "Counterparty's deal reference",
                    '交易对手参考号',
                    'Mã tham chiếu giao dịch của bên đối ứng',
                  )}
                  maxLength={16}
                />
              </FieldWrapper>

              <FieldWrapper tag="21G" label="Broker's Reference" hint="max 16x">
                <input
                  className={inputClass}
                  value={seqH['21G']?.reference ?? ''}
                  onChange={(e) => {
                    const next = { ...seqH };
                    if (e.target.value) next['21G'] = { reference: e.target.value.slice(0, 16) };
                    else delete next['21G'];
                    setField('sequence_h', next);
                  }}
                  placeholder={pick(
                    '브로커 참조번호',
                    "Broker's reference",
                    '经纪商参考号',
                    "Mã tham chiếu của môi giới",
                  )}
                  maxLength={16}
                />
              </FieldWrapper>
            </div>

            {/* 34C Commission and Fees (Repetitive) */}
            <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800/80">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-500/30">
                    :34C:
                  </span>
                  <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    {pick(
                      'Commission and Fees (반복 가능)',
                      'Commission and Fees (repeatable)',
                      '佣金及费用（可重复）',
                      'Hoa hồng và phí (lặp lại được)',
                    )}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const list = [...(seqH['34C'] ?? [])];
                    list.push({
                      commission_type: 'CHAR',
                      negative: false,
                      currency: principalCcy,
                      amount: 0,
                    });
                    setField('sequence_h', { ...seqH, '34C': list });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-transparent dark:bg-slate-800 dark:text-indigo-300 dark:hover:bg-slate-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {pick('수수료 추가', 'Add Fee', '添加费用', 'Thêm phí')}
                </button>
              </div>

              {(seqH['34C'] ?? []).map((item: any, idx: number) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60 md:grid-cols-12"
                >
                  <div className="md:col-span-3">
                    <input
                      className={inputClass}
                      value={item.commission_type ?? ''}
                      onChange={(e) => {
                        const list = [...seqH['34C']];
                        list[idx] = {
                          ...item,
                          commission_type: e.target.value
                            .toUpperCase()
                            .replace(/[^A-Z0-9]/g, '')
                            .slice(0, 4),
                        };
                        setField('sequence_h', { ...seqH, '34C': list });
                      }}
                      placeholder="CHAR (4!c)"
                      maxLength={4}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <select
                      className={selectClass}
                      value={item.negative ? 'N' : '+'}
                      onChange={(e) => {
                        const list = [...seqH['34C']];
                        const amt = Number(item.amount ?? 0);
                        list[idx] = {
                          ...item,
                          negative: amt === 0 ? false : e.target.value === 'N',
                        };
                        setField('sequence_h', { ...seqH, '34C': list });
                      }}
                    >
                      <option value="+">+</option>
                      <option value="N">N (-)</option>
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <input
                      className={inputClass}
                      value={item.currency ?? ''}
                      onChange={(e) => {
                        const list = [...seqH['34C']];
                        list[idx] = {
                          ...item,
                          currency: e.target.value
                            .toUpperCase()
                            .replace(/[^A-Z]/g, '')
                            .slice(0, 3),
                        };
                        setField('sequence_h', { ...seqH, '34C': list });
                      }}
                      placeholder="EUR / PCT"
                      maxLength={3}
                    />
                  </div>
                  <div className="md:col-span-4">
                    <input
                      type="number"
                      step="any"
                      className={inputClass}
                      value={item.amount ?? ''}
                      onChange={(e) => {
                        const list = [...seqH['34C']];
                        const amt = e.target.value === '' ? 0 : Number(e.target.value);
                        list[idx] = {
                          ...item,
                          amount: amt,
                          negative: amt === 0 ? false : Boolean(item.negative),
                        };
                        setField('sequence_h', { ...seqH, '34C': list });
                      }}
                      placeholder="250"
                    />
                  </div>
                  <div className="flex items-center justify-end md:col-span-1">
                    <button
                      type="button"
                      onClick={() => {
                        const list = seqH['34C'].filter((_: any, i: number) => i !== idx);
                        const next = { ...seqH };
                        if (list.length === 0) delete next['34C'];
                        else next['34C'] = list;
                        setField('sequence_h', next);
                      }}
                      title={pick('수수료 삭제', 'Remove fee', '删除费用', 'Xóa phí')}
                      aria-label={pick('수수료 삭제', 'Remove fee', '删除费用', 'Xóa phí')}
                      className="rounded-lg p-2 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <FieldWrapper
              tag="72"
              label="Sender to Receiver Information"
              hint={pick('최대 6줄', 'Max 6 lines', '最多 6 行', 'Tối đa 6 dòng')}
            >
              <textarea
                className={`${inputClass} min-h-[84px] text-sm`}
                value={
                  Array.isArray(seqH['72']?.information) ? seqH['72'].information.join('\n') : ''
                }
                onChange={(e) => {
                  const next = { ...seqH };
                  const raw = e.target.value;
                  if (raw.trim()) {
                    next['72'] = { information: raw.split('\n').slice(0, 6) };
                  } else {
                    delete next['72'];
                  }
                  setField('sequence_h', next);
                }}
                placeholder="/REC/ADDITIONAL INFO"
              />
            </FieldWrapper>
          </div>
        )}
      </SectionCard>

      {/* Sequence I: Additional Amounts */}
      <SectionCard
        title="Sequence I — Additional Amounts"
        subtitle={pick(
          '추가 지급/수취 일정(30F + 32H, 18A 건수 자동 동기화) 및 결제 기관',
          'Additional payment schedule (30F + 32H, :18A: count auto-synced) & settlement agents',
          '附加收付计划(30F + 32H，18A 数量自动同步)及清算机构',
          'Lịch thanh toán bổ sung (30F + 32H, số lượng 18A tự đồng bộ) & đại lý thanh toán',
        )}
        badge={t.common.optional}
        enabled={Boolean(seqI)}
        onToggle={toggleSeqI}
        defaultOpen={Boolean(seqI)}
      >
        {seqI && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-600 dark:text-slate-400">
                {pick('추가 금액 건수', 'Additional payments', '附加付款笔数', 'Số khoản thanh toán bổ sung')} (
                <code className="font-semibold text-indigo-700 dark:text-indigo-300">:18A:</code>):{' '}
                <strong className="text-slate-900 dark:text-slate-100">
                  {t.common.countItems(seqI.payments?.length ?? 0)}
                </strong>
              </span>
              <button
                type="button"
                onClick={() =>
                  updateSeqIPayments([
                    ...(seqI.payments ?? []),
                    {
                      '30F': { settlement_date: defaultValueDate },
                      '32H': { negative: false, currency: principalCcy, amount: 0 },
                    },
                  ])
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-transparent dark:bg-slate-800 dark:text-indigo-300 dark:hover:bg-slate-700"
              >
                <Plus className="h-4 w-4" />
                {pick('지급 항목 추가', 'Add Payment', '添加付款条目', 'Thêm khoản thanh toán')}
              </button>
            </div>

            <div className="space-y-3">
              {(seqI.payments ?? []).map((payment: any, idx: number) => (
                <div
                  key={idx}
                  className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
                      Additional Payment #{idx + 1}
                    </span>
                    {(seqI.payments?.length ?? 0) > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          updateSeqIPayments(
                            seqI.payments.filter((_: any, i: number) => i !== idx),
                          )
                        }
                        className="inline-flex items-center gap-1 text-sm font-medium text-rose-600 hover:text-rose-500 dark:text-rose-400 dark:hover:text-rose-300"
                      >
                        <Trash2 className="h-4 w-4" />
                        {t.common.delete}
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                    <div className="md:col-span-4">
                      <FieldWrapper tag="30F" label="Payment Date" required>
                        <input
                          type="date"
                          className={inputClass}
                          value={payment['30F']?.settlement_date ?? ''}
                          onChange={(e) => {
                            const list = [...seqI.payments];
                            list[idx] = {
                              ...payment,
                              '30F': { settlement_date: e.target.value },
                            };
                            updateSeqIPayments(list);
                          }}
                        />
                      </FieldWrapper>
                    </div>

                    <div className="md:col-span-2">
                      <FieldWrapper tag="32H" label="Sign">
                        <select
                          className={selectClass}
                          value={payment['32H']?.negative ? 'N' : '+'}
                          onChange={(e) => {
                            const list = [...seqI.payments];
                            const amt = Number(payment['32H']?.amount ?? 0);
                            list[idx] = {
                              ...payment,
                              '32H': {
                                ...(payment['32H'] ?? { currency: principalCcy, amount: 0 }),
                                negative: amt === 0 ? false : e.target.value === 'N',
                              },
                            };
                            updateSeqIPayments(list);
                          }}
                        >
                          <option value="+">+</option>
                          <option value="N">N (-)</option>
                        </select>
                      </FieldWrapper>
                    </div>

                    <div className="md:col-span-2">
                      <FieldWrapper tag="32H" label="Currency" required>
                        <input
                          className={inputClass}
                          value={payment['32H']?.currency ?? ''}
                          onChange={(e) => {
                            const list = [...seqI.payments];
                            list[idx] = {
                              ...payment,
                              '32H': {
                                ...(payment['32H'] ?? { negative: false, amount: 0 }),
                                currency: e.target.value.toUpperCase().slice(0, 3),
                              },
                            };
                            updateSeqIPayments(list);
                          }}
                          placeholder="EUR"
                          maxLength={3}
                        />
                      </FieldWrapper>
                    </div>

                    <div className="md:col-span-4">
                      <FieldWrapper tag="32H" label="Payment Amount" required>
                        <input
                          type="number"
                          step="any"
                          className={inputClass}
                          value={payment['32H']?.amount ?? ''}
                          onChange={(e) => {
                            const list = [...seqI.payments];
                            const amt = e.target.value === '' ? 0 : Number(e.target.value);
                            list[idx] = {
                              ...payment,
                              '32H': {
                                ...(payment['32H'] ?? { currency: principalCcy }),
                                amount: amt,
                                negative: amt === 0 ? false : Boolean(payment['32H']?.negative),
                              },
                            };
                            updateSeqIPayments(list);
                          }}
                          placeholder="5000"
                        />
                      </FieldWrapper>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-slate-200 pt-4 dark:border-slate-800/80">
              <SettlementAgentsBlock
                container={seqI}
                onChangeContainer={(next) =>
                  setField('sequence_i', {
                    ...next,
                    '15I': {},
                    '18A': { number: (next.payments ?? seqI.payments ?? []).length },
                  })
                }
                with58={false}
              />
            </div>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
