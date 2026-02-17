import { BaseCarrier } from '../base';
import { RateService, CarrierFactory, Carrier } from '../interfaces';
import { UpsAuth } from './auth';
import { UpsRateService } from './rate-service';
import { AxiosHttpClient } from '../../utils/http-client';
import { config } from '../../config/index';
import { CarrierIntegrationError, ErrorCode } from '../../types/errors';
import { RateRequest, RateResponse } from '../../types/index';

export class UpsCarrier extends BaseCarrier {
  private readonly rateService: UpsRateService;

  constructor() {
    const httpClient = new AxiosHttpClient(config, config.ups.apiBaseUrl);
    const auth = new UpsAuth(httpClient);
    
    super('ups', 'UPS', ['RATING'], auth);
    
    this.rateService = new UpsRateService(httpClient);
  }

  getRateService(): RateService {
    if (!this.supportsOperation('RATING')) {
      throw new CarrierIntegrationError({
        code: ErrorCode.SERVICE_UNAVAILABLE,
        message: 'UPS rating service is not available',
        retryable: false
      });
    }

    // Return a wrapper that handles authentication automatically
    return {
      carrierId: this.rateService.carrierId,
      operationType: this.rateService.operationType,
      getRates: async (request: RateRequest) => {
        try {
          // Get valid auth token
          const authToken = await this.getValidToken();
          
          // Call the rate service with the token
          return this.rateService.getRates(request, authToken);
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
    };
  }

  // Future service methods can be added here:
  // getLabelService(): LabelService | undefined { ... }
  // getTrackingService(): TrackingService | undefined { ... }
  // getAddressValidationService(): AddressValidationService | undefined { ... }
}

export class UpsCarrierFactory implements CarrierFactory {
  getSupportedCarrierId(): string {
    return 'ups';
  }

  async createCarrier(carrierConfig: unknown): Promise<Carrier> {
    // Future: use carrierConfig for carrier-specific configuration
    // For now, UPS config comes from global config
    return new UpsCarrier();
  }
}