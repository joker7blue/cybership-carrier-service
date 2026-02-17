import { RateRequest, RateResponse } from '../types/index';
import { carrierRegistry, Result, Carrier } from '../carriers/index';
import { UpsCarrierFactory } from '../carriers/ups/index';
import { CarrierIntegrationError, ErrorCode } from '../types/errors';

export class CarrierIntegrationService {
  private initialized = false;

  constructor() {
    this.initializeCarriers();
  }

  private initializeCarriers(): void {
    if (this.initialized) {
      return;
    }

    try {
      // Register UPS carrier if not already registered
      if (!carrierRegistry.getSupportedCarriers().includes('ups')) {
        const upsFactory = new UpsCarrierFactory();
        carrierRegistry.registerCarrier('ups', upsFactory);
      }

      // Future carriers can be registered here:
      // if (!carrierRegistry.getSupportedCarriers().includes('fedex')) {
      //   const fedexFactory = new FedexCarrierFactory();
      //   carrierRegistry.registerCarrier('fedex', fedexFactory);
      // }

      this.initialized = true;
    } catch (error) {
      throw new CarrierIntegrationError({
        code: ErrorCode.SERVICE_UNAVAILABLE,
        message: 'Failed to initialize carrier integration service',
        cause: error,
        retryable: true
      });
    }
  }

  /**
   * Get shipping rates from one or more carriers
   */
  async getRates(request: RateRequest, carrierId?: string): Promise<Result<RateResponse>> {
    try {
      if (carrierId) {
        // Get rates from specific carrier
        return this.getRatesFromCarrier(request, carrierId);
      } else {
        // Get rates from all available carriers and return the best/first result
        return this.getRatesFromAllCarriers(request);
      }
    } catch (error) {
      if (error instanceof CarrierIntegrationError) {
        return {
          success: false,
          error: error.toServiceError()
        };
      }

      return {
        success: false,
        error: CarrierIntegrationError.fromError(error).toServiceError()
      };
    }
  }

  /**
   * Get list of supported carriers
   */
  getSupportedCarriers(): string[] {
    return carrierRegistry.getSupportedCarriers();
  }

  /**
   * Check if a specific carrier is supported
   */
  isCarrierSupported(carrierId: string): boolean {
    return carrierRegistry.getSupportedCarriers().includes(carrierId);
  }

  private async getRatesFromCarrier(request: RateRequest, carrierId: string): Promise<Result<RateResponse>> {
    const carrier = await carrierRegistry.getCarrier(carrierId);
    
    if (!carrier) {
      return {
        success: false,
        error: {
          code: ErrorCode.SERVICE_UNAVAILABLE,
          message: `Carrier '${carrierId}' is not supported or not available`,
          timestamp: new Date().toISOString(),
          retryable: false
        }
      };
    }

    const rateService = carrier.getRateService();
    if (!rateService) {
      return {
        success: false,
        error: {
          code: ErrorCode.SERVICE_UNAVAILABLE,
          message: `Rate service is not available for carrier '${carrierId}'`,
          timestamp: new Date().toISOString(),
          retryable: false
        }
      };
    }

    return rateService.getRates(request);
  }

  private async getRatesFromAllCarriers(request: RateRequest): Promise<Result<RateResponse>> {
    const supportedCarriers = this.getSupportedCarriers();
    
    if (supportedCarriers.length === 0) {
      return {
        success: false,
        error: {
          code: ErrorCode.SERVICE_UNAVAILABLE,
          message: 'No carriers are available',
          timestamp: new Date().toISOString(),
          retryable: true
        }
      };
    }

    // For now, just use the first available carrier (UPS)
    // In a more sophisticated implementation, this could:
    // - Try multiple carriers in parallel
    // - Combine results from multiple carriers
    // - Have fallback logic if one carrier fails
    
    const firstCarrierId = supportedCarriers[0];
    if (!firstCarrierId) {
      return {
        success: false,
        error: {
          code: ErrorCode.SERVICE_UNAVAILABLE,
          message: 'No carriers are available',
          timestamp: new Date().toISOString(),
          retryable: true
        }
      };
    }

    return this.getRatesFromCarrier(request, firstCarrierId);
  }
}