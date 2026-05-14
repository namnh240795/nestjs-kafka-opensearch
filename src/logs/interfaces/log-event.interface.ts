export interface LogEvent {
  eventId: string;
  source_s: string;        // Source/step name in workflow
  input_s?: string;        // Input data (JSON string)
  output_s?: string;       // Output data (JSON string)
  error_s?: string;        // Error message
  exception_s?: string;    // Exception/stack trace
  timestamp: string;       // ISO 8601
}

export interface LogDocument {
  eventId: string;
  source_s: string;
  input_s?: string;
  output_s?: string;
  error_s?: string;
  exception_s?: string;
  timestamp: string;
}

export interface LogQuery {
  source_s?: string;
  input_s?: string;
  output_s?: string;
  error_s?: string;
  from?: string;
  to?: string;
  search?: string;
  page?: number;
  size?: number;
}

export interface LogSearchResult {
  logs: LogDocument[];
  total: number;
}