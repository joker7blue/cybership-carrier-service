import { RateRequest, RateResponse, ServiceError } from '../types/index.js';

// Generic result type for operations that can fail
export type Result<T, E = ServiceError> = 
  | { success: true; data: T }
  | { success: false; error: E };

// Base interface for all carrier operations
export interface CarrierOperation {
  readonly carrierId: string;
  readonly operationType: string;
}

// Authentication interface for carriers
export interface CarrierAuth {
  authenticate(): Promise<Result<AuthToken>>;
  refreshToken(token: AuthToken): Promise<Result<AuthToken>>;
  isTokenValid(token: AuthToken): boolean;
}

export interface AuthToken {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  expiresAt: Date;
  scope?: string;
}

// Rate service interface
export interface RateService extends CarrierOperation {
  operationType: 'RATING';
  getRates(request: RateRequest): Promise<Result<RateResponse>>;
}

// Base carrier interface - extensible for other operations
export interface Carrier {
  readonly id: string;
  readonly name: string;
  readonly supportedOperations: string[];
  
  // Core operations
  getRateService(): RateService | undefined;
  
  // Future operations can be added here:
  // getLabelService(): LabelService | undefined;
  // getTrackingService(): TrackingService | undefined;
  // getAddressValidationService(): AddressValidationService | undefined;
}

// Factory interface for creating carrier instances
export interface CarrierFactory {
  createCarrier(config: unknown): Promise<Carrier>;
  getSupportedCarrierId(): string;
}

// Registry for managing multiple carriers
export interface CarrierRegistry {
  registerCarrier(carrierId: string, factory: CarrierFactory): void;
  getCarrier(carrierId: string): Promise<Carrier | undefined>;
  getSupportedCarriers(): string[];
  getAllCarriers(): Promise<Carrier[]>;
}