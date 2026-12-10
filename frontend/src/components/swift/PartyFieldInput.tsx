import { useId } from 'react';
import { useI18n } from '../../i18n/I18nContext';
import { FieldWrapper, inputClass, selectClass } from './FormPrimitives';

export type PartyOption = 'A' | 'B' | 'C' | 'D' | 'J';

interface PartyFieldInputProps {
  baseTag: string; // e.g. "82", "87", "52", "53", "54", "55", "56", "57", "58", "88"
  label: string;
  options: PartyOption[];
  required?: boolean;
  container: Record<string, any>;
  onChangeContainer: (next: Record<string, any>) => void;
}

/**
 * Reusable SWIFT Party field supporting:
 * - Option A (BIC + optional party_identifier)
 * - Option B (optional party_identifier + optional location)
 * - Option C (party_identifier)
 * - Option D (optional party_identifier + name_and_address)
 * - Option J (Party Identification lines, e.g. /NOSI/NDFS)
 */
export function PartyFieldInput({
  baseTag,
  label,
  options,
  required,
  container,
  onChangeContainer,
}: PartyFieldInputProps) {
  const { t } = useI18n();
  const selectId = useId();
  const activeOption: PartyOption | 'NONE' =
    options.find((opt) => container[`${baseTag}${opt}`] !== undefined) ??
    (required ? options[0] : 'NONE');

  const activeKey = activeOption === 'NONE' ? null : `${baseTag}${activeOption}`;
  const value = activeKey ? container[activeKey] : undefined;

  const switchOption = (nextOpt: PartyOption | 'NONE') => {
    const next = { ...container };
    for (const opt of ['A', 'B', 'C', 'D', 'J'] as PartyOption[]) {
      delete next[`${baseTag}${opt}`];
    }
    if (nextOpt === 'A') {
      next[`${baseTag}A`] = { bic: '' };
    } else if (nextOpt === 'B') {
      next[`${baseTag}B`] = {};
    } else if (nextOpt === 'C') {
      next[`${baseTag}C`] = { party_identifier: '' };
    } else if (nextOpt === 'D') {
      next[`${baseTag}D`] = { name_and_address: [''] };
    } else if (nextOpt === 'J') {
      next[`${baseTag}J`] = { lines: ['/NOSI/NONE'] };
    }
    onChangeContainer(next);
  };

  const updateValue = (patch: Record<string, any>) => {
    if (!activeKey) return;
    const nextVal: Record<string, any> = { ...(value ?? {}), ...patch };
    if (activeOption === 'B') {
      if (!nextVal.party_identifier) delete nextVal.party_identifier;
      if (!nextVal.location) delete nextVal.location;
    } else if (activeOption === 'A' || activeOption === 'D') {
      if (!nextVal.party_identifier) delete nextVal.party_identifier;
    }
    onChangeContainer({
      ...container,
      [activeKey]: nextVal,
    });
  };

  return (
    <FieldWrapper
      tag={activeKey ?? `${baseTag}a`}
      label={label}
      required={required}
      hint={`Option ${options.join('/')}`}
      htmlFor={selectId}
    >
      <div className="space-y-2">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <select
            id={selectId}
            className={
              activeOption === 'A' || activeOption === 'C'
                ? `${selectClass} sm:!w-40 shrink-0`
                : selectClass
            }
            value={activeOption}
            onChange={(e) => switchOption(e.target.value as PartyOption | 'NONE')}
          >
            {!required && <option value="NONE">{t.common.unused}</option>}
            {options.includes('A') && <option value="A">Option A (BIC)</option>}
            {options.includes('B') && <option value="B">Option B (Location)</option>}
            {options.includes('C') && <option value="C">Option C (Party ID)</option>}
            {options.includes('D') && <option value="D">Option D (Name)</option>}
            {options.includes('J') && <option value="J">Option J (ID)</option>}
          </select>

          {activeOption === 'A' && (
            <input
              className={inputClass}
              aria-label={`${label} BIC`}
              spellCheck={false}
              autoCorrect="off"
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

          {activeOption === 'C' && (
            <input
              className={inputClass}
              aria-label={`${label} Party Identifier`}
              spellCheck={false}
              autoCorrect="off"
              value={value?.party_identifier ?? ''}
              onChange={(e) =>
                updateValue({
                  party_identifier: e.target.value.slice(0, 34),
                })
              }
              placeholder="Party Identifier (e.g. CH123456)"
              maxLength={34}
            />
          )}
        </div>

        {(activeOption === 'A' || activeOption === 'D') && (
          <input
            className={`${inputClass} text-sm`}
            aria-label={`${label} Account / Party ID`}
            spellCheck={false}
            autoCorrect="off"
            value={value?.party_identifier ?? ''}
            onChange={(e) => {
              const v = e.target.value.slice(0, 34);
              updateValue({ party_identifier: v || undefined });
            }}
            placeholder={t.party.optionalAccountIdPlaceholder}
            maxLength={34}
          />
        )}

        {activeOption === 'B' && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              className={`${inputClass} text-sm`}
              aria-label={`${label} Party Identifier`}
              spellCheck={false}
              autoCorrect="off"
              value={value?.party_identifier ?? ''}
              onChange={(e) =>
                updateValue({
                  party_identifier: e.target.value.slice(0, 34) || undefined,
                })
              }
              placeholder="Optional Party Identifier (max 34 chars)"
              maxLength={34}
            />
            <input
              className={`${inputClass} text-sm`}
              aria-label={`${label} Location`}
              spellCheck={false}
              autoCorrect="off"
              value={value?.location ?? ''}
              onChange={(e) =>
                updateValue({
                  location: e.target.value.slice(0, 35) || undefined,
                })
              }
              placeholder="Optional Location (max 35 chars)"
              maxLength={35}
            />
          </div>
        )}

        {activeOption === 'D' && (
          <textarea
            className={`${inputClass} min-h-[84px] text-sm`}
            aria-label={`${label} Name and Address`}
            spellCheck={false}
            autoCorrect="off"
            value={Array.isArray(value?.name_and_address) ? value.name_and_address.join('\n') : ''}
            onChange={(e) =>
              updateValue({
                name_and_address: e.target.value.split('\n').slice(0, 4),
              })
            }
            placeholder="Name and Address (up to 4 lines, max 35 chars each)"
          />
        )}

        {activeOption === 'J' && (
          <textarea
            className={`${inputClass} min-h-[76px] text-sm`}
            aria-label={`${label} Party ID Lines`}
            spellCheck={false}
            autoCorrect="off"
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
