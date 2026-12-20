export interface ScenarioInfo {
  id: string;
  name: string;
  description: string;
}

export interface MessageSpec {
  code: string;
  number: string;
  title: string;
  description: string;
  category: string;
  scenarios: ScenarioInfo[];
}

export interface ValidationIssue {
  code: string;
  field?: string | null;
  message: string;
}

export interface ValidationSummary {
  is_valid: boolean;
  errors: ValidationIssue[];
  warnings: string[];
}

export interface SampleResponse {
  message_type: string;
  scenario: string;
  data: SwiftMessagePayload;
  fin: string;
  validation: ValidationSummary;
}

export interface GenerateResponse {
  message_type: string;
  fin: string;
  normalized: SwiftMessagePayload;
  validation: ValidationSummary;
}

export interface ValidateResponse {
  message_type: string;
  validation: ValidationSummary;
}

export interface ParseResponse {
  message_type: string;
  code: string;
  data: SwiftMessagePayload;
  validation: ValidationSummary;
}

export interface ApiErrorBody {
  error: string;
  message: string;
  field_path?: string;
}

export interface BasicHeader {
  application_id: string;
  service_id: string;
  logical_terminal: string;
  sender_bic: string;
  session_number: string;
  sequence_number: string;
}

export interface ApplicationHeader {
  direction: string;
  message_type: string;
  destination_address: string;
  receiver_bic: string;
  priority: string;
}

/**
 * Block 3 (User Header) — JSON keys mirror `swift_mt_message::headers::UserHeader`.
 * Index signature preserves Block 3 tags the form does not edit (423, 106, 424, 165, 433, 434, ...)
 * so roundtripping parsed FIN messages never drops them.
 */
export interface UserHeader {
  /** Tag 103 — Service Identifier (3!a, FINcopy) */
  service_identifier?: string;
  /** Tag 113 — Banking Priority (4!x) */
  banking_priority?: string;
  /** Tag 108 — Message User Reference / MUR (16!x) */
  message_user_reference?: string;
  /** Tag 119 — Validation Flag (8c: STP, REMIT, RFDD, COV) */
  validation_flag?: string;
  /** Tag 111 — Service Type Identifier (3!n) */
  service_type_identifier?: string;
  /** Tag 121 — UETR, Unique End-to-End Transaction Reference (UUID) */
  unique_end_to_end_reference?: string;
  /** Tag 115 — Addressee Information (32x, FINcopy) */
  addressee_information?: string;
  /** Tag 424 — Related Reference (16x, MIRS) */
  related_reference?: string;
  [key: string]: unknown;
}

export interface SwiftMessagePayload {
  basic_header: BasicHeader;
  application_header: ApplicationHeader;
  user_header?: UserHeader;
  trailer?: Record<string, unknown>;
  message_type: string;
  fields: Record<string, any>;
}
