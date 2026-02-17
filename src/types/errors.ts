import { z } from 'zod';

// Base error types
export enum ErrorCode {
  // Validation Errors
  INVALID_REQUEST = 'INVALID_REQUEST',
  INVALID_ADDRESS = 'INVALID_ADDRESS',
  INVALID_PACKAGE = 'INVALID_PACKAGE',
  
  // Authentication Errors
  AUTH_TOKEN_EXPIRED = 'AUTH_TOKEN_EXPIRED',
  AUTH_INVALID_CREDENTIALS = 'AUTH_INVALID_CREDENTIALS',
  AUTH_TOKEN_ACQUISITION_FAILED = 'AUTH_TOKEN_ACQUISITION_FAILED',
  
  // API Errors  
  CARRIER_API_ERROR = 'CARRIER_API_ERROR',
  CARRIER_RATE_LIMIT = 'CARRIER_RATE_LIMIT',
  CARRIER_SERVICE_UNAVAILABLE = 'CARRIER_SERVICE_UNAVAILABLE',
  
  // Network Errors
  NETWORK_TIMEOUT = 'NETWORK_TIMEOUT',
  NETWORK_CONNECTION_FAILED = 'NETWORK_CONNECTION_FAILED',
  
  // Service Errors
  SERVICE_UNAVAILABLE = 'SERVICE_UNAVAILABLE',
  UNKNOWN_ERROR = 'UNKNOWN_ERROR'
}

export const ErrorDetailsSchema = z.object({
  field: z.string().optional(),
  value: z.unknown().optional(),
  constraint: z.string().optional()
});

export type ErrorDetails = z.infer<typeof ErrorDetailsSchema>;

export const ServiceErrorSchema = z.object({
  code: z.nativeEnum(ErrorCode),
  message: z.string(),
  details: z.array(ErrorDetailsSchema).optional(),
  cause: z.unknown().optional(),
  timestamp: z.string(),
  requestId: z.string().optional(),
  retryable: z.boolean().default(false)
});

export type ServiceError = z.infer<typeof ServiceErrorSchema>;

// Custom error class for the service
export class CarrierIntegrationError extends Error {
  public readonly code: ErrorCode;
  public readonly details: ErrorDetails[] | undefined;
  public readonly cause: unknown;
  public readonly timestamp: string;
  public readonly requestId: string | undefined;
  public readonly retryable: boolean;

  constructor(props: Omit<ServiceError, 'timestamp'> & { timestamp?: string }) {
    super(props.message);
    this.name = 'CarrierIntegrationError';
    this.code = props.code;
    this.details = props.details;
    this.cause = props.cause;
    this.timestamp = props.timestamp || new Date().toISOString();
    this.requestId = props.requestId;
    this.retryable = props.retryable || false;
  }

  toServiceError(): ServiceError {
    return {
      code: this.code,
      message: this.message,
      details: this.details,
      cause: this.cause,
      timestamp: this.timestamp,
      requestId: this.requestId,
      retryable: this.retryable
    };
  }

  static fromError(error: unknown, code?: ErrorCode, requestId?: string): CarrierIntegrationError {
    if (error instanceof CarrierIntegrationError) {
      return error;
    }

    const message = error instanceof Error ? error.message : 'Unknown error occurred';
    return new CarrierIntegrationError({
      code: code || ErrorCode.UNKNOWN_ERROR,
      message,
      cause: error,
      requestId,
      retryable: false
    });
  }
}