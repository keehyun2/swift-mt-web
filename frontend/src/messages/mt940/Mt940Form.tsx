import { Calculator, Plus, Trash2 } from 'lucide-react';
import {
  FieldWrapper,
  inputClass,
  SectionCard,
  selectClass,
} from '../../components/swift/FormPrimitives';
import { useI18n } from '../../i18n/I18nContext';
import { calculateClosingBalance } from './defaults';

interface Mt940FormProps {
  fields: Record<string, any>;
  onChangeFields: (next: Record<string, any>) => void;
}

const TX_TYPE_PRESETS = [
  'NTRF',
  'NCHK',
  'NINT',
  'NCHG',
  'NMSC',
  'FTRF',
  'FCHK',
  'S103',
  'S202',
];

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
          placeholder="EUR"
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
          placeholder="100000.00"
        />
      </FieldWrapper>
    </div>
  );
}

export function Mt940Form({ fields, onChangeFields }: Mt940FormProps) {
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
  const opening = fields['60F'] ?? {
    debit_credit_mark: 'C',
    value_date: today,
    currency: 'EUR',
    amount: 0,
  };
  const closing = fields['62F'] ?? {
    debit_credit_mark: 'C',
    value_date: today,
    currency: opening.currency ?? 'EUR',
    amount: 0,
  };
  const statementLines: any[] = Array.isArray(fields['#']) ? fields['#'] : [];
  const availableBalance = fields['64'];
  const forwardBalances: any[] = Array.isArray(fields['65']) ? fields['65'] : [];

  const updateStatementLine = (index: number, nextLine: Record<string, any>) => {
    const nextLines = statementLines.map((line, i) => (i === index ? nextLine : line));
    setField('#', nextLines);
  };

  const updateLine61 = (index: number, patch: Record<string, any>) => {
    const current = statementLines[index] ?? {};
    const next61 = { ...(current['61'] ?? {}), ...patch };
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
    updateStatementLine(index, { ...current, '61': next61 });
  };

  const updateLine86 = (index: number, rawText: string) => {
    const current = { ...(statementLines[index] ?? {}) };
    if (!rawText.trim()) {
      delete current['86'];
    } else {
      const narrative = rawText
        .split('\n')
        .slice(0, 6)
        .map((line) => line.slice(0, 65));
      current['86'] = { narrative };
    }
    updateStatementLine(index, current);
  };

  const addStatementLine = () => {
    const baseDate = opening.value_date || today;
    const mmdd = baseDate.length >= 10 ? baseDate.slice(5, 7) + baseDate.slice(8, 10) : undefined;
    const newLine = {
      '61': {
        value_date: baseDate,
        ...(mmdd ? { entry_date: mmdd } : {}),
        debit_credit_mark: 'C',
        amount: 0,
        transaction_type: 'NTRF',
        customer_reference: `REF${String(statementLines.length + 1).padStart(6, '0')}`,
      },
    };
    setField('#', [...statementLines, newLine]);
  };

  const removeStatementLine = (index: number) => {
    if (statementLines.length <= 1) return;
    setField(
      '#',
      statementLines.filter((_, i) => i !== index),
    );
  };

  const handleAutoClosingBalance = () => {
    const calc = calculateClosingBalance(opening, statementLines);
    setField('62F', {
      ...closing,
      currency: opening.currency || closing.currency || 'EUR',
      debit_credit_mark: calc.debit_credit_mark,
      amount: calc.amount,
    });
  };

  const toggleAvailableBalance = (enabled: boolean) => {
    if (enabled) {
      setField('64', {
        debit_credit_mark: closing.debit_credit_mark ?? 'C',
        value_date: closing.value_date ?? today,
        currency: closing.currency ?? opening.currency ?? 'EUR',
        amount: closing.amount ?? 0,
      });
    } else {
      setField('64', undefined);
    }
  };

  const toggleForwardBalances = (enabled: boolean) => {
    if (enabled) {
      setField('65', [
        {
          debit_credit_mark: closing.debit_credit_mark ?? 'C',
          value_date: closing.value_date ?? today,
          currency: closing.currency ?? opening.currency ?? 'EUR',
          amount: closing.amount ?? 0,
        },
      ]);
    } else {
      setField('65', undefined);
    }
  };

  return (
    <div className="space-y-4">
      {/* Section 1: Statement Header */}
      <SectionCard
        title={pick('Statement Header — 기본 정보', 'Statement Header', '对账单抬头 — 基本信息', 'Tiêu đề sao kê — Thông tin cơ bản')}
        subtitle={pick(
          '거래 참조번호, 계좌 식별번호 및 거래내역서 일련번호',
          'Transaction reference, account identification & statement sequence number',
          '交易参考号、账户识别号及对账单顺序号',
          'Mã tham chiếu giao dịch, số định danh tài khoản & số thứ tự sao kê',
        )}
        badge={t.common.required}
        defaultOpen={true}
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
          <FieldWrapper tag="20" label="Transaction Reference" required hint="max 16x">
            <input
              className={inputClass}
              value={fields['20']?.reference ?? ''}
              onChange={(e) => setField('20', { reference: e.target.value.slice(0, 16) })}
              placeholder="STMT20261210"
              maxLength={16}
            />
          </FieldWrapper>

          <FieldWrapper tag="21" label="Related Reference" hint={t.common.optionalWithHint('max 16x')}>
            <input
              className={inputClass}
              value={fields['21']?.reference ?? ''}
              onChange={(e) => {
                const v = e.target.value.slice(0, 16);
                setField('21', v ? { reference: v } : undefined);
              }}
              placeholder="DAILY"
              maxLength={16}
            />
          </FieldWrapper>

          <FieldWrapper tag="25" label="Account Identification" required hint="max 35x">
            <input
              className={inputClass}
              value={fields['25']?.authorisation ?? ''}
              onChange={(e) => setField('25', { authorisation: e.target.value.slice(0, 35) })}
              placeholder="DE89370400440532013000"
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
                const next28C: Record<string, any> = {
                  ...(fields['28C'] ?? {}),
                  statement_number: stmtNum,
                };
                setField('28C', next28C);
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

      {/* Section 2: Opening Balance (:60F:) */}
      <SectionCard
        title={pick('Opening Balance — 개시 잔액 (:60F:)', 'Opening Balance (:60F:)', '期初余额 (:60F:)', 'Số dư đầu kỳ (:60F:)')}
        subtitle={pick(
          '거래내역서 시작 시점의 계좌 잔액 (Rule C2: 통화코드 앞 2자리 일관성 검증 기준)',
          'Account balance at start of statement (Rule C2: currency consistency reference)',
          '对账单开始时的账户余额 (Rule C2：以币种代码前两位作为一致性校验基准)',
          'Số dư tài khoản khi bắt đầu sao kê (Rule C2: tham chiếu nhất quán tiền tệ)',
        )}
        badge={t.common.required}
        defaultOpen={true}
      >
        <BalanceFields tag="60F" value={opening} onChange={(next) => setField('60F', next)} />
      </SectionCard>

      {/* Section 3: Statement Lines (:61: / :86:) */}
      <SectionCard
        title={pick('Statement Lines — 거래 내역 (:61: / :86:)', 'Statement Lines (:61: / :86:)', '交易明细 (:61: / :86:)', 'Dòng sao kê (:61: / :86:)')}
        subtitle={pick(
          '최소 1건 ~ 최대 500건의 개별 입출금 거래 및 상세 적요',
          '1 to 500 debit/credit transaction entries with optional narrative details',
          '最少 1 笔 ~ 最多 500 笔的独立收付交易及详细附言',
          '1 đến 500 mục giao dịch nợ/có kèm diễn giải chi tiết',
        )}
        badge={t.common.countItems(statementLines.length)}
        defaultOpen={true}
      >
        <div className="space-y-4">
          <datalist id="mt940-tx-types">
            {TX_TYPE_PRESETS.map((code) => (
              <option key={code} value={code} />
            ))}
          </datalist>

          {statementLines.map((line, idx) => {
            const f61 = line['61'] ?? {};
            const f86Text = Array.isArray(line['86']?.narrative)
              ? line['86'].narrative.join('\n')
              : '';

            return (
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
                      Statement Line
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
                    onClick={() => removeStatementLine(idx)}
                    disabled={statementLines.length <= 1}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-rose-600 transition hover:border-rose-300 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-rose-400 dark:hover:bg-rose-500/10"
                    title={
                      statementLines.length <= 1
                        ? pick(
                            'MT940은 최소 1건의 거래내역(:61:)이 필요합니다',
                            'MT940 requires at least 1 statement line (:61:)',
                            'MT940 至少需要 1 条交易明细(:61:)',
                            'MT940 cần ít nhất 1 dòng sao kê (:61:)',
                          )
                        : pick('거래내역 삭제', 'Remove statement line', '删除交易明细', 'Xóa dòng sao kê')
                    }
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
                      placeholder="25000.00"
                    />
                  </FieldWrapper>

                  <FieldWrapper
                    label="Transaction Type"
                    required
                    hint={pick('1!a3!c (예: NTRF)', '1!a3!c (e.g. NTRF)', '1!a3!c（如 NTRF）', '1!a3!c (vd. NTRF)')}
                  >
                    <input
                      list="mt940-tx-types"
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
                      placeholder="WIREIN000001"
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
                </div>

                <div className="mt-3.5 grid grid-cols-1 gap-3.5 lg:grid-cols-2">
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
                      placeholder="ADDITIONAL REF INFO"
                      maxLength={34}
                    />
                  </FieldWrapper>

                  <FieldWrapper
                    tag="86"
                    label="Information to Account Owner"
                    hint={pick(
                      '선택 · 최대 6줄 × 65자',
                      'Optional · max 6 lines × 65 chars',
                      '选填 · 最多 6 行 × 65 字符',
                      'Tùy chọn · tối đa 6 dòng × 65 ký tự',
                    )}
                  >
                    <textarea
                      rows={3}
                      className={inputClass}
                      value={f86Text}
                      onChange={(e) => updateLine86(idx, e.target.value)}
                      placeholder={`/ORIGINATOR/GLOBAL IMPORTS LTD\n/REMI/INVOICE PAYMENT`}
                    />
                  </FieldWrapper>
                </div>
              </div>
            );
          })}

          <button
            type="button"
            onClick={addStatementLine}
            className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-indigo-300 bg-indigo-50/60 px-4 py-2 text-sm font-semibold text-indigo-700 transition hover:border-indigo-400 hover:bg-indigo-100/70 dark:border-indigo-500/40 dark:bg-indigo-500/10 dark:text-indigo-300 dark:hover:bg-indigo-500/20"
          >
            <Plus className="h-4 w-4" />
            {pick('거래 내역(:61:) 추가', 'Add Statement Line (:61:)', '添加交易明细(:61:)', 'Thêm dòng sao kê (:61:)')}
          </button>
        </div>
      </SectionCard>

      {/* Section 4: Closing Balance (:62F:) */}
      <SectionCard
        title={pick('Closing Balance — 마감 잔액 (:62F:)', 'Closing Balance (:62F:)', '期末余额 (:62F:)', 'Số dư cuối kỳ (:62F:)')}
        subtitle={pick(
          '거래내역서 종료 시점의 최종 계좌 잔액',
          'Final account balance at end of statement',
          '对账单结束时的最终账户余额',
          'Số dư tài khoản cuối cùng khi kết thúc sao kê',
        )}
        badge={t.common.required}
        defaultOpen={true}
      >
        <div className="space-y-4">
          <div className="flex justify-end">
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
          <BalanceFields tag="62F" value={closing} onChange={(next) => setField('62F', next)} />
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
        subtitle={pick(
          '지급보류·미결제 항목을 반영한 즉시 사용 가능 잔액',
          'Immediately available balance reflecting holds and pending items',
          '反映止付及未结清项目后可立即使用的余额',
          'Số dư có thể sử dụng ngay, đã phản ánh các khoản tạm giữ và chưa tất toán',
        )}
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

      {/* Section 6: Optional Forward Available Balance (:65:) */}
      <SectionCard
        title={pick(
          'Forward Available Balance — 선일자 가용잔액 (:65:)',
          'Forward Available Balance (:65:)',
          '远期可用余额 (:65:)',
          'Số dư khả dụng kỳ sau (:65:)',
        )}
        subtitle={pick(
          '미래 Value Date 기준 가용 예정 잔액 (반복 가능)',
          'Projected available balances for future value dates (repeatable)',
          '按未来起息日预计的可用余额（可重复）',
          'Số dư khả dụng dự kiến theo ngày giá trị tương lai (lặp lại được)',
        )}
        badge={t.common.optional}
        enabled={forwardBalances.length > 0}
        onToggle={toggleForwardBalances}
        defaultOpen={forwardBalances.length > 0}
      >
        <div className="space-y-4">
          {forwardBalances.map((bal, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700/80 dark:bg-slate-800/40"
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Forward Balance #{idx + 1}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = forwardBalances.filter((_, i) => i !== idx);
                    setField('65', next.length > 0 ? next : undefined);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-rose-600 transition hover:bg-rose-50 dark:border-slate-700 dark:bg-slate-900 dark:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t.common.delete}
                </button>
              </div>
              <BalanceFields
                tag="65"
                value={bal}
                onChange={(nextBal) => {
                  const next = forwardBalances.map((b, i) => (i === idx ? nextBal : b));
                  setField('65', next);
                }}
              />
            </div>
          ))}

          <button
            type="button"
            onClick={() =>
              setField('65', [
                ...forwardBalances,
                {
                  debit_credit_mark: closing.debit_credit_mark ?? 'C',
                  value_date: closing.value_date ?? today,
                  currency: closing.currency ?? opening.currency ?? 'EUR',
                  amount: closing.amount ?? 0,
                },
              ])
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-indigo-300 bg-indigo-50/60 px-4 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100/70 dark:border-indigo-500/40 dark:bg-indigo-500/10 dark:text-indigo-300"
          >
            <Plus className="h-4 w-4" />
            {pick('선일자 가용잔액(:65:) 추가', 'Add Forward Available Balance (:65:)', '添加远期可用余额(:65:)', 'Thêm số dư khả dụng kỳ sau (:65:)')}
          </button>
        </div>
      </SectionCard>
    </div>
  );
}
