import { Plus, Trash2, Wand2 } from 'lucide-react';
import {
  FieldWrapper,
  inputClass,
  SectionCard,
  selectClass,
} from '../../components/swift/FormPrimitives';
import { PartyFieldInput } from '../../components/swift/PartyFieldInput';
import { useI18n } from '../../i18n/I18nContext';
import { computeCommonReference } from './defaults';

interface Mt300FormProps {
  fields: Record<string, any>;
  onChangeFields: (next: Record<string, any>) => void;
}

export function Mt300Form({ fields, onChangeFields }: Mt300FormProps) {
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
  const isAmndOrCanc = operationType === 'AMND' || operationType === 'CANC';
  const isNdf = fields['17F']?.indicator === 'Y';
  const isSplit = fields['17U']?.indicator === 'Y';

  const b1 = fields.b1 ?? { '32B': { currency: 'USD', amount: 0 }, '57A': { bic: '' } };
  const b2 = fields.b2 ?? { '33B': { currency: 'KRW', amount: 0 }, '57A': { bic: '' } };
  const seqC = fields.sequence_c;
  const seqD = fields.sequence_d;
  const seqF = fields.sequence_f;

  const handleAuto22C = () => {
    const bicA = fields['82A']?.bic ?? '';
    const bicB = fields['87A']?.bic ?? '';
    const rate = Number(fields['36']?.rate ?? 0);
    const computed = computeCommonReference(bicA, bicB, rate);
    if (computed) {
      setField('22C', computed);
    }
  };

  const toggleSplitIndicator = (val: string) => {
    const next = { ...fields };
    if (!val) {
      delete next['17U'];
    } else {
      next['17U'] = { indicator: val };
    }
    if (val === 'Y' && !next.sequence_d) {
      next.sequence_d = {
        '15D': {},
        settlements: [
          {
            '17A': { indicator: 'N' },
            '32B': { currency: b2['33B']?.currency ?? 'USD', amount: 0 },
            '57A': { bic: '' },
          },
        ],
        '16A': { number: 1 },
      };
    }
    onChangeFields(next);
  };

  const toggleSeqC = (enabled: boolean) => {
    if (enabled) {
      setField('sequence_c', { '15C': {} });
    } else {
      setField('sequence_c', undefined);
    }
  };

  const toggleSeqD = (enabled: boolean) => {
    const next = { ...fields };
    if (enabled) {
      next['17U'] = { indicator: 'Y' };
      next.sequence_d = {
        '15D': {},
        settlements: [
          {
            '17A': { indicator: 'N' },
            '32B': { currency: b2['33B']?.currency ?? 'USD', amount: 0 },
            '57A': { bic: '' },
          },
        ],
        '16A': { number: 1 },
      };
    } else {
      delete next.sequence_d;
      if (next['17U']?.indicator === 'Y') {
        delete next['17U'];
      }
    }
    onChangeFields(next);
  };

  const toggleSeqF = (enabled: boolean) => {
    if (enabled) {
      setField('sequence_f', {
        '15F': {},
        '21H': { event_type: 'NOVA', reference: '' },
      });
    } else {
      setField('sequence_f', undefined);
    }
  };

  const updateSettlements = (settlements: any[]) => {
    setField('sequence_d', {
      '15D': {},
      settlements,
      '16A': { number: settlements.length },
    });
  };

  return (
    <div className="space-y-4">
      {/* Sequence A: General Information */}
      <SectionCard
        title="Sequence A — General Information"
        subtitle={pick(
          '거래 기본 정보, 당사자(Party A/B) 및 NDF/Split 인디케이터',
          'General deal info, parties (Party A/B) and NDF/Split indicators',
          '交易基本信息、交易双方(Party A/B)及 NDF/分拆交割指示符',
          'Thông tin giao dịch chung, các bên (Party A/B) và chỉ báo NDF/split settlement',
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
                placeholder="FX20261209001"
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

            <FieldWrapper
              tag="21"
              label="Related Reference"
              required={isAmndOrCanc}
              hint={
                isAmndOrCanc
                  ? pick(
                      'AMND/CANC 필수 (Rule C1)',
                      'Required for AMND/CANC (Rule C1)',
                      'AMND/CANC 时必填 (Rule C1)',
                      'Bắt buộc với AMND/CANC (Rule C1)',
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
                value={fields['94A']?.scope ?? ''}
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

            <FieldWrapper tag="77H" label="Agreement Type" hint={t.common.optional}>
              <select
                className={selectClass}
                value={fields['77H']?.agreement_type ?? ''}
                onChange={(e) =>
                  setField(
                    '77H',
                    e.target.value ? { agreement_type: e.target.value } : undefined,
                  )
                }
              >
                <option value="">{t.common.unspecified}</option>
                <option value="ISDA">ISDA</option>
                <option value="ICOM">ICOM</option>
                <option value="FEOMA">FEOMA</option>
                <option value="IFEMA">IFEMA</option>
                <option value="OTHER">OTHER</option>
              </select>
            </FieldWrapper>

            <FieldWrapper
              tag="22C"
              label="Common Reference"
              required
              action={
                <button
                  type="button"
                  onClick={handleAuto22C}
                  className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300"
                  title={pick(
                    'Party A/B BIC와 환율로 자동 계산',
                    'Auto-calculate from Party A/B BIC and exchange rate',
                    '根据 Party A/B BIC 和汇率自动计算',
                    'Tự động tính từ BIC Party A/B và tỷ giá',
                  )}
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  {pick('자동 계산', 'Auto-calc', '自动计算', 'Tự tính')}
                </button>
              }
            >
              <div className="grid grid-cols-3 gap-1.5">
                <input
                  className={`${inputClass} !px-2 text-center`}
                  value={fields['22C']?.party_code_1 ?? ''}
                  onChange={(e) =>
                    setField('22C', {
                      ...(fields['22C'] ?? {}),
                      party_code_1: e.target.value.toUpperCase().slice(0, 6),
                    })
                  }
                  placeholder="BANKFF"
                  maxLength={6}
                />
                <input
                  className={`${inputClass} !px-2 text-center`}
                  value={fields['22C']?.reference_code ?? ''}
                  onChange={(e) =>
                    setField('22C', {
                      ...(fields['22C'] ?? {}),
                      reference_code: e.target.value.replace(/\D/g, '').slice(0, 4),
                    })
                  }
                  placeholder="1085"
                  maxLength={4}
                />
                <input
                  className={`${inputClass} !px-2 text-center`}
                  value={fields['22C']?.party_code_2 ?? ''}
                  onChange={(e) =>
                    setField('22C', {
                      ...(fields['22C'] ?? {}),
                      party_code_2: e.target.value.toUpperCase().slice(0, 6),
                    })
                  }
                  placeholder="CHAS33"
                  maxLength={6}
                />
              </div>
            </FieldWrapper>
          </div>

          {/* Parties */}
          <div className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-4 dark:border-slate-800/80 md:grid-cols-2">
            <PartyFieldInput
              baseTag="82"
              label="Party A"
              options={['A', 'J']}
              required
              container={fields}
              onChangeContainer={onChangeFields}
            />
            <PartyFieldInput
              baseTag="87"
              label="Party B"
              options={['A', 'J']}
              required
              container={fields}
              onChangeContainer={onChangeFields}
            />
          </div>

          {/* Indicators */}
          <div className="grid grid-cols-2 gap-4 border-t border-slate-200 pt-4 dark:border-slate-800/80 2xl:grid-cols-4">
            <FieldWrapper tag="17T" label="Block Trade">
              <select
                className={selectClass}
                value={fields['17T']?.indicator ?? ''}
                onChange={(e) =>
                  setField('17T', e.target.value ? { indicator: e.target.value } : undefined)
                }
              >
                <option value="">{t.common.unspecified}</option>
                <option value="Y">Y (Yes)</option>
                <option value="N">N (No)</option>
              </select>
            </FieldWrapper>

            <FieldWrapper tag="17U" label="Split Settlement">
              <select
                className={selectClass}
                value={fields['17U']?.indicator ?? ''}
                onChange={(e) => toggleSplitIndicator(e.target.value)}
              >
                <option value="">{t.common.unspecified}</option>
                <option value="Y">{pick('Y (Seq D 활성)', 'Y (Enable Seq D)', 'Y（启用 Seq D）', 'Y (bật Seq D)')}</option>
                <option value="N">N (No)</option>
              </select>
            </FieldWrapper>

            <FieldWrapper tag="17I" label="PvP Settlement">
              <select
                className={selectClass}
                value={fields['17I']?.indicator ?? ''}
                onChange={(e) =>
                  setField('17I', e.target.value ? { indicator: e.target.value } : undefined)
                }
              >
                <option value="">{t.common.unspecified}</option>
                <option value="Y">Y (Yes)</option>
                <option value="N">N (No)</option>
              </select>
            </FieldWrapper>

            <FieldWrapper tag="17F" label="Non-Deliverable" hint="(NDF)">
              <select
                className={selectClass}
                value={fields['17F']?.indicator ?? ''}
                onChange={(e) =>
                  setField('17F', e.target.value ? { indicator: e.target.value } : undefined)
                }
              >
                <option value="">{t.common.unspecified}</option>
                <option value="Y">{pick('Y (NDF 필드 표시)', 'Y (Show NDF fields)', 'Y（显示 NDF 字段）', 'Y (hiển thị trường NDF)')}</option>
                <option value="N">N (No)</option>
              </select>
            </FieldWrapper>
          </div>

          {/* Conditional NDF Block */}
          {isNdf && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 dark:border-indigo-500/30 dark:bg-indigo-950/20">
              <div className="mb-3 text-sm font-bold text-indigo-700 dark:text-indigo-300">
                {pick(
                  'NDF (Non-Deliverable Forward) 세부 항목',
                  'NDF (Non-Deliverable Forward) Details',
                  'NDF（无本金交割远期）明细项目',
                  'Chi tiết NDF (Non-Deliverable Forward)',
                )}
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <FieldWrapper tag="17O" label="NDF Open Indicator">
                  <select
                    className={selectClass}
                    value={fields['17O']?.indicator ?? ''}
                    onChange={(e) =>
                      setField('17O', e.target.value ? { indicator: e.target.value } : undefined)
                    }
                  >
                    <option value="">{t.common.unspecified}</option>
                    <option value="Y">Y — Opening</option>
                    <option value="N">N — Fixing/Valuation</option>
                  </select>
                </FieldWrapper>

                <FieldWrapper tag="32E" label="Settlement Currency" hint="3!a">
                  <input
                    className={inputClass}
                    value={fields['32E']?.currency ?? ''}
                    onChange={(e) =>
                      setField(
                        '32E',
                        e.target.value
                          ? { currency: e.target.value.toUpperCase().slice(0, 3) }
                          : undefined,
                      )
                    }
                    placeholder="USD"
                    maxLength={3}
                  />
                </FieldWrapper>

                <FieldWrapper tag="30U" label="Valuation Date">
                  <input
                    type="date"
                    className={inputClass}
                    value={fields['30U']?.valuation_date ?? ''}
                    onChange={(e) =>
                      setField(
                        '30U',
                        e.target.value ? { valuation_date: e.target.value } : undefined,
                      )
                    }
                  />
                </FieldWrapper>

                <FieldWrapper
                  tag="14S"
                  label="Settlement Rate Source"
                  hint={pick('예: EMT00', 'e.g. EMT00', '例如 EMT00', 'vd. EMT00')}
                >
                  <input
                    className={inputClass}
                    value={fields['14S']?.[0]?.rate_source ?? ''}
                    onChange={(e) =>
                      setField(
                        '14S',
                        e.target.value ? [{ rate_source: e.target.value.toUpperCase() }] : undefined,
                      )
                    }
                    placeholder="EMT00"
                  />
                </FieldWrapper>

                <FieldWrapper
                  tag="21A"
                  label="Ref. to Opening Confirm"
                  hint={pick('Fixing 시 사용', 'Used for Fixing', '定价(Fixing)时使用', 'Dùng khi định giá (Fixing)')}
                >
                  <input
                    className={inputClass}
                    value={fields['21A']?.reference ?? ''}
                    onChange={(e) =>
                      setField('21A', e.target.value ? { reference: e.target.value } : undefined)
                    }
                    placeholder="Opening MT300 Ref"
                    maxLength={16}
                  />
                </FieldWrapper>
              </div>
            </div>
          )}
        </div>
      </SectionCard>

      {/* Sequence B: Transaction Details */}
      <SectionCard
        title="Sequence B — Transaction Details"
        subtitle={pick(
          '거래일, 결제일, 환율 및 매입(B1)/매도(B2) 통화·결제기관 정보',
          'Trade/value dates, exchange rate, and bought (B1) / sold (B2) amounts & agents',
          '成交日、起息日、汇率及买入(B1)/卖出(B2)币种·清算机构信息',
          'Ngày giao dịch/giá trị, tỷ giá và số tiền & đại lý mua (B1)/bán (B2)',
        )}
        badge={t.common.required}
        defaultOpen={true}
      >
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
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

            <FieldWrapper tag="36" label="Exchange Rate" required hint="decimal">
              <input
                type="number"
                step="any"
                className={inputClass}
                value={fields['36']?.rate ?? ''}
                onChange={(e) =>
                  setField('36', { rate: e.target.value === '' ? 0 : Number(e.target.value) })
                }
                placeholder="1.1085"
              />
            </FieldWrapper>
          </div>

          {/* B1 Bought & B2 Sold */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* B1 Bought */}
            <div className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 dark:border-emerald-500/25 dark:bg-emerald-950/15">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold tracking-wide text-emerald-800 uppercase dark:text-emerald-300">
                  Subsequence B1 — Amount Bought
                </h4>
                <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400/80">:32B:</span>
              </div>

              <div className="grid grid-cols-[minmax(8.25rem,1fr)_minmax(0,2fr)] gap-2.5">
                <FieldWrapper tag="32B" label="Currency" required>
                  <input
                    className={inputClass}
                    value={b1['32B']?.currency ?? ''}
                    onChange={(e) =>
                      setField('b1', {
                        ...b1,
                        '32B': {
                          ...(b1['32B'] ?? {}),
                          currency: e.target.value.toUpperCase().slice(0, 3),
                        },
                      })
                    }
                    placeholder="EUR"
                    maxLength={3}
                  />
                </FieldWrapper>
                <FieldWrapper tag="32B" label="Amount Bought" required>
                  <input
                    type="number"
                    step="any"
                    className={inputClass}
                    value={b1['32B']?.amount ?? ''}
                    onChange={(e) =>
                      setField('b1', {
                        ...b1,
                        '32B': {
                          ...(b1['32B'] ?? {}),
                          amount: e.target.value === '' ? 0 : Number(e.target.value),
                        },
                      })
                    }
                    placeholder="1000000"
                  />
                </FieldWrapper>
              </div>

              <PartyFieldInput
                baseTag="57"
                label="Receiving Agent"
                options={['A', 'J']}
                required
                container={b1}
                onChangeContainer={(next) => setField('b1', next)}
              />

              <PartyFieldInput
                baseTag="53"
                label="Delivery Agent"
                options={['A', 'J']}
                container={b1}
                onChangeContainer={(next) => setField('b1', next)}
              />

              <PartyFieldInput
                baseTag="56"
                label="Intermediary"
                options={['A', 'J']}
                container={b1}
                onChangeContainer={(next) => setField('b1', next)}
              />
            </div>

            {/* B2 Sold */}
            <div className="space-y-4 rounded-xl border border-sky-200 bg-sky-50/50 p-4 dark:border-sky-500/25 dark:bg-sky-950/15">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold tracking-wide text-sky-800 uppercase dark:text-sky-300">
                  Subsequence B2 — Amount Sold
                </h4>
                <span className="font-mono text-xs font-semibold text-sky-700 dark:text-sky-400/80">:33B:</span>
              </div>

              <div className="grid grid-cols-[minmax(8.25rem,1fr)_minmax(0,2fr)] gap-2.5">
                <FieldWrapper tag="33B" label="Currency" required>
                  <input
                    className={inputClass}
                    value={b2['33B']?.currency ?? ''}
                    onChange={(e) =>
                      setField('b2', {
                        ...b2,
                        '33B': {
                          ...(b2['33B'] ?? {}),
                          currency: e.target.value.toUpperCase().slice(0, 3),
                        },
                      })
                    }
                    placeholder="USD"
                    maxLength={3}
                  />
                </FieldWrapper>
                <FieldWrapper tag="33B" label="Amount Sold" required>
                  <input
                    type="number"
                    step="any"
                    className={inputClass}
                    value={b2['33B']?.amount ?? ''}
                    onChange={(e) =>
                      setField('b2', {
                        ...b2,
                        '33B': {
                          ...(b2['33B'] ?? {}),
                          amount: e.target.value === '' ? 0 : Number(e.target.value),
                        },
                      })
                    }
                    placeholder="1108500"
                  />
                </FieldWrapper>
              </div>

              <PartyFieldInput
                baseTag="57"
                label="Receiving Agent"
                options={['A', 'J']}
                required
                container={b2}
                onChangeContainer={(next) => setField('b2', next)}
              />

              <PartyFieldInput
                baseTag="53"
                label="Delivery Agent"
                options={['A', 'J']}
                container={b2}
                onChangeContainer={(next) => setField('b2', next)}
              />

              <PartyFieldInput
                baseTag="58"
                label="Beneficiary Institution"
                options={['A', 'J']}
                container={b2}
                onChangeContainer={(next) => setField('b2', next)}
              />
            </div>
          </div>
        </div>
      </SectionCard>

      {/* Sequence C: Optional General Information */}
      <SectionCard
        title="Sequence C — Optional General Information"
        subtitle={pick(
          '브로커 정보, 거래 방식(24D), 수수료(71F), Sender to Receiver(72)',
          'Broker info, dealing method (24D), commission (71F) & sender to receiver info (72)',
          '经纪商信息、交易方式(24D)、佣金(71F)、银行间信息(72)',
          'Thông tin môi giới, phương thức giao dịch (24D), hoa hồng (71F) & thông tin gửi-nhận (72)',
        )}
        badge={t.common.optional}
        enabled={Boolean(seqC)}
        onToggle={toggleSeqC}
        defaultOpen={Boolean(seqC)}
      >
        {seqC && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <FieldWrapper tag="24D" label="Dealing Method">
                <div className="grid grid-cols-2 gap-2">
                  <select
                    className={selectClass}
                    value={seqC['24D']?.method ?? ''}
                    onChange={(e) => {
                      const next = { ...seqC };
                      if (!e.target.value) delete next['24D'];
                      else next['24D'] = { ...(seqC['24D'] ?? {}), method: e.target.value };
                      setField('sequence_c', next);
                    }}
                  >
                    <option value="">{t.common.unspecified}</option>
                    <option value="BROK">BROK — Broker</option>
                    <option value="ELEC">ELEC — Electronic</option>
                    <option value="PHON">PHON — Phone</option>
                    <option value="TELX">TELX — Telex</option>
                    <option value="MAIL">MAIL — Mail</option>
                  </select>
                  <input
                    className={inputClass}
                    value={seqC['24D']?.additional_information ?? ''}
                    onChange={(e) => {
                      if (!seqC['24D']?.method) return;
                      const next24 = { ...seqC['24D'] };
                      if (e.target.value) next24.additional_information = e.target.value;
                      else delete next24.additional_information;
                      setField('sequence_c', { ...seqC, '24D': next24 });
                    }}
                    placeholder={pick(
                      '부가 정보 (예: VOICE)',
                      'Additional info (e.g. VOICE)',
                      '附加信息（如 VOICE）',
                      'Thông tin bổ sung (vd. VOICE)',
                    )}
                  />
                </div>
              </FieldWrapper>

              <FieldWrapper tag="71F" label="Broker's Commission">
                <div className="grid grid-cols-3 gap-2">
                  <input
                    className={inputClass}
                    value={seqC['71F']?.currency ?? ''}
                    onChange={(e) => {
                      const ccy = e.target.value.toUpperCase().slice(0, 3);
                      const next = { ...seqC };
                      if (!ccy) delete next['71F'];
                      else next['71F'] = { currency: ccy, amount: seqC['71F']?.amount ?? 0 };
                      setField('sequence_c', next);
                    }}
                    placeholder="USD"
                    maxLength={3}
                  />
                  <input
                    type="number"
                    step="any"
                    className={`${inputClass} col-span-2`}
                    value={seqC['71F']?.amount ?? ''}
                    onChange={(e) => {
                      const amt = e.target.value === '' ? 0 : Number(e.target.value);
                      setField('sequence_c', {
                        ...seqC,
                        '71F': { currency: seqC['71F']?.currency || 'USD', amount: amt },
                      });
                    }}
                    placeholder="Commission Amount"
                  />
                </div>
              </FieldWrapper>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <PartyFieldInput
                baseTag="88"
                label="Broker Identification"
                options={['A', 'D', 'J']}
                container={seqC}
                onChangeContainer={(next) => setField('sequence_c', next)}
              />

              <FieldWrapper tag="26H" label="Counterparty's Reference">
                <input
                  className={inputClass}
                  value={seqC['26H']?.reference ?? ''}
                  onChange={(e) => {
                    const next = { ...seqC };
                    if (e.target.value) next['26H'] = { reference: e.target.value.slice(0, 16) };
                    else delete next['26H'];
                    setField('sequence_c', next);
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
            </div>

            <FieldWrapper
              tag="72"
              label="Sender to Receiver Information"
              hint={pick('최대 6줄', 'Max 6 lines', '最多 6 行', 'Tối đa 6 dòng')}
            >
              <textarea
                className={`${inputClass} min-h-[84px] text-sm`}
                value={Array.isArray(seqC['72']?.information) ? seqC['72'].information.join('\n') : ''}
                onChange={(e) => {
                  const next = { ...seqC };
                  const raw = e.target.value;
                  if (raw.trim()) {
                    next['72'] = { information: raw.split('\n').slice(0, 6) };
                  } else {
                    delete next['72'];
                  }
                  setField('sequence_c', next);
                }}
                placeholder="/REC/ADDITIONAL INFO"
              />
            </FieldWrapper>
          </div>
        )}
      </SectionCard>

      {/* Sequence D: Split Settlement */}
      <SectionCard
        title="Sequence D — Split Settlement Details"
        subtitle={pick(
          `분할 결제 내역 (${isSplit ? '17U=Y 활성' : '17U=Y 필요'}, 16A 건수 자동 동기화)`,
          `Split settlement entries (${isSplit ? '17U=Y active' : 'requires 17U=Y'}, :16A: count auto-synced)`,
          `分拆交割明细（${isSplit ? '17U=Y 已启用' : '需 17U=Y'}，16A 数量自动同步）`,
          `Chi tiết thanh toán tách phần (${isSplit ? '17U=Y đang bật' : 'cần 17U=Y'}, số lượng :16A: tự đồng bộ)`,
        )}
        badge={t.common.optional}
        enabled={Boolean(seqD)}
        onToggle={toggleSeqD}
        defaultOpen={Boolean(seqD)}
      >
        {seqD && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-600 dark:text-slate-400">
                {pick('총 정산 건수', 'Total settlements', '分拆交割总笔数', 'Tổng số lần thanh toán')} (
                <code className="font-semibold text-indigo-700 dark:text-indigo-300">:16A:</code>):{' '}
                <strong className="text-slate-900 dark:text-slate-100">
                  {t.common.countItems(seqD.settlements?.length ?? 0)}
                </strong>
              </span>
              <button
                type="button"
                onClick={() =>
                  updateSettlements([
                    ...(seqD.settlements ?? []),
                    {
                      '17A': { indicator: 'N' },
                      '32B': { currency: b2['33B']?.currency ?? 'USD', amount: 0 },
                      '57A': { bic: '' },
                    },
                  ])
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-transparent dark:bg-slate-800 dark:text-indigo-300 dark:hover:bg-slate-700"
              >
                <Plus className="h-4 w-4" />
                {pick('정산 항목 추가', 'Add Settlement', '添加交割条目', 'Thêm mục thanh toán')}
              </button>
            </div>

            {(seqD.settlements ?? []).map((item: any, idx: number) => (
              <div
                key={idx}
                className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
                    Split Settlement #{idx + 1}
                  </span>
                  {(seqD.settlements?.length ?? 0) > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        updateSettlements(
                          seqD.settlements.filter((_: any, i: number) => i !== idx),
                        )
                      }
                      className="inline-flex items-center gap-1 text-sm font-medium text-rose-600 hover:text-rose-500 dark:text-rose-400 dark:hover:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                      {t.common.delete}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <FieldWrapper tag="17A" label="Buy (Y) / Sell (N)" required>
                    <select
                      className={selectClass}
                      value={item['17A']?.indicator ?? 'N'}
                      onChange={(e) => {
                        const list = [...seqD.settlements];
                        list[idx] = { ...item, '17A': { indicator: e.target.value } };
                        updateSettlements(list);
                      }}
                    >
                      <option value="Y">Y — Buy</option>
                      <option value="N">N — Sell</option>
                    </select>
                  </FieldWrapper>

                  <FieldWrapper tag="32B" label="Currency" required>
                    <input
                      className={inputClass}
                      value={item['32B']?.currency ?? ''}
                      onChange={(e) => {
                        const list = [...seqD.settlements];
                        list[idx] = {
                          ...item,
                          '32B': {
                            ...(item['32B'] ?? {}),
                            currency: e.target.value.toUpperCase().slice(0, 3),
                          },
                        };
                        updateSettlements(list);
                      }}
                      maxLength={3}
                    />
                  </FieldWrapper>

                  <FieldWrapper tag="32B" label="Amount" required>
                    <input
                      type="number"
                      step="any"
                      className={inputClass}
                      value={item['32B']?.amount ?? ''}
                      onChange={(e) => {
                        const list = [...seqD.settlements];
                        list[idx] = {
                          ...item,
                          '32B': {
                            ...(item['32B'] ?? {}),
                            amount: e.target.value === '' ? 0 : Number(e.target.value),
                          },
                        };
                        updateSettlements(list);
                      }}
                    />
                  </FieldWrapper>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <PartyFieldInput
                    baseTag="53"
                    label="Delivery Agent"
                    options={['A', 'D', 'J']}
                    container={item}
                    onChangeContainer={(nextItem) => {
                      const list = [...seqD.settlements];
                      list[idx] = nextItem;
                      updateSettlements(list);
                    }}
                  />
                  <PartyFieldInput
                    baseTag="57"
                    label="Receiving Agent"
                    options={['A', 'D', 'J']}
                    required
                    container={item}
                    onChangeContainer={(nextItem) => {
                      const list = [...seqD.settlements];
                      list[idx] = nextItem;
                      updateSettlements(list);
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* Sequence F: Post-Trade Events */}
      <SectionCard
        title="Sequence F — Post-Trade Events"
        subtitle={pick(
          '거래 후 이벤트(Novation, Exercise 등) 정보',
          'Post-trade event details (Novation, Exercise, etc.)',
          '交易后事件（Novation、Exercise 等）信息',
          'Chi tiết sự kiện sau giao dịch (Novation, Exercise, v.v.)',
        )}
        badge={t.common.optional}
        enabled={Boolean(seqF)}
        onToggle={toggleSeqF}
        defaultOpen={false}
      >
        {seqF && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <FieldWrapper tag="21H" label="Event Type" required>
              <input
                className={inputClass}
                value={seqF['21H']?.event_type ?? ''}
                onChange={(e) =>
                  setField('sequence_f', {
                    ...seqF,
                    '21H': {
                      ...(seqF['21H'] ?? {}),
                      event_type: e.target.value.toUpperCase().slice(0, 4),
                    },
                  })
                }
                placeholder="NOVA"
                maxLength={4}
              />
            </FieldWrapper>
            <FieldWrapper tag="21H" label="Event Reference" required>
              <input
                className={inputClass}
                value={seqF['21H']?.reference ?? ''}
                onChange={(e) =>
                  setField('sequence_f', {
                    ...seqF,
                    '21H': { ...(seqF['21H'] ?? {}), reference: e.target.value.slice(0, 16) },
                  })
                }
                placeholder="EVENTREF001"
                maxLength={16}
              />
            </FieldWrapper>
            <FieldWrapper tag="30F" label="P&L Settlement Date">
              <input
                type="date"
                className={inputClass}
                value={seqF['30F']?.date ?? ''}
                onChange={(e) => {
                  const next = { ...seqF };
                  if (e.target.value) next['30F'] = { date: e.target.value };
                  else delete next['30F'];
                  setField('sequence_f', next);
                }}
              />
            </FieldWrapper>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
