import { FieldWrapper, inputClass, selectClass } from './FormPrimitives';

export type PartyOption = 'A' | 'D' | 'J';

interface PartyFieldInputProps {
  baseTag: string; // e.g. "82", "87", "57", "53", "56", "58", "88"
  label: string;
  options: PartyOption[];
  required?: boolean;
  container: Record<string, any>;
  onChangeContainer: (next: Record<string, any>) => void;
}

/**
 * Reusable SWIFT Party field supporting Option A (BIC + optional party_identifier),
 * Option D (Name & Address), and Option J (Party Identification lines, e.g. /NOSI/NDFS).
 */
export function PartyFieldInput({
  baseTag,
  label,
  options,
  required,
  container,
  onChangeContainer,
}: PartyFieldInputProps) {
  const activeOption: PartyOption | 'NONE' =
    options.find((opt) => container[`${baseTag}${opt}`] !== undefined) ??
    (required ? options[0] : 'NONE');

  const activeKey = activeOption === 'NONE' ? null : `${baseTag}${activeOption}`;
  const value = activeKey ? container[activeKey] : undefined;

  const switchOption = (nextOpt: PartyOption | 'NONE') => {
    const next = { ...container };
    for (const opt of ['A', 'D', 'J'] as PartyOption[]) {
      delete next[`${baseTag}${opt}`];
    }
    if (nextOpt === 'A') {
      next[`${baseTag}A`] = { bic: '' };
    } else if (nextOpt === 'D') {
      next[`${baseTag}D`] = { name_and_address: [''] };
    } else if (nextOpt === 'J') {
      next[`${baseTag}J`] = { lines: ['/NOSI/NONE'] };
    }
    onChangeContainer(next);
  };

  const updateValue = (patch: Record<string, any>) => {
    if (!activeKey) return;
    onChangeContainer({
      ...container,
      [activeKey]: { ...(value ?? {}), ...patch },
    });
  };

  return (
    <FieldWrapper
      tag={activeKey ?? `${baseTag}a`}
      label={label}
      required={required}
      hint={`Option ${options.join('/')}`}
    >
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <select
            className={`${selectClass} !w-40 shrink-0`}
            value={activeOption}
            onChange={(e) => switchOption(e.target.value as PartyOption | 'NONE')}
          >
            {!required && <option value="NONE">미사용</option>}
            {options.includes('A') && <option value="A">Option A (BIC)</option>}
            {options.includes('D') && <option value="D">Option D (Name)</option>}
            {options.includes('J') && <option value="J">Option J (ID)</option>}
          </select>

          {activeOption === 'A' && (
            <input
              className={inputClass}
              value={value?.bic ?? ''}
              onChange={(e) =>
                updateValue({
                  bic: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11),
                })
              }
              placeholder="BIC (8 or 11 chars, e.g. CHASUS33)"
              maxLength={11}
            />
          )}
        </div>

        {activeOption === 'A' && (
          <input
            className={`${inputClass} text-sm`}
            value={value?.party_identifier ?? ''}
            onChange={(e) => {
              const v = e.target.value.trim();
              const nextVal = { ...(value ?? {}) };
              if (v) nextVal.party_identifier = v;
              else delete nextVal.party_identifier;
              onChangeContainer({ ...container, [`${baseTag}A`]: nextVal });
            }}
            placeholder="Optional Account / Party Identifier (e.g. /12345678)"
          />
        )}

        {activeOption === 'D' && (
          <textarea
            className={`${inputClass} min-h-[84px] text-sm`}
            value={Array.isArray(value?.name_and_address) ? value.name_and_address.join('\n') : ''}
            onChange={(e) =>
              updateValue({
                name_and_address: e.target.value.split('\n').slice(0, 4),
              })
            }
            placeholder={'Name and Address (up to 4 lines, max 35 chars each)'}
          />
        )}

        {activeOption === 'J' && (
          <textarea
            className={`${inputClass} min-h-[76px] text-sm`}
            value={Array.isArray(value?.lines) ? value.lines.join('\n') : ''}
            onChange={(e) =>
              updateValue({
                lines: e.target.value.split('\n').slice(0, 5),
              })
            }
            placeholder={'/ABIC/UKWN\n/NAME/PARTY NAME (or /NOSI/NDFS)'}
          />
        )}
      </div>
    </FieldWrapper>
  );
}
