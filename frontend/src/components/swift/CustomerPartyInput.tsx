import { useId } from 'react';
import { useI18n } from '../../i18n/I18nContext';
import { FieldWrapper, inputClass, selectClass } from './FormPrimitives';

type OrderingOption = 'A' | 'F' | 'K';
type BeneficiaryOption = 'NO_OPT' | 'A' | 'F';

interface CustomerPartyInputProps {
  label?: string;
  required?: boolean;
  container: Record<string, any>;
  onChangeContainer: (next: Record<string, any>) => void;
}

/**
 * SWIFT Field 50 (Ordering Customer) supporting Options 50A, 50F, 50K.
 * Shared by MT103 and MT202 COV (Sequence B).
 */
export function OrderingCustomerInput({
  label,
  required,
  container,
  onChangeContainer,
}: CustomerPartyInputProps) {
  const { t } = useI18n();
  const resolvedLabel = label ?? t.party.orderingCustomerDefault;
  const selectId = useId();
  const activeOption: OrderingOption | 'NONE' =
    (['50K', '50A', '50F'] as const).find((k) => container[k] !== undefined)?.slice(2) as
      | OrderingOption
      | undefined ?? (required ? 'K' : 'NONE');

  const activeKey = activeOption === 'NONE' ? null : `50${activeOption}`;
  const value = activeKey ? container[activeKey] : undefined;

  const switchOption = (nextOpt: OrderingOption | 'NONE') => {
    const next = { ...container };
    delete next['50A'];
    delete next['50F'];
    delete next['50K'];
    if (nextOpt === 'A') {
      next['50A'] = { bic: '' };
    } else if (nextOpt === 'F') {
      next['50F'] = { party_identifier: '', name_and_address: [''] };
    } else if (nextOpt === 'K') {
      next['50K'] = { name_and_address: [''] };
    }
    onChangeContainer(next);
  };

  const updateValue = (patch: Record<string, any>) => {
    if (!activeKey) return;
    const nextVal: Record<string, any> = { ...(value ?? {}), ...patch };
    if (activeOption === 'A' && !nextVal.party_identifier) {
      delete nextVal.party_identifier;
    }
    if (activeOption === 'K' && !nextVal.account) {
      delete nextVal.account;
    }
    onChangeContainer({
      ...container,
      [activeKey]: nextVal,
    });
  };

  return (
    <FieldWrapper
      tag={activeKey ?? '50a'}
      label={resolvedLabel}
      required={required}
      hint="Option A/F/K"
      htmlFor={selectId}
    >
      <div className="space-y-2">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <select
            id={selectId}
            className={activeOption === 'NONE' ? selectClass : `${selectClass} sm:!w-44 shrink-0`}
            value={activeOption}
            onChange={(e) => switchOption(e.target.value as OrderingOption | 'NONE')}
          >
            {!required && <option value="NONE">{t.common.unused}</option>}
            <option value="K">50K (Account + Name)</option>
            <option value="A">50A (Account + BIC)</option>
            <option value="F">50F (Structured Party)</option>
          </select>

          {activeOption === 'A' && (
            <input
              className={inputClass}
              aria-label={`${resolvedLabel} BIC`}
              spellCheck={false}
              autoCorrect="off"
              value={value?.bic ?? ''}
              onChange={(e) =>
                updateValue({
                  bic: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11),
                })
              }
              placeholder="BIC (8 or 11 chars)"
              maxLength={11}
            />
          )}

          {activeOption === 'K' && (
            <input
              className={inputClass}
              aria-label={`${resolvedLabel} Account`}
              spellCheck={false}
              autoCorrect="off"
              value={value?.account ?? ''}
              onChange={(e) =>
                updateValue({
                  account: e.target.value.slice(0, 34) || undefined,
                })
              }
              placeholder="Optional Account (max 34 chars)"
              maxLength={34}
            />
          )}

          {activeOption === 'F' && (
            <input
              className={inputClass}
              aria-label={`${resolvedLabel} Party Identifier`}
              spellCheck={false}
              autoCorrect="off"
              value={value?.party_identifier ?? ''}
              onChange={(e) =>
                updateValue({
                  party_identifier: e.target.value.slice(0, 35),
                })
              }
              placeholder="Party Identifier (e.g. /12345678)"
              maxLength={35}
            />
          )}
        </div>

        {activeOption === 'A' && (
          <input
            className={`${inputClass} text-sm`}
            aria-label={`${resolvedLabel} Account / Party Identifier`}
            spellCheck={false}
            autoCorrect="off"
            value={value?.party_identifier ?? ''}
            onChange={(e) =>
              updateValue({
                party_identifier: e.target.value.slice(0, 34) || undefined,
              })
            }
            placeholder="Optional Account / Party Identifier (max 34 chars)"
            maxLength={34}
          />
        )}

        {(activeOption === 'K' || activeOption === 'F') && (
          <textarea
            className={`${inputClass} min-h-[84px] text-sm`}
            aria-label={`${resolvedLabel} Name and Address`}
            spellCheck={false}
            autoCorrect="off"
            value={Array.isArray(value?.name_and_address) ? value.name_and_address.join('\n') : ''}
            onChange={(e) =>
              updateValue({
                name_and_address: e.target.value.split('\n').slice(0, 4),
              })
            }
            placeholder={
              activeOption === 'F'
                ? 'Structured lines (up to 4 lines, e.g. ACME CORP)'
                : 'Name and Address (up to 4 lines, max 35 chars each)'
            }
          />
        )}
      </div>
    </FieldWrapper>
  );
}

/**
 * SWIFT Field 59 (Beneficiary Customer) supporting 59 (NoOption), 59A, 59F.
 * Shared by MT103 and MT202 COV (Sequence B).
 */
export function BeneficiaryCustomerInput({
  label,
  required,
  container,
  onChangeContainer,
}: CustomerPartyInputProps) {
  const { t } = useI18n();
  const resolvedLabel = label ?? t.party.beneficiaryCustomerDefault;
  const selectId = useId();
  const activeOption: BeneficiaryOption | 'NONE' =
    container['59'] !== undefined
      ? 'NO_OPT'
      : container['59A'] !== undefined
        ? 'A'
        : container['59F'] !== undefined
          ? 'F'
          : required
            ? 'NO_OPT'
            : 'NONE';

  const activeKey =
    activeOption === 'NONE' ? null : activeOption === 'NO_OPT' ? '59' : `59${activeOption}`;
  const value = activeKey ? container[activeKey] : undefined;

  const switchOption = (nextOpt: BeneficiaryOption | 'NONE') => {
    const next = { ...container };
    delete next['59'];
    delete next['59A'];
    delete next['59F'];
    if (nextOpt === 'NO_OPT') {
      next['59'] = { name_and_address: [''] };
    } else if (nextOpt === 'A') {
      next['59A'] = { bic: '' };
    } else if (nextOpt === 'F') {
      next['59F'] = { name_and_address: [''] };
    }
    onChangeContainer(next);
  };

  const updateValue = (patch: Record<string, any>) => {
    if (!activeKey) return;
    const nextVal: Record<string, any> = { ...(value ?? {}), ...patch };
    if ((activeOption === 'NO_OPT' || activeOption === 'A') && !nextVal.account) {
      delete nextVal.account;
    }
    if (activeOption === 'F' && !nextVal.party_identifier) {
      delete nextVal.party_identifier;
    }
    onChangeContainer({
      ...container,
      [activeKey]: nextVal,
    });
  };

  return (
    <FieldWrapper
      tag={activeKey ?? '59a'}
      label={resolvedLabel}
      required={required}
      hint="59 / 59A / 59F"
      htmlFor={selectId}
    >
      <div className="space-y-2">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <select
            id={selectId}
            className={activeOption === 'NONE' ? selectClass : `${selectClass} sm:!w-44 shrink-0`}
            value={activeOption}
            onChange={(e) => switchOption(e.target.value as BeneficiaryOption | 'NONE')}
          >
            {!required && <option value="NONE">{t.common.unused}</option>}
            <option value="NO_OPT">59 (Account + Name)</option>
            <option value="A">59A (Account + BIC)</option>
            <option value="F">59F (Structured Party)</option>
          </select>

          {activeOption === 'NO_OPT' && (
            <input
              className={inputClass}
              aria-label={`${resolvedLabel} Account / IBAN`}
              spellCheck={false}
              autoCorrect="off"
              value={value?.account ?? ''}
              onChange={(e) =>
                updateValue({
                  account: e.target.value.slice(0, 34) || undefined,
                })
              }
              placeholder="Optional Account / IBAN (max 34 chars)"
              maxLength={34}
            />
          )}

          {activeOption === 'A' && (
            <input
              className={inputClass}
              aria-label={`${resolvedLabel} BIC`}
              spellCheck={false}
              autoCorrect="off"
              value={value?.bic ?? ''}
              onChange={(e) =>
                updateValue({
                  bic: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11),
                })
              }
              placeholder="BIC (8 or 11 chars)"
              maxLength={11}
            />
          )}

          {activeOption === 'F' && (
            <input
              className={inputClass}
              aria-label={`${resolvedLabel} Party Identifier`}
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
          )}
        </div>

        {activeOption === 'A' && (
          <input
            className={`${inputClass} text-sm`}
            aria-label={`${resolvedLabel} Account / IBAN`}
            spellCheck={false}
            autoCorrect="off"
            value={value?.account ?? ''}
            onChange={(e) =>
              updateValue({
                account: e.target.value.slice(0, 34) || undefined,
              })
            }
            placeholder="Optional Account / IBAN (max 34 chars)"
            maxLength={34}
          />
        )}

        {(activeOption === 'NO_OPT' || activeOption === 'F') && (
          <textarea
            className={`${inputClass} min-h-[84px] text-sm`}
            aria-label={`${resolvedLabel} Name and Address`}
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
      </div>
    </FieldWrapper>
  );
}
