import { Plus, Trash2 } from 'lucide-react';
import {
  BeneficiaryCustomerInput,
  OrderingCustomerInput,
} from '../../components/swift/CustomerPartyInput';
import {
  FieldWrapper,
  inputClass,
  SectionCard,
  selectClass,
} from '../../components/swift/FormPrimitives';
import { PartyFieldInput } from '../../components/swift/PartyFieldInput';
import { useI18n } from '../../i18n/I18nContext';

interface Mt202FormProps {
  fields: Record<string, any>;
  onChangeFields: (next: Record<string, any>) => void;
}

export function Mt202Form({ fields, onChangeFields }: Mt202FormProps) {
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

  const f32A = fields['32A'] ?? {
    value_date: new Date().toISOString().slice(0, 10),
    currency: 'USD',
    amount: 0,
  };
  const f13C: any[] = Array.isArray(fields['13C']) ? fields['13C'] : [];
  const seqB = fields['#'];

  const updateSeqB = (nextSeqB: Record<string, any>) => {
    setField('#', nextSeqB);
  };

  const setSeqBField = (key: string, value: any) => {
    const next = { ...(seqB ?? {}) };
    if (value === undefined || value === null || value === '') {
      delete next[key];
    } else {
      next[key] = value;
    }
    updateSeqB(next);
  };

  const toggleSeqB = (enabled: boolean) => {
    if (enabled) {
      setField('#', {
        '50K': {
          name_and_address: ['ORDERING CUSTOMER CORP', 'FRANKFURT', 'DE'],
        },
        '59': {
          name_and_address: ['BENEFICIARY CUSTOMER INC', 'NEW YORK', 'US'],
        },
        '33B': {
          currency: f32A.currency ?? 'USD',
          amount: f32A.amount ?? 0,
        },
      });
    } else {
      setField('#', undefined);
    }
  };

  const hasOptionalSeqA = Boolean(
    f13C.length > 0 ||
      fields['52A'] ||
      fields['52D'] ||
      fields['53A'] ||
      fields['53B'] ||
      fields['53D'] ||
      fields['54A'] ||
      fields['54B'] ||
      fields['54D'] ||
      fields['56A'] ||
      fields['56C'] ||
      fields['56D'] ||
      fields['57A'] ||
      fields['57B'] ||
      fields['57C'] ||
      fields['57D'] ||
      fields['72'],
  );

  return (
    <div className="space-y-4">
      {/* Section 1: Sequence A Core Fields */}
      <SectionCard
        title={pick(
          'Sequence A — 금융기관 자금이체 기본 정보',
          'Sequence A — General FI Transfer Details',
          'Sequence A — 金融机构资金划转基本信息',
          'Sequence A — Thông tin chuyển tiền định chế tài chính',
        )}
        subtitle={pick(
          '거래 참조번호, 관련 참조번호, 결제 금액 및 수취 금융기관(:58a:)',
          'Transaction & related references, settlement amount and beneficiary institution (:58a:)',
          '交易参考号、关联参考号、结算金额及收款金融机构(:58a:)',
          'Mã tham chiếu giao dịch & tham chiếu liên quan, số tiền thanh toán và định chế thụ hưởng (:58a:)',
        )}
        badge={t.common.required}
        defaultOpen={true}
      >
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
            <FieldWrapper tag="20" label="Transaction Reference" required hint="max 16x">
              <input
                className={inputClass}
                value={fields['20']?.reference ?? ''}
                onChange={(e) => setField('20', { reference: e.target.value.slice(0, 16) })}
                placeholder="FI20261210001"
                maxLength={16}
              />
            </FieldWrapper>

            <FieldWrapper tag="21" label="Related Reference" required hint="max 16x">
              <input
                className={inputClass}
                value={fields['21']?.reference ?? ''}
                onChange={(e) => setField('21', { reference: e.target.value.slice(0, 16) })}
                placeholder="REL20261210001"
                maxLength={16}
              />
            </FieldWrapper>

            <FieldWrapper tag="32A" label="Value Date" required hint="YYYY-MM-DD">
              <input
                type="date"
                className={inputClass}
                value={f32A.value_date ?? ''}
                onChange={(e) => setField('32A', { ...f32A, value_date: e.target.value })}
              />
            </FieldWrapper>

            <FieldWrapper tag="32A" label="Currency" required hint="ISO 4217 (3!a)">
              <input
                className={inputClass}
                value={f32A.currency ?? ''}
                onChange={(e) =>
                  setField('32A', {
                    ...f32A,
                    currency: e.target.value.toUpperCase().slice(0, 3),
                  })
                }
                placeholder="USD"
                maxLength={3}
              />
            </FieldWrapper>

            <FieldWrapper tag="32A" label="Amount" required hint="15d">
              <input
                type="number"
                step="any"
                min="0"
                className={inputClass}
                value={f32A.amount ?? 0}
                onChange={(e) => setField('32A', { ...f32A, amount: Number(e.target.value) })}
                placeholder="250000.00"
              />
            </FieldWrapper>
          </div>

          <PartyFieldInput
            baseTag="58"
            label={pick(
              'Beneficiary Institution (수취 금융기관)',
              'Beneficiary Institution',
              '收款金融机构',
              'Định chế thụ hưởng',
            )}
            options={['A', 'D']}
            required
            container={fields}
            onChangeContainer={onChangeFields}
          />
        </div>
      </SectionCard>

      {/* Section 2: Sequence A Routing & Optional Info */}
      <SectionCard
        title={pick(
          'Sequence A — 중계·대응 금융기관 및 추가 정보',
          'Sequence A — Correspondent, Intermediary & Additional Info',
          'Sequence A — 代理行、中间行及附加信息',
          'Sequence A — Đại lý, trung gian & thông tin bổ sung',
        )}
        subtitle={pick(
          '지시기관(:52a:), 예치기관(:53a:/:54a:), 중계/수취은행(:56a:/:57a:), 시간지시(:13C:), 은행간정보(:72:)',
          'Ordering (:52a:), correspondent (:53a:/:54a:), intermediary/account with (:56a:/:57a:), time indication (:13C:) & info (:72:)',
          '指示机构(:52a:)、代理行(:53a:/:54a:)、中间行/账户行(:56a:/:57a:)、时间指示(:13C:)、银行间信息(:72:)',
          'Tổ chức phát lệnh (:52a:), đại lý (:53a:/:54a:), trung gian/ngân hàng giữ tài khoản (:56a:/:57a:), chỉ thị thời gian (:13C:) & thông tin (:72:)',
        )}
        badge={t.common.optional}
        defaultOpen={hasOptionalSeqA}
      >
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <PartyFieldInput
              baseTag="52"
              label={pick(
                'Ordering Institution (지시 금융기관)',
                'Ordering Institution',
                '汇款机构（指令机构）',
                'Tổ chức phát lệnh',
              )}
              options={['A', 'D']}
              container={fields}
              onChangeContainer={onChangeFields}
            />
            <PartyFieldInput
              baseTag="53"
              label="Sender's Correspondent"
              options={['A', 'B', 'D']}
              container={fields}
              onChangeContainer={onChangeFields}
            />
            <PartyFieldInput
              baseTag="54"
              label="Receiver's Correspondent"
              options={['A', 'B', 'D']}
              container={fields}
              onChangeContainer={onChangeFields}
            />
            <PartyFieldInput
              baseTag="56"
              label={pick(
                'Intermediary Institution (중계은행)',
                'Intermediary Institution',
                '中间机构（中间行）',
                'Tổ chức trung gian (ngân hàng trung gian)',
              )}
              options={['A', 'C', 'D']}
              container={fields}
              onChangeContainer={onChangeFields}
            />
            <div className="lg:col-span-2">
              <PartyFieldInput
                baseTag="57"
                label={pick(
                  'Account With Institution (계좌보유기관)',
                  'Account With Institution',
                  '账户行（账户持有机构）',
                  'Ngân hàng giữ tài khoản',
                )}
                options={['A', 'B', 'C', 'D']}
                container={fields}
                onChangeContainer={onChangeFields}
              />
            </div>
          </div>

          {/* :13C: Time Indication */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                {pick(
                  'Time Indication (:13C:, 반복 가능)',
                  'Time Indication (:13C:, repeatable)',
                  '时间指示（:13C:，可重复）',
                  'Chỉ thị thời gian (:13C:, lặp lại được)',
                )}
              </span>
              <button
                type="button"
                onClick={() =>
                  setField('13C', [
                    ...f13C,
                    { code: 'SNDTIME', time: '0900', sign: '+', offset: '0900' },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg border border-dashed border-indigo-300 bg-indigo-50/60 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100/70 dark:border-indigo-500/40 dark:bg-indigo-500/10 dark:text-indigo-300"
              >
                <Plus className="h-3.5 w-3.5" />
                {pick(':13C: 추가', 'Add :13C:', '添加 :13C:', 'Thêm :13C:')}
              </button>
            </div>
            {f13C.map((item, idx) => (
              <div key={idx} className="grid grid-cols-1 gap-2.5 sm:grid-cols-5">
                <input
                  className={inputClass}
                  value={item.code ?? ''}
                  onChange={(e) => {
                    const next = f13C.map((c, i) =>
                      i === idx
                        ? { ...c, code: e.target.value.toUpperCase().slice(0, 8) }
                        : c,
                    );
                    setField('13C', next);
                  }}
                  placeholder="SNDTIME"
                  maxLength={8}
                />
                <input
                  className={inputClass}
                  value={item.time ?? ''}
                  onChange={(e) => {
                    const next = f13C.map((c, i) =>
                      i === idx
                        ? { ...c, time: e.target.value.replace(/\D/g, '').slice(0, 4) }
                        : c,
                    );
                    setField('13C', next);
                  }}
                  placeholder="HHMM"
                  maxLength={4}
                />
                <select
                  className={selectClass}
                  value={item.sign ?? '+'}
                  onChange={(e) => {
                    const next = f13C.map((c, i) =>
                      i === idx ? { ...c, sign: e.target.value } : c,
                    );
                    setField('13C', next);
                  }}
                >
                  <option value="+">+ (UTC+)</option>
                  <option value="-">- (UTC-)</option>
                </select>
                <input
                  className={inputClass}
                  value={item.offset ?? ''}
                  onChange={(e) => {
                    const next = f13C.map((c, i) =>
                      i === idx
                        ? { ...c, offset: e.target.value.replace(/\D/g, '').slice(0, 4) }
                        : c,
                    );
                    setField('13C', next);
                  }}
                  placeholder="HHMM"
                  maxLength={4}
                />
                <button
                  type="button"
                  onClick={() => {
                    const next = f13C.filter((_, i) => i !== idx);
                    setField('13C', next.length > 0 ? next : undefined);
                  }}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-slate-700 dark:bg-slate-900 dark:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t.common.delete}
                </button>
              </div>
            ))}
          </div>

          <FieldWrapper
            tag="72"
            label="Sender to Receiver Information"
            hint={pick(
              '선택 · 최대 6줄 × 35자',
              'Optional · max 6 lines × 35 chars',
              '选填 · 最多 6 行 × 35 字符',
              'Tùy chọn · tối đa 6 dòng × 35 ký tự',
            )}
          >
            <textarea
              rows={3}
              className={inputClass}
              value={
                Array.isArray(fields['72']?.information)
                  ? fields['72'].information.join('\n')
                  : ''
              }
              onChange={(e) => {
                const raw = e.target.value;
                if (!raw.trim()) setField('72', undefined);
                else
                  setField('72', {
                    information: raw.split('\n').slice(0, 6).map((l) => l.slice(0, 35)),
                  });
              }}
              placeholder={'/ACC/INTERBANK SETTLEMENT\n/INS/PRIORITY'}
            />
          </FieldWrapper>
        </div>
      </SectionCard>

      {/* Section 3: Sequence B — MT202 COV */}
      <SectionCard
        title="Sequence B — MT202 COV (Underlying Customer Credit Transfer)"
        subtitle={pick(
          '커버 결제(MT202 COV) 시 원고객 송금 내역(:50a:, :59a:, :33B:, :70:, :72:)',
          'Underlying customer transfer details for cover payments (:50a:, :59a:, :33B:, :70:, :72:)',
          '头寸覆盖支付 (MT202 COV) 时的底层客户汇款明细 (:50a:、:59a:、:33B:、:70:、:72:)',
          'Chi tiết chuyển tiền khách hàng gốc cho thanh toán cover (:50a:, :59a:, :33B:, :70:, :72:)',
        )}
        badge={pick('MT202 COV · 선택', 'MT202 COV · Optional', 'MT202 COV · 选填', 'MT202 COV · Tùy chọn')}
        enabled={Boolean(seqB)}
        onToggle={toggleSeqB}
        defaultOpen={Boolean(seqB)}
      >
        {seqB && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <OrderingCustomerInput
                container={seqB}
                onChangeContainer={updateSeqB}
              />
              <BeneficiaryCustomerInput
                container={seqB}
                onChangeContainer={updateSeqB}
              />
              <PartyFieldInput
                baseTag="52"
                label="Underlying Ordering Institution"
                options={['A', 'D']}
                container={seqB}
                onChangeContainer={updateSeqB}
              />
              <PartyFieldInput
                baseTag="56"
                label="Underlying Intermediary"
                options={['A', 'C', 'D']}
                container={seqB}
                onChangeContainer={updateSeqB}
              />
              <div className="lg:col-span-2">
                <PartyFieldInput
                  baseTag="57"
                  label="Underlying Account With Institution"
                  options={['A', 'B', 'C', 'D']}
                  container={seqB}
                  onChangeContainer={updateSeqB}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <FieldWrapper tag="33B" label="Instructed Currency" hint={t.common.optionalWithHint('3!a')}>
                <input
                  className={inputClass}
                  value={seqB['33B']?.currency ?? ''}
                  onChange={(e) => {
                    const currency = e.target.value.toUpperCase().slice(0, 3);
                    if (!currency && !seqB['33B']?.amount) setSeqBField('33B', undefined);
                    else setSeqBField('33B', { currency, amount: seqB['33B']?.amount ?? 0 });
                  }}
                  placeholder="USD"
                  maxLength={3}
                />
              </FieldWrapper>

              <FieldWrapper tag="33B" label="Instructed Amount" hint={t.common.optionalWithHint('15d')}>
                <input
                  type="number"
                  step="any"
                  min="0"
                  className={inputClass}
                  value={seqB['33B']?.amount ?? ''}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === '' && !seqB['33B']?.currency) setSeqBField('33B', undefined);
                    else
                      setSeqBField('33B', {
                        currency: seqB['33B']?.currency ?? f32A.currency ?? 'USD',
                        amount: Number(raw || 0),
                      });
                  }}
                  placeholder="250000.00"
                />
              </FieldWrapper>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <FieldWrapper
                tag="70"
                label="Remittance Information"
                hint={pick(
                  '선택 · 최대 4줄 × 35자',
                  'Optional · max 4 lines × 35 chars',
                  '选填 · 最多 4 行 × 35 字符',
                  'Tùy chọn · tối đa 4 dòng × 35 ký tự',
                )}
              >
                <textarea
                  rows={3}
                  className={inputClass}
                  value={
                    Array.isArray(seqB['70']?.narrative)
                      ? seqB['70'].narrative.join('\n')
                      : ''
                  }
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (!raw.trim()) setSeqBField('70', undefined);
                    else
                      setSeqBField('70', {
                        narrative: raw.split('\n').slice(0, 4).map((l) => l.slice(0, 35)),
                      });
                  }}
                  placeholder={'/PURP/GDDS\nSEE UNDERLYING MT103'}
                />
              </FieldWrapper>

              <FieldWrapper
                tag="72"
                label="Sender to Receiver Info"
                hint={pick(
                  '선택 · 최대 6줄 × 35자',
                  'Optional · max 6 lines × 35 chars',
                  '选填 · 最多 6 行 × 35 字符',
                  'Tùy chọn · tối đa 6 dòng × 35 ký tự',
                )}
              >
                <textarea
                  rows={3}
                  className={inputClass}
                  value={
                    Array.isArray(seqB['72']?.information)
                      ? seqB['72'].information.join('\n')
                      : ''
                  }
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (!raw.trim()) setSeqBField('72', undefined);
                    else
                      setSeqBField('72', {
                        information: raw.split('\n').slice(0, 6).map((l) => l.slice(0, 35)),
                      });
                  }}
                  placeholder="/ACC/TRANSPARENCY DATA"
                />
              </FieldWrapper>
            </div>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
