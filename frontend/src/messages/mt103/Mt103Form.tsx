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

interface Mt103FormProps {
  fields: Record<string, any>;
  onChangeFields: (next: Record<string, any>) => void;
}

const BANK_OP_CODES = ['CRED', 'CRTS', 'SPAY', 'SPRI', 'SSTD'];
const INSTRUCTION_CODE_PRESETS = [
  'CHQB',
  'CORT',
  'HOLD',
  'INTC',
  'PHOB',
  'PHOI',
  'PHON',
  'REPA',
  'SDVA',
  'TELB',
  'TELE',
  'TELI',
];

export function Mt103Form({ fields, onChangeFields }: Mt103FormProps) {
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
  const f33B = fields['33B'];
  const f71G = fields['71G'];
  const f13C: any[] = Array.isArray(fields['13C']) ? fields['13C'] : [];
  const f23E: any[] = Array.isArray(fields['23E']) ? fields['23E'] : [];
  const f71F: any[] = Array.isArray(fields['71F']) ? fields['71F'] : [];

  const hasRouting = Boolean(
    fields['51A'] ||
      fields['52A'] ||
      fields['52D'] ||
      fields['53A'] ||
      fields['53B'] ||
      fields['53D'] ||
      fields['54A'] ||
      fields['54B'] ||
      fields['54D'] ||
      fields['55A'] ||
      fields['55B'] ||
      fields['55D'] ||
      fields['56A'] ||
      fields['56C'] ||
      fields['56D'] ||
      fields['57A'] ||
      fields['57B'] ||
      fields['57C'] ||
      fields['57D'],
  );

  const hasFxOrCharges = Boolean(f33B || fields['36'] || f71F.length > 0 || f71G);
  const hasInstructions = Boolean(
    f13C.length > 0 ||
      f23E.length > 0 ||
      fields['26T'] ||
      fields['70'] ||
      fields['72'] ||
      fields['77B'] ||
      fields['77T'],
  );

  return (
    <div className="space-y-4">
      {/* Section 1: Core Transfer Details */}
      <SectionCard
        title={pick(
          '기본 송금 정보 — Core Payment Details',
          'Core Payment Details',
          '核心汇款信息',
          'Thông tin chuyển tiền cốt lõi',
        )}
        subtitle={pick(
          '송금 참조번호, 은행 처리코드, 결제 금액/통화 및 수수료 부담 방식',
          'Sender reference, bank operation code, settlement amount/currency & charge bearer',
          '汇款参考号、银行操作代码、结算金额/币种及费用承担方式',
          'Mã tham chiếu người chuyển, mã thao tác ngân hàng, số tiền/tiền tệ thanh toán và bên chịu phí',
        )}
        badge={t.common.required}
        defaultOpen={true}
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
          <FieldWrapper tag="20" label="Sender's Reference" required hint="max 16x">
            <input
              className={inputClass}
              value={fields['20']?.reference ?? ''}
              onChange={(e) => setField('20', { reference: e.target.value.slice(0, 16) })}
              placeholder="PAY20261210001"
              maxLength={16}
            />
          </FieldWrapper>

          <FieldWrapper tag="23B" label="Bank Operation Code" required hint="4!c">
            <select
              className={selectClass}
              value={fields['23B']?.instruction_code ?? 'CRED'}
              onChange={(e) => setField('23B', { instruction_code: e.target.value })}
            >
              {BANK_OP_CODES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </FieldWrapper>

          <FieldWrapper tag="71A" label="Details of Charges" required hint="SHA / OUR / BEN">
            <select
              className={selectClass}
              value={fields['71A']?.code ?? 'SHA'}
              onChange={(e) => setField('71A', { code: e.target.value })}
            >
              <option value="SHA">
                {pick('SHA — Shared (수수료 분담)', 'SHA — Shared', 'SHA — 共同分担（费用分摊）', 'SHA — Chia sẻ (cùng chịu phí)')}
              </option>
              <option value="OUR">
                {pick(
                  'OUR — Ordering Customer (송금인 부담)',
                  'OUR — Ordering Customer',
                  'OUR — 汇款人承担（付款方负担费用）',
                  'OUR — Người chuyển tiền chịu phí',
                )}
              </option>
              <option value="BEN">
                {pick(
                  'BEN — Beneficiary (수취인 부담)',
                  'BEN — Beneficiary',
                  'BEN — 收款人承担（收款方负担费用）',
                  'BEN — Người thụ hưởng chịu phí',
                )}
              </option>
            </select>
          </FieldWrapper>

          <FieldWrapper tag="32A" label="Value Date" required hint="YYYY-MM-DD">
            <input
              type="date"
              className={inputClass}
              value={f32A.value_date ?? ''}
              onChange={(e) => setField('32A', { ...f32A, value_date: e.target.value })}
            />
          </FieldWrapper>

          <FieldWrapper tag="32A" label="Settlement Currency" required hint="ISO 4217 (3!a)">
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

          <FieldWrapper tag="32A" label="Interbank Settled Amount" required hint="15d">
            <input
              type="number"
              step="any"
              min="0"
              className={inputClass}
              value={f32A.amount ?? 0}
              onChange={(e) => setField('32A', { ...f32A, amount: Number(e.target.value) })}
              placeholder="10000.00"
            />
          </FieldWrapper>
        </div>
      </SectionCard>

      {/* Section 2: Ordering & Beneficiary Customers */}
      <SectionCard
        title={pick(
          '송금인 및 수취인 — Ordering & Beneficiary Customer',
          'Ordering & Beneficiary Customer',
          '汇款人与收款人',
          'Người chuyển tiền và người thụ hưởng',
        )}
        subtitle={pick(
          '송금 의뢰 고객(:50a:) 및 최종 수취 고객(:59a:)',
          'Ordering customer (:50a:) and final beneficiary (:59a:)',
          '汇款客户（:50a:）及最终收款客户（:59a:）',
          'Khách hàng chuyển tiền (:50a:) và người thụ hưởng cuối cùng (:59a:)',
        )}
        badge={t.common.required}
        defaultOpen={true}
      >
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <OrderingCustomerInput
            required
            container={fields}
            onChangeContainer={onChangeFields}
          />
          <BeneficiaryCustomerInput
            required
            container={fields}
            onChangeContainer={onChangeFields}
          />
        </div>
      </SectionCard>

      {/* Section 3: Financial Institution Routing */}
      <SectionCard
        title={pick(
          '금융기관 라우팅 — Correspondent & Intermediary Banks',
          'Correspondent & Intermediary Banks',
          '金融机构路由（代理行与中间行）',
          'Định tuyến định chế tài chính (ngân hàng đại lý & trung gian)',
        )}
        subtitle={pick(
          '지시기관(:51A:), 송금은행(:52a:), 예치은행(:53a:/:54a:/:55a:), 중계은행(:56a:), 수취은행(:57a:)',
          'Sending (:51A:), ordering (:52a:), correspondent (:53a:/:54a:/:55a:), intermediary (:56a:) & account with (:57a:) institutions',
          '指示机构(:51A:)、汇款行(:52a:)、代理行(:53a:/:54a:/:55a:)、中间行(:56a:)、收款行(:57a:)',
          'Tổ chức chỉ thị (:51A:), ngân hàng chuyển (:52a:), ngân hàng đại lý (:53a:/:54a:/:55a:), trung gian (:56a:), ngân hàng nhận (:57a:)',
        )}
        badge={t.common.optional}
        defaultOpen={hasRouting}
      >
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <FieldWrapper tag="51A" label="Sending Institution" hint={t.common.optionalWithHint('BIC')}>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                className={inputClass}
                value={fields['51A']?.bic ?? ''}
                onChange={(e) => {
                  const bic = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11);
                  if (!bic && !fields['51A']?.party_identifier) {
                    setField('51A', undefined);
                  } else {
                    setField('51A', { ...(fields['51A'] ?? {}), bic });
                  }
                }}
                placeholder="BIC (8 or 11 chars)"
                maxLength={11}
              />
              <input
                className={inputClass}
                value={fields['51A']?.party_identifier ?? ''}
                onChange={(e) => {
                  const party_identifier = e.target.value.slice(0, 34);
                  const currentBic = fields['51A']?.bic ?? '';
                  if (!party_identifier && !currentBic) {
                    setField('51A', undefined);
                  } else {
                    const nextVal: Record<string, any> = { bic: currentBic };
                    if (party_identifier) nextVal.party_identifier = party_identifier;
                    setField('51A', nextVal);
                  }
                }}
                placeholder="Optional Party ID"
                maxLength={34}
              />
            </div>
          </FieldWrapper>

          <PartyFieldInput
            baseTag="52"
            label={pick(
              'Ordering Institution (송금은행)',
              'Ordering Institution',
              '汇款机构（指令行）',
              'Tổ chức phát lệnh (ngân hàng chuyển tiền)',
            )}
            options={['A', 'D']}
            container={fields}
            onChangeContainer={onChangeFields}
          />

          <PartyFieldInput
            baseTag="53"
            label={pick(
              "Sender's Correspondent (송금은행 예치점)",
              "Sender's Correspondent",
              '发报方代理行',
              'Ngân hàng đại lý bên gửi',
            )}
            options={['A', 'B', 'D']}
            container={fields}
            onChangeContainer={onChangeFields}
          />

          <PartyFieldInput
            baseTag="54"
            label={pick(
              "Receiver's Correspondent (수신은행 예치점)",
              "Receiver's Correspondent",
              '收报方代理行',
              'Ngân hàng đại lý bên nhận',
            )}
            options={['A', 'B', 'D']}
            container={fields}
            onChangeContainer={onChangeFields}
          />

          <PartyFieldInput
            baseTag="55"
            label="Third Reimbursement Institution"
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
                'Account With Institution (수취은행)',
                'Account With Institution',
                '账户行（收款银行）',
                'Ngân hàng giữ tài khoản (ngân hàng thụ hưởng)',
              )}
              options={['A', 'B', 'C', 'D']}
              container={fields}
              onChangeContainer={onChangeFields}
            />
          </div>
        </div>
      </SectionCard>

      {/* Section 4: Instructed Amount, FX Rate & Charges */}
      <SectionCard
        title={pick(
          '환전 및 수수료 상세 — Instructed Amount, FX Rate & Charges',
          'Instructed Amount, FX Rate & Charges',
          '外汇与费用明细',
          'Chi tiết ngoại hối và phí',
        )}
        subtitle={pick(
          '지시금액(:33B:), 환율(:36:), 송신측/수신측 수수료(:71F:/:71G:)',
          'Instructed amount (:33B:), exchange rate (:36:), sender/receiver charges (:71F:/:71G:)',
          '指示金额(:33B:)、汇率(:36:)、发送方/接收方费用(:71F:/:71G:)',
          'Số tiền chỉ thị (:33B:), tỷ giá (:36:), phí bên gửi/nhận (:71F:/:71G:)',
        )}
        badge={t.common.optional}
        defaultOpen={hasFxOrCharges}
      >
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <FieldWrapper tag="33B" label="Instructed Currency" hint={t.common.optionalWithHint('3!a')}>
              <input
                className={inputClass}
                value={f33B?.currency ?? ''}
                onChange={(e) => {
                  const currency = e.target.value.toUpperCase().slice(0, 3);
                  if (!currency && !f33B?.amount) setField('33B', undefined);
                  else setField('33B', { currency, amount: f33B?.amount ?? 0 });
                }}
                placeholder="EUR"
                maxLength={3}
              />
            </FieldWrapper>

            <FieldWrapper tag="33B" label="Instructed Amount" hint={t.common.optionalWithHint('15d')}>
              <input
                type="number"
                step="any"
                min="0"
                className={inputClass}
                value={f33B?.amount ?? ''}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (raw === '' && !f33B?.currency) setField('33B', undefined);
                  else
                    setField('33B', {
                      currency: f33B?.currency ?? f32A.currency ?? 'USD',
                      amount: Number(raw || 0),
                    });
                }}
                placeholder="10000.00"
              />
            </FieldWrapper>

            <FieldWrapper tag="36" label="Exchange Rate" hint={t.common.optionalWithHint('12d')}>
              <input
                type="number"
                step="any"
                min="0"
                className={inputClass}
                value={fields['36']?.rate ?? ''}
                onChange={(e) => {
                  const raw = e.target.value;
                  setField('36', raw === '' ? undefined : { rate: Number(raw) });
                }}
                placeholder="1.0850"
              />
            </FieldWrapper>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <FieldWrapper tag="71G" label="Receiver's Charges Currency" hint={t.common.optionalWithHint('3!a')}>
              <input
                className={inputClass}
                value={f71G?.currency ?? ''}
                onChange={(e) => {
                  const currency = e.target.value.toUpperCase().slice(0, 3);
                  if (!currency && !f71G?.amount) setField('71G', undefined);
                  else setField('71G', { currency, amount: f71G?.amount ?? 0 });
                }}
                placeholder="USD"
                maxLength={3}
              />
            </FieldWrapper>

            <FieldWrapper tag="71G" label="Receiver's Charges Amount" hint={t.common.optionalWithHint('15d')}>
              <input
                type="number"
                step="any"
                min="0"
                className={inputClass}
                value={f71G?.amount ?? ''}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (raw === '' && !f71G?.currency) setField('71G', undefined);
                  else
                    setField('71G', {
                      currency: f71G?.currency ?? f32A.currency ?? 'USD',
                      amount: Number(raw || 0),
                    });
                }}
                placeholder="25.00"
              />
            </FieldWrapper>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                {pick(
                  "Sender's Charges (:71F:, 반복 가능)",
                  "Sender's Charges (:71F:, repeatable)",
                  '发送方费用（:71F:，可重复）',
                  'Phí bên gửi (:71F:, lặp lại được)',
                )}
              </span>
              <button
                type="button"
                onClick={() =>
                  setField('71F', [
                    ...f71F,
                    { currency: f32A.currency ?? 'USD', amount: 0 },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg border border-dashed border-indigo-300 bg-indigo-50/60 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100/70 dark:border-indigo-500/40 dark:bg-indigo-500/10 dark:text-indigo-300"
              >
                <Plus className="h-3.5 w-3.5" />
                {pick(':71F: 추가', 'Add :71F:', '添加 :71F:', 'Thêm :71F:')}
              </button>
            </div>

            {f71F.map((item, idx) => (
              <div key={idx} className="grid grid-cols-1 gap-3 sm:grid-cols-5">
                <input
                  className={`${inputClass} sm:col-span-2`}
                  value={item.currency ?? ''}
                  onChange={(e) => {
                    const next = f71F.map((c, i) =>
                      i === idx
                        ? { ...c, currency: e.target.value.toUpperCase().slice(0, 3) }
                        : c,
                    );
                    setField('71F', next);
                  }}
                  placeholder="USD"
                  maxLength={3}
                />
                <input
                  type="number"
                  step="any"
                  min="0"
                  className={`${inputClass} sm:col-span-2`}
                  value={item.amount ?? 0}
                  onChange={(e) => {
                    const next = f71F.map((c, i) =>
                      i === idx ? { ...c, amount: Number(e.target.value) } : c,
                    );
                    setField('71F', next);
                  }}
                  placeholder="15.00"
                />
                <button
                  type="button"
                  onClick={() => {
                    const next = f71F.filter((_, i) => i !== idx);
                    setField('71F', next.length > 0 ? next : undefined);
                  }}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-slate-700 dark:bg-slate-900 dark:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t.common.delete}
                </button>
              </div>
            ))}
          </div>
        </div>
      </SectionCard>

      {/* Section 5: Remittance, Instructions & Regulatory */}
      <SectionCard
        title={pick(
          '지시·적요·규제 정보 — Remittance, Instructions & Regulatory',
          'Remittance, Instructions & Regulatory',
          '指示、附言与监管信息',
          'Chỉ thị, diễn giải & báo cáo quản lý',
        )}
        subtitle={pick(
          '시간지시(:13C:), 지시코드(:23E:), 거래유형(:26T:), 송금적요(:70:), 은행간정보(:72:), 규제보고(:77B:/:77T:)',
          'Time indication (:13C:), instruction code (:23E:), transaction type (:26T:), remittance (:70:), bank-to-bank (:72:) & regulatory (:77B:/:77T:)',
          '时间指示(:13C:)、指示代码(:23E:)、交易类型(:26T:)、汇款附言(:70:)、银行间信息(:72:)、监管报告(:77B:/:77T:)',
          'Chỉ thị thời gian (:13C:), mã chỉ thị (:23E:), loại giao dịch (:26T:), diễn giải chuyển tiền (:70:), thông tin liên ngân hàng (:72:), báo cáo quản lý (:77B:/:77T:)',
        )}
        badge={t.common.optional}
        defaultOpen={hasInstructions}
      >
        <div className="space-y-5">
          <datalist id="mt103-23e-codes">
            {INSTRUCTION_CODE_PRESETS.map((code) => (
              <option key={code} value={code} />
            ))}
          </datalist>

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
                  placeholder={pick('HHMM (예: 0930)', 'HHMM (e.g. 0930)', 'HHMM（如 0930）', 'HHMM (ví dụ 0930)')}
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
                  placeholder={pick('HHMM (예: 0900)', 'HHMM (e.g. 0900)', 'HHMM（如 0900）', 'HHMM (ví dụ 0900)')}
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

          {/* :23E: Instruction Code */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                {pick(
                  'Instruction Code (:23E:, 반복 가능)',
                  'Instruction Code (:23E:, repeatable)',
                  '指示代码（:23E:，可重复）',
                  'Mã chỉ thị (:23E:, lặp lại được)',
                )}
              </span>
              <button
                type="button"
                onClick={() =>
                  setField('23E', [...f23E, { instruction_code: 'SDVA' }])
                }
                className="inline-flex items-center gap-1 rounded-lg border border-dashed border-indigo-300 bg-indigo-50/60 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100/70 dark:border-indigo-500/40 dark:bg-indigo-500/10 dark:text-indigo-300"
              >
                <Plus className="h-3.5 w-3.5" />
                {pick(':23E: 추가', 'Add :23E:', '添加 :23E:', 'Thêm :23E:')}
              </button>
            </div>
            {f23E.map((item, idx) => (
              <div key={idx} className="grid grid-cols-1 gap-2.5 sm:grid-cols-5">
                <input
                  list="mt103-23e-codes"
                  className={inputClass}
                  value={item.instruction_code ?? ''}
                  onChange={(e) => {
                    const next = f23E.map((c, i) =>
                      i === idx
                        ? {
                            ...c,
                            instruction_code: e.target.value.toUpperCase().slice(0, 4),
                          }
                        : c,
                    );
                    setField('23E', next);
                  }}
                  placeholder="SDVA"
                  maxLength={4}
                />
                <input
                  className={`${inputClass} sm:col-span-3`}
                  value={item.additional_info ?? ''}
                  onChange={(e) => {
                    const val = e.target.value.slice(0, 35);
                    const next = f23E.map((c, i) => {
                      if (i !== idx) return c;
                      const updated = { ...c };
                      if (val) updated.additional_info = val;
                      else delete updated.additional_info;
                      return updated;
                    });
                    setField('23E', next);
                  }}
                  placeholder="Optional Additional Info (max 35x)"
                  maxLength={35}
                />
                <button
                  type="button"
                  onClick={() => {
                    const next = f23E.filter((_, i) => i !== idx);
                    setField('23E', next.length > 0 ? next : undefined);
                  }}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-slate-700 dark:bg-slate-900 dark:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t.common.delete}
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <FieldWrapper tag="26T" label="Transaction Type Code" hint={t.common.optionalWithHint('3!c')}>
              <input
                className={inputClass}
                value={fields['26T']?.type_code ?? ''}
                onChange={(e) => {
                  const v = e.target.value.toUpperCase().slice(0, 3);
                  setField('26T', v ? { type_code: v } : undefined);
                }}
                placeholder="S01"
                maxLength={3}
              />
            </FieldWrapper>

            <FieldWrapper tag="77T" label="Envelope Contents" hint={t.common.optionalWithHint('max 9000z')}>
              <input
                className={inputClass}
                value={fields['77T']?.envelope_content ?? ''}
                onChange={(e) => {
                  const v = e.target.value;
                  setField('77T', v ? { envelope_content: v } : undefined);
                }}
                placeholder="/REF/ENVELOPE-DATA"
              />
            </FieldWrapper>
          </div>

          <div className="grid grid-cols-1 gap-4 2xl:grid-cols-3">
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
                rows={4}
                className={inputClass}
                value={Array.isArray(fields['70']?.narrative) ? fields['70'].narrative.join('\n') : ''}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (!raw.trim()) setField('70', undefined);
                  else
                    setField('70', {
                      narrative: raw.split('\n').slice(0, 4).map((l) => l.slice(0, 35)),
                    });
                }}
                placeholder={'INVOICE PAYMENT\nREF INV-2026-001'}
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
                rows={4}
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
                placeholder={'/INS/URGENT WIRE\n/ACC/SETTLEMENT'}
              />
            </FieldWrapper>

            <FieldWrapper
              tag="77B"
              label="Regulatory Reporting"
              hint={pick(
                '선택 · 최대 3줄 × 35자',
                'Optional · max 3 lines × 35 chars',
                '选填 · 最多 3 行 × 35 字符',
                'Tùy chọn · tối đa 3 dòng × 35 ký tự',
              )}
            >
              <textarea
                rows={4}
                className={inputClass}
                value={
                  Array.isArray(fields['77B']?.narrative)
                    ? fields['77B'].narrative.join('\n')
                    : ''
                }
                onChange={(e) => {
                  const raw = e.target.value;
                  if (!raw.trim()) setField('77B', undefined);
                  else
                    setField('77B', {
                      narrative: raw.split('\n').slice(0, 3).map((l) => l.slice(0, 35)),
                    });
                }}
                placeholder={'/ORDERRES/DE//FRANKFURT\n/BENEFRES/US//NEW YORK'}
              />
            </FieldWrapper>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
