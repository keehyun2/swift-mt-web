import { Calculator, Plus, Trash2 } from 'lucide-react';
import {
  FieldWrapper,
  inputClass,
  SectionCard,
  selectClass,
} from '../../components/swift/FormPrimitives';
import { useI18n } from '../../i18n/I18nContext';
import { calculateClosingBalance } from '../mt940/defaults';

interface Mt950FormProps {
  fields: Record<string, any>;
  onChangeFields: (next: Record<string, any>) => void;
}

const TX_TYPE_PRESETS = ['NTRF', 'NCHK', 'NINT', 'NCHG', 'NMSC', 'FTRF', 'S103', 'S202'];

function BalanceFields({
  tag,
  value,
  onChange,
}: {
  tag: string;
  value: Record<string, any>;
  onChange: (next: Record<string, any>) => void;
}) {
  const { pick } = useI18n();
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-4">
      <FieldWrapper tag={tag} label="D/C Mark" required hint="C=Credit, D=Debit">
        <select
          className={selectClass}
          value={value.debit_credit_mark ?? 'C'}
          onChange={(e) => onChange({ ...value, debit_credit_mark: e.target.value })}
        >
          <option value="C">{pick('C — Credit (대변/잔액+)', 'C — Credit (+)', 'C — 贷记（余额+）', 'C — Credit (dư +)')}</option>
          <option value="D">{pick('D — Debit (차변/잔액-)', 'D — Debit (-)', 'D — 借记（余额-）', 'D — Debit (dư -)')}</option>
        </select>
      </FieldWrapper>

      <FieldWrapper label="Value Date" required hint="YYYY-MM-DD">
        <input
          type="date"
          className={inputClass}
          value={value.value_date ?? ''}
          onChange={(e) => onChange({ ...value, value_date: e.target.value })}
        />
      </FieldWrapper>

      <FieldWrapper label="Currency" required hint="ISO 4217 (3!a)">
        <input
          className={inputClass}
          value={value.currency ?? ''}
          onChange={(e) =>
            onChange({ ...value, currency: e.target.value.toUpperCase().slice(0, 3) })
          }
          placeholder="USD"
          maxLength={3}
        />
      </FieldWrapper>

      <FieldWrapper label="Amount" required hint="15d">
        <input
          type="number"
          step="any"
          min="0"
          className={inputClass}
          value={value.amount ?? 0}
          onChange={(e) => onChange({ ...value, amount: Number(e.target.value) })}
          placeholder="250000.00"
        />
      </FieldWrapper>
    </div>
  );
}

function unwrapBalanceVariant(
  fieldValue: any,
  defaultDate: string,
  defaultCurrency: string,
): { variant: 'F' | 'M'; data: Record<string, any> } {
  if (fieldValue?.M) {
    return { variant: 'M', data: fieldValue.M };
  }
  if (fieldValue?.F) {
    return { variant: 'F', data: fieldValue.F };
  }
  return {
    variant: 'F',
    data: {
      debit_credit_mark: 'C',
      value_date: defaultDate,
      currency: defaultCurrency,
      amount: 0,
    },
  };
}

export function Mt950Form({ fields, onChangeFields }: Mt950FormProps) {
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

  const today = new Date().toISOString().slice(0, 10);
  const openingWrap = unwrapBalanceVariant(fields['60'], today, 'USD');
  const closingWrap = unwrapBalanceVariant(
    fields['62'],
    today,
    openingWrap.data.currency ?? 'USD',
  );
  const lines: any[] = Array.isArray(fields['61']) ? fields['61'] : [];
  const availableBalance = fields['64'];

  const updateLine61 = (index: number, patch: Record<string, any>) => {
    const nextLines = lines.map((line, i) => {
      if (i !== index) return line;
      const next61 = { ...(line ?? {}), ...patch };
      for (const optKey of [
        'entry_date',
        'funds_code',
        'bank_reference',
        'supplementary_details',
      ]) {
        if (next61[optKey] === '' || next61[optKey] === null || next61[optKey] === undefined) {
          delete next61[optKey];
        }
      }
      return next61;
    });
    setField('61', nextLines);
  };

  const addLine61 = () => {
    const baseDate = openingWrap.data.value_date || today;
    const mmdd = baseDate.length >= 10 ? baseDate.slice(5, 7) + baseDate.slice(8, 10) : undefined;
    const next = [
      ...lines,
      {
        value_date: baseDate,
        ...(mmdd ? { entry_date: mmdd } : {}),
        debit_credit_mark: 'C',
        amount: 0,
        transaction_type: 'NTRF',
        customer_reference: `REF${String(lines.length + 1).padStart(6, '0')}`,
      },
    ];
    setField('61', next);
  };

  const removeLine61 = (index: number) => {
    const next = lines.filter((_, i) => i !== index);
    setField('61', next.length > 0 ? next : undefined);
  };

  const handleAutoClosingBalance = () => {
    const wrappedLines = lines.map((f61) => ({ '61': f61 }));
    const calc = calculateClosingBalance(
      {
        debit_credit_mark: openingWrap.data.debit_credit_mark ?? 'C',
        value_date: openingWrap.data.value_date ?? today,
        currency: openingWrap.data.currency ?? 'USD',
        amount: Number(openingWrap.data.amount ?? 0),
      },
      wrappedLines,
    );
    setField('62', {
      [closingWrap.variant]: {
        ...closingWrap.data,
        currency: openingWrap.data.currency || closingWrap.data.currency || 'USD',
        debit_credit_mark: calc.debit_credit_mark,
        amount: calc.amount,
      },
    });
  };

  const toggleAvailableBalance = (enabled: boolean) => {
    if (enabled) {
      setField('64', {
        debit_credit_mark: closingWrap.data.debit_credit_mark ?? 'C',
        value_date: closingWrap.data.value_date ?? today,
        currency: closingWrap.data.currency ?? openingWrap.data.currency ?? 'USD',
        amount: closingWrap.data.amount ?? 0,
      });
    } else {
      setField('64', undefined);
    }
  };

  return (
    <div className="space-y-4">
      {/* Section 1: Statement Header */}
      <SectionCard
        title={pick('Statement Header — 기본 정보', 'Statement Header', '对账单抬头 — 基本信息', 'Tiêu đề sao kê — Thông tin cơ bản')}
        subtitle={pick(
          'Nostro/Vostro 금융기관 계좌 거래내역서 기본 정보',
          'Nostro/Vostro financial institution account statement header',
          'Nostro/Vostro 金融机构账户对账单基本信息',
          'Tiêu đề sao kê tài khoản định chế tài chính Nostro/Vostro',
        )}
        badge={t.common.required}
        defaultOpen={true}
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-4">
          <FieldWrapper tag="20" label="Transaction Reference" required hint="max 16x">
            <input
              className={inputClass}
              value={fields['20']?.reference ?? ''}
              onChange={(e) => setField('20', { reference: e.target.value.slice(0, 16) })}
              placeholder="STMT20261210"
              maxLength={16}
            />
          </FieldWrapper>

          <FieldWrapper tag="25" label="Account Identification" required hint="max 35x">
            <input
              className={inputClass}
              value={fields['25']?.authorisation ?? ''}
              onChange={(e) => setField('25', { authorisation: e.target.value.slice(0, 35) })}
              placeholder="NOSTROUSD00123456"
              maxLength={35}
            />
          </FieldWrapper>

          <FieldWrapper tag="28C" label="Statement Number" required hint="5n (1~99999)">
            <input
              type="number"
              min={0}
              max={99999}
              className={inputClass}
              value={fields['28C']?.statement_number ?? 1}
              onChange={(e) => {
                const stmtNum = Math.max(0, Math.min(99999, Math.trunc(Number(e.target.value) || 0)));
                setField('28C', {
                  ...(fields['28C'] ?? {}),
                  statement_number: stmtNum,
                });
              }}
              placeholder="1"
            />
          </FieldWrapper>

          <FieldWrapper tag="28C" label="Sequence Number" hint={t.common.optionalWithHint('/5n')}>
            <input
              type="number"
              min={0}
              max={99999}
              className={inputClass}
              value={fields['28C']?.sequence_number ?? ''}
              onChange={(e) => {
                const raw = e.target.value;
                const next28C: Record<string, any> = {
                  statement_number: fields['28C']?.statement_number ?? 1,
                };
                if (raw !== '') {
                  next28C.sequence_number = Math.max(
                    0,
                    Math.min(99999, Math.trunc(Number(raw) || 0)),
                  );
                }
                setField('28C', next28C);
              }}
              placeholder="1"
            />
          </FieldWrapper>
        </div>
      </SectionCard>

      {/* Section 2: Opening Balance (:60F: / :60M:) */}
      <SectionCard
        title={pick(
          `Opening Balance — 개시 잔액 (:60${openingWrap.variant}:)`,
          `Opening Balance (:60${openingWrap.variant}:)`,
          `期初余额 (:60${openingWrap.variant}:)`,
          `Số dư đầu kỳ (:60${openingWrap.variant}:)`,
        )}
        subtitle={pick(
          '최초 개시잔액(60F) 또는 중간 개시잔액(60M) 선택',
          'Choose First Opening (60F) or Intermediate Opening (60M) balance',
          '选择首个期初余额 (60F) 或中间期初余额 (60M)',
          'Chọn số dư đầu kỳ đầu tiên (60F) hoặc số dư đầu kỳ trung gian (60M)',
        )}
        badge={t.common.required}
        defaultOpen={true}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              {pick('필드 옵션:', 'Field option:', '字段选项：', 'Tùy chọn trường:')}
            </span>
            {(['F', 'M'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setField('60', { [v]: openingWrap.data })}
                className={`rounded-lg border px-3 py-1 text-xs font-semibold transition ${
                  openingWrap.variant === v
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-500/20 dark:text-indigo-200'
                    : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                :60{v}: {v === 'F' ? 'First Opening' : 'Intermediate Opening'}
              </button>
            ))}
          </div>

          <BalanceFields
            tag={`60${openingWrap.variant}`}
            value={openingWrap.data}
            onChange={(nextData) => setField('60', { [openingWrap.variant]: nextData })}
          />
        </div>
      </SectionCard>

      {/* Section 3: Statement Lines (:61:) */}
      <SectionCard
        title={pick('Statement Lines — 거래 내역 (:61:)', 'Statement Lines (:61:)', '交易明细 (:61:)', 'Dòng sao kê (:61:)')}
        subtitle={pick(
          '선택 반복 (0건 이상; MT950에는 :86: 적요 필드가 없습니다)',
          'Optional repeating entries (0 or more; MT950 does not include :86: narrative)',
          '选填可重复（0 笔以上；MT950 不包含 :86: 附言字段）',
          'Mục lặp tùy chọn (0 trở lên; MT950 không có trường diễn giải :86:)',
        )}
        badge={t.common.countItems(lines.length)}
        defaultOpen={true}
      >
        <div className="space-y-4">
          <datalist id="mt950-tx-types">
            {TX_TYPE_PRESETS.map((code) => (
              <option key={code} value={code} />
            ))}
          </datalist>

          {lines.map((f61, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700/80 dark:bg-slate-800/40"
            >
              <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5 dark:border-slate-700/80">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-indigo-100 px-2 font-mono text-xs font-bold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                    #{idx + 1}
                  </span>
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Statement Line (:61:)
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-xs font-semibold ${
                      f61.debit_credit_mark === 'D' || f61.debit_credit_mark === 'RC'
                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                        : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                    }`}
                  >
                    {f61.debit_credit_mark ?? 'C'} {Number(f61.amount ?? 0).toLocaleString()}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => removeLine61(idx)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-rose-600 transition hover:border-rose-300 hover:bg-rose-50 dark:border-slate-700 dark:bg-slate-900 dark:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t.common.delete}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 2xl:grid-cols-4">
                <FieldWrapper tag="61" label="Value Date" required hint="YYYY-MM-DD">
                  <input
                    type="date"
                    className={inputClass}
                    value={f61.value_date ?? ''}
                    onChange={(e) => updateLine61(idx, { value_date: e.target.value })}
                  />
                </FieldWrapper>

                <FieldWrapper label="Entry Date" hint={t.common.optionalWithHint('MMDD')}>
                  <input
                    className={inputClass}
                    value={f61.entry_date ?? ''}
                    onChange={(e) =>
                      updateLine61(idx, {
                        entry_date: e.target.value.replace(/\D/g, '').slice(0, 4),
                      })
                    }
                    placeholder="1210"
                    maxLength={4}
                  />
                </FieldWrapper>

                <FieldWrapper label="D/C Mark" required>
                  <select
                    className={selectClass}
                    value={f61.debit_credit_mark ?? 'C'}
                    onChange={(e) => updateLine61(idx, { debit_credit_mark: e.target.value })}
                  >
                    <option value="C">{pick('C — Credit (입금)', 'C — Credit', 'C — Credit（入账）', 'C — Credit (ghi có)')}</option>
                    <option value="D">{pick('D — Debit (출금)', 'D — Debit', 'D — Debit（出账）', 'D — Debit (ghi nợ)')}</option>
                    <option value="RC">RC — Reversal of Credit</option>
                    <option value="RD">RD — Reversal of Debit</option>
                  </select>
                </FieldWrapper>

                <FieldWrapper label="Funds Code" hint={t.common.optionalWithHint('1!a')}>
                  <input
                    className={inputClass}
                    value={f61.funds_code ?? ''}
                    onChange={(e) =>
                      updateLine61(idx, {
                        funds_code: e.target.value
                          .replace(/[^A-Za-z]/g, '')
                          .toUpperCase()
                          .slice(0, 1),
                      })
                    }
                    placeholder="R"
                    maxLength={1}
                  />
                </FieldWrapper>

                <FieldWrapper label="Amount" required hint="15d">
                  <input
                    type="number"
                    step="any"
                    min="0"
                    className={inputClass}
                    value={f61.amount ?? 0}
                    onChange={(e) => updateLine61(idx, { amount: Number(e.target.value) })}
                    placeholder="15000.00"
                  />
                </FieldWrapper>

                <FieldWrapper label="Transaction Type" required hint="1!a3!c">
                  <input
                    list="mt950-tx-types"
                    className={inputClass}
                    value={f61.transaction_type ?? ''}
                    onChange={(e) =>
                      updateLine61(idx, {
                        transaction_type: e.target.value.toUpperCase().slice(0, 4),
                      })
                    }
                    placeholder="NTRF"
                    maxLength={4}
                  />
                </FieldWrapper>

                <FieldWrapper label="Customer Reference" required hint="max 16x">
                  <input
                    className={inputClass}
                    value={f61.customer_reference ?? ''}
                    onChange={(e) =>
                      updateLine61(idx, { customer_reference: e.target.value.slice(0, 16) })
                    }
                    placeholder="INV20261210001"
                    maxLength={16}
                  />
                </FieldWrapper>

                <FieldWrapper label="Bank Reference" hint={t.common.optionalWithHint('//16x')}>
                  <input
                    className={inputClass}
                    value={f61.bank_reference ?? ''}
                    onChange={(e) =>
                      updateLine61(idx, { bank_reference: e.target.value.slice(0, 16) })
                    }
                    placeholder="BA1-20260001"
                    maxLength={16}
                  />
                </FieldWrapper>

                <div className="md:col-span-2 2xl:col-span-4">
                  <FieldWrapper
                    label="Supplementary Details"
                    hint={t.common.optionalWithHint('max 34x')}
                  >
                    <input
                      className={inputClass}
                      value={f61.supplementary_details ?? ''}
                      onChange={(e) =>
                        updateLine61(idx, { supplementary_details: e.target.value.slice(0, 34) })
                      }
                      placeholder="ADDITIONAL DETAILS"
                      maxLength={34}
                    />
                  </FieldWrapper>
                </div>
              </div>
            </div>
          ))}

          <button
            type="button"
            onClick={addLine61}
            className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-indigo-300 bg-indigo-50/60 px-4 py-2 text-sm font-semibold text-indigo-700 transition hover:border-indigo-400 hover:bg-indigo-100/70 dark:border-indigo-500/40 dark:bg-indigo-500/10 dark:text-indigo-300 dark:hover:bg-indigo-500/20"
          >
            <Plus className="h-4 w-4" />
            {pick('거래 내역(:61:) 추가', 'Add Statement Line (:61:)', '添加交易明细(:61:)', 'Thêm dòng sao kê (:61:)')}
          </button>
        </div>
      </SectionCard>

      {/* Section 4: Closing Balance (:62F: / :62M:) */}
      <SectionCard
        title={pick(
          `Closing Balance — 마감 잔액 (:62${closingWrap.variant}:)`,
          `Closing Balance (:62${closingWrap.variant}:)`,
          `期末余额 (:62${closingWrap.variant}:)`,
          `Số dư cuối kỳ (:62${closingWrap.variant}:)`,
        )}
        subtitle={pick(
          '최종 마감잔액(62F) 또는 중간 마감잔액(62M) 선택',
          'Choose Final Closing (62F) or Intermediate Closing (62M) balance',
          '选择最终期末余额(62F)或中间期末余额(62M)',
          'Chọn số dư cuối kỳ cuối cùng (62F) hoặc số dư cuối kỳ trung gian (62M)',
        )}
        badge={t.common.required}
        defaultOpen={true}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                {pick('필드 옵션:', 'Field option:', '字段选项：', 'Tùy chọn trường:')}
              </span>
              {(['F', 'M'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setField('62', { [v]: closingWrap.data })}
                  className={`rounded-lg border px-3 py-1 text-xs font-semibold transition ${
                    closingWrap.variant === v
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-500/20 dark:text-indigo-200'
                      : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  :62{v}: {v === 'F' ? 'Final Closing' : 'Intermediate Closing'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleAutoClosingBalance}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:bg-indigo-500/25"
            >
              <Calculator className="h-3.5 w-3.5" />
              {pick(
                '개시잔액 + 거래내역 기준 자동 계산',
                'Auto-calculate from Opening Balance + Lines',
                '根据期初余额 + 交易明细自动计算',
                'Tự động tính từ Số dư đầu kỳ + các dòng sao kê',
              )}
            </button>
          </div>

          <BalanceFields
            tag={`62${closingWrap.variant}`}
            value={closingWrap.data}
            onChange={(nextData) => setField('62', { [closingWrap.variant]: nextData })}
          />
        </div>
      </SectionCard>

      {/* Section 5: Optional Closing Available Balance (:64:) */}
      <SectionCard
        title={pick(
          'Closing Available Balance — 마감 가용잔액 (:64:)',
          'Closing Available Balance (:64:)',
          '期末可用余额 (:64:)',
          'Số dư khả dụng cuối kỳ (:64:)',
        )}
        subtitle={pick('즉시 사용 가능한 마감 잔액', 'Immediately available closing balance', '可立即使用的期末余额', 'Số dư cuối kỳ có thể sử dụng ngay')}
        badge={t.common.optional}
        enabled={Boolean(availableBalance)}
        onToggle={toggleAvailableBalance}
        defaultOpen={Boolean(availableBalance)}
      >
        {availableBalance && (
          <BalanceFields
            tag="64"
            value={availableBalance}
            onChange={(next) => setField('64', next)}
          />
        )}
      </SectionCard>
    </div>
  );
}
