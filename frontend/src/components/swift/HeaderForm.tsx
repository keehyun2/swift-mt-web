import { useI18n } from '../../i18n/I18nContext';
import type { ApplicationHeader, BasicHeader, UserHeader } from '../../types/swift';
import { FieldWrapper, SectionCard, inputClass, selectClass } from './FormPrimitives';

interface HeaderFormProps {
  basicHeader: BasicHeader;
  applicationHeader: ApplicationHeader;
  userHeader?: UserHeader;
  onChangeBasic: (next: BasicHeader) => void;
  onChangeApp: (next: ApplicationHeader) => void;
  onChangeUserHeader?: (next: UserHeader | undefined) => void;
}

function padLogicalTerminal(bic: string): string {
  const clean = bic.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length >= 12) return clean.slice(0, 12);
  return clean.padEnd(12, 'X');
}

function generateUuidV4(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    try {
      return crypto.randomUUID();
    } catch {
      // Non-secure contexts can throw; fall through to manual generation.
    }
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const VALIDATION_FLAG_PRESETS = ['STP', 'COV', 'REMIT', 'RFDD'] as const;

export function HeaderForm({
  basicHeader,
  applicationHeader,
  userHeader,
  onChangeBasic,
  onChangeApp,
  onChangeUserHeader,
}: HeaderFormProps) {
  const { t } = useI18n();
  const handleSenderBicChange = (val: string) => {
    const upper = val.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11);
    onChangeBasic({
      ...basicHeader,
      sender_bic: upper,
      logical_terminal: padLogicalTerminal(upper),
    });
  };

  const handleReceiverBicChange = (val: string) => {
    const upper = val.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11);
    onChangeApp({
      ...applicationHeader,
      receiver_bic: upper,
      destination_address: padLogicalTerminal(upper),
    });
  };

  // Update a single Block 3 key while preserving tags the form does not edit
  // (103, 111, 115, 423, 106, 424, 165, 433, 434, ...). Empty values are removed
  // entirely so swift-mt-message validation never sees empty tags.
  const updateUserHeader = (key: string, value: string | undefined) => {
    if (!onChangeUserHeader) return;
    const next: UserHeader = { ...(userHeader ?? {}) };
    if (value) {
      next[key] = value;
    } else {
      delete next[key];
    }
    onChangeUserHeader(Object.keys(next).length > 0 ? next : undefined);
  };

  const validationFlag = userHeader?.validation_flag ?? '';
  const isPresetFlag =
    (VALIDATION_FLAG_PRESETS as readonly string[]).includes(validationFlag) || !validationFlag;

  return (
    <>
      <SectionCard
        title="SWIFT Headers (Block 1 & Block 2)"
        subtitle={t.headerForm.subtitle}
        badge={t.common.required}
        defaultOpen={true}
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-4">
          <FieldWrapper tag="B1" label="Sender BIC" required hint="8 or 11 chars">
            <input
              className={inputClass}
              value={basicHeader.sender_bic}
              onChange={(e) => handleSenderBicChange(e.target.value)}
              placeholder="BANKDEFF"
              maxLength={11}
            />
          </FieldWrapper>

          <FieldWrapper tag="B2" label="Receiver BIC" required hint="8 or 11 chars">
            <input
              className={inputClass}
              value={applicationHeader.receiver_bic}
              onChange={(e) => handleReceiverBicChange(e.target.value)}
              placeholder="CHASUS33"
              maxLength={11}
            />
          </FieldWrapper>

          <FieldWrapper tag="B1" label="Session / Sequence" hint="4d / 6d">
            <div className="grid grid-cols-2 gap-2">
              <input
                className={inputClass}
                inputMode="numeric"
                aria-label="Session Number"
                spellCheck={false}
                autoCorrect="off"
                value={basicHeader.session_number}
                onChange={(e) =>
                  onChangeBasic({
                    ...basicHeader,
                    session_number: e.target.value.replace(/\D/g, '').slice(0, 4),
                  })
                }
                placeholder="0001"
                maxLength={4}
              />
              <input
                className={inputClass}
                inputMode="numeric"
                aria-label="Sequence Number"
                spellCheck={false}
                autoCorrect="off"
                value={basicHeader.sequence_number}
                onChange={(e) =>
                  onChangeBasic({
                    ...basicHeader,
                    sequence_number: e.target.value.replace(/\D/g, '').slice(0, 6),
                  })
                }
                placeholder="000001"
                maxLength={6}
              />
            </div>
          </FieldWrapper>

          <FieldWrapper tag="B2" label="Priority" hint="N / U / S">
            <select
              className={selectClass}
              value={applicationHeader.priority}
              onChange={(e) =>
                onChangeApp({ ...applicationHeader, priority: e.target.value })
              }
            >
              <option value="N">N — Normal</option>
              <option value="U">U — Urgent</option>
              <option value="S">S — System</option>
            </select>
          </FieldWrapper>
        </div>
      </SectionCard>

      {onChangeUserHeader && (
        <SectionCard
          title={t.headerForm.userHeaderTitle}
          subtitle={t.headerForm.userHeaderSubtitle}
          badge={t.common.optional}
          defaultOpen={false}
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-4">
            <FieldWrapper tag="121" label={t.headerForm.uetrLabel} hint={t.headerForm.uetrHint}>
              <div className="flex gap-2">
                <input
                  className={inputClass}
                  value={userHeader?.unique_end_to_end_reference ?? ''}
                  onChange={(e) => updateUserHeader('unique_end_to_end_reference', e.target.value.trim() || undefined)}
                  placeholder="3e20da9a-079e-4f9c-8e5e-..."
                  maxLength={36}
                  spellCheck={false}
                />
                <button
                  type="button"
                  onClick={() => updateUserHeader('unique_end_to_end_reference', generateUuidV4())}
                  title={t.headerForm.generateUuidTitle}
                  className="inline-flex shrink-0 items-center gap-1.5 self-stretch whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:focus-visible:outline-indigo-400"
                >
                  {t.headerForm.generateUuid}
                </button>
              </div>
            </FieldWrapper>

            <FieldWrapper
              tag="119"
              label={t.headerForm.validationFlagLabel}
              hint={t.headerForm.validationFlagHint}
            >
              <div className="grid gap-2">
                <select
                  className={selectClass}
                  value={isPresetFlag ? validationFlag : 'CUSTOM'}
                  onChange={(e) => {
                    const v = e.target.value;
                    updateUserHeader('validation_flag', v === 'CUSTOM' || !v ? undefined : v);
                  }}
                >
                  <option value="">{t.common.unspecified}</option>
                  {VALIDATION_FLAG_PRESETS.map((flag) => (
                    <option key={flag} value={flag}>
                      {flag}
                    </option>
                  ))}
                  <option value="CUSTOM">{t.headerForm.validationFlagCustom}</option>
                </select>
                {!isPresetFlag && (
                  <input
                    className={inputClass}
                    value={validationFlag}
                    onChange={(e) =>
                      updateUserHeader('validation_flag', e.target.value.trim() || undefined)
                    }
                    placeholder="CUSTOM8"
                    maxLength={8}
                    spellCheck={false}
                    aria-label={t.headerForm.validationFlagCustom}
                  />
                )}
              </div>
            </FieldWrapper>

            <FieldWrapper tag="108" label={t.headerForm.murLabel} hint={t.headerForm.murHint}>
              <input
                className={inputClass}
                value={userHeader?.message_user_reference ?? ''}
                onChange={(e) => updateUserHeader('message_user_reference', e.target.value || undefined)}
                placeholder="REF20261220001"
                maxLength={16}
                spellCheck={false}
              />
            </FieldWrapper>

            <FieldWrapper
              tag="113"
              label={t.headerForm.bankingPriorityLabel}
              hint={t.headerForm.bankingPriorityHint}
            >
              <input
                className={inputClass}
                value={userHeader?.banking_priority ?? ''}
                onChange={(e) => updateUserHeader('banking_priority', e.target.value || undefined)}
                placeholder="HIGH"
                maxLength={4}
                spellCheck={false}
              />
            </FieldWrapper>
          </div>
        </SectionCard>
      )}
    </>
  );
}
