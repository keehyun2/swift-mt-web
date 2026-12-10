import { useI18n } from '../../i18n/I18nContext';
import type { ApplicationHeader, BasicHeader } from '../../types/swift';
import { FieldWrapper, inputClass, SectionCard, selectClass } from './FormPrimitives';

interface HeaderFormProps {
  basicHeader: BasicHeader;
  applicationHeader: ApplicationHeader;
  onChangeBasic: (next: BasicHeader) => void;
  onChangeApp: (next: ApplicationHeader) => void;
}

function padLogicalTerminal(bic: string): string {
  const clean = bic.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length >= 12) return clean.slice(0, 12);
  return clean.padEnd(12, 'X');
}

export function HeaderForm({
  basicHeader,
  applicationHeader,
  onChangeBasic,
  onChangeApp,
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

  return (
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
  );
}
