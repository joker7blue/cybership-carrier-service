// Main service exports
export * from './services/index';
export * from './types/index';
export * from './config/index';

// Re-export the main service for easy access
export { CarrierIntegrationService } from './services/carrier-integration-service';

// Export common types for consumers
export type {
  RateRequest,
  RateResponse,
  RateQuote,
  Address,
  Package,
  ServiceLevel,
  Money,
  ServiceError
} from './types/index';