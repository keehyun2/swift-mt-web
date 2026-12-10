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

export interface SwiftMessagePayload {
  basic_header: BasicHeader;
  application_header: ApplicationHeader;
  user_header?: Record<string, unknown>;
  trailer?: Record<string, unknown>;
  message_type: string;
  fields: Record<string, any>;
}
