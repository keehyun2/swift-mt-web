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
  mx_equivalent?: MxEquivalentSpec;
}

/** ISO 20022 MX (CBPR+) equivalent metadata for an MT message type. */
export interface MxEquivalentSpec {
  /** Short MX family code, e.g. "pacs.008" */
  code: string;
  /** Canonical CBPR+ message definition, e.g. "pacs.008.001.08" */
  message_definition: string;
  /** ISO 20022 message name, e.g. "FIToFICustomerCreditTransfer" */
  name: string;
  /** Whether the message supports the COV variant (MT202 COV -> pacs.009 COV) */
  supports_cov: boolean;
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

/** A single field correspondence between an MT message and its MX representation. */
export interface MxFieldMapping {
  id: string;
  /** MT tag, e.g. "20", "32A", "50K", "61[1]", "Block1", "Block3:121" */
  mt_tag: string;
  mt_label: string;
  mt_value: string;
  /** ISO 20022 XPath, e.g. "CdtTrfTxInf/PmtId/InstrId" */
  mx_path: string;
  /** Leaf XML tag name, e.g. "InstrId" (used for UI highlight) */
  mx_element: string;
  mx_value: string;
  /** "mapped" | "derived" | "lossy" */
  status: 'mapped' | 'derived' | 'lossy' | string;
  note?: string | null;
}

/** Response for `POST /api/v1/messages/{mt}/to-mx`. */
export interface ToMxResponse {
  mt_code: string;
  mx_type: string;
  mx_definition: string;
  mx_namespace: string;
  app_hdr_definition: string;
  fin: string;
  xml: string;
  mappings: MxFieldMapping[];
  warnings: string[];
  validation: ValidationSummary;
}

/** Request body for `POST /api/v1/mx/parse`. */
export interface MxParseRequest {
  xml: string;
  target_mt?: string;
}

/** Response for `POST /api/v1/mx/parse`. */
export interface MxParseResponse {
  mx_type: string;
  mx_definition: string;
  mt_code: string;
  data: SwiftMessagePayload;
  fin: string;
  validation: ValidationSummary;
  mappings: MxFieldMapping[];
  warnings: string[];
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
