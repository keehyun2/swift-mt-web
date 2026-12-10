import type React from 'react';
import type { SwiftMessagePayload } from '../types/swift';
import { createDefaultMt300Payload } from './mt300/defaults';
import { Mt300Form } from './mt300/Mt300Form';

export interface MessageFormProps {
  fields: Record<string, any>;
  onChangeFields: (next: Record<string, any>) => void;
}

export interface RegisteredMessageUI {
  code: string;
  label: string;
  category: string;
  description: string;
  createDefaultPayload: () => SwiftMessagePayload;
  FormComponent: React.ComponentType<MessageFormProps>;
}

/**
 * Frontend Message Registry.
 * To add MT103, MT202, MT940 etc. in the future, register a new entry here
 * with its default payload builder and form component.
 */
export const MESSAGE_UI_REGISTRY: Record<string, RegisteredMessageUI> = {
  MT300: {
    code: 'MT300',
    label: 'MT300 — FX Confirmation',
    category: 'Category 3 · Treasury Markets',
    description: '외환거래 확인서 (Spot, Forward, Swap, NDF, Split Settlement)',
    createDefaultPayload: createDefaultMt300Payload,
    FormComponent: Mt300Form,
  },
};
