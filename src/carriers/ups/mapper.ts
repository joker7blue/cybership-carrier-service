import { 
  RateRequest, 
  RateResponse, 
  RateQuote, 
  Address, 
  Package,
  ServiceLevel,
  Money
} from '../../types/index';

import {
  UpsRateRequest,
  UpsRateResponse,
  UpsAddress,
  UpsPackage,
  UpsRatedShipment,
  UpsShipment
} from './types';

import { CarrierIntegrationError, ErrorCode } from '../../types/errors';

// UPS Service codes mapping
const UPS_SERVICE_CODES: Record<string, { name: string; deliveryType: 'STANDARD' | 'EXPRESS' | 'OVERNIGHT' | 'GROUND' }> = {
  '01': { name: 'UPS Next Day Air', deliveryType: 'OVERNIGHT' },
  '02': { name: 'UPS 2nd Day Air', deliveryType: 'EXPRESS' },
  '03': { name: 'UPS Ground', deliveryType: 'GROUND' },
  '07': { name: 'UPS Worldwide Express', deliveryType: 'EXPRESS' },
  '08': { name: 'UPS Worldwide Expedited', deliveryType: 'EXPRESS' },
  '11': { name: 'UPS Standard', deliveryType: 'STANDARD' },
  '12': { name: 'UPS 3 Day Select', deliveryType: 'STANDARD' },
  '13': { name: 'UPS Next Day Air Saver', deliveryType: 'OVERNIGHT' },
  '14': { name: 'UPS Next Day Air Early AM', deliveryType: 'OVERNIGHT' },
  '54': { name: 'UPS Worldwide Express Plus', deliveryType: 'EXPRESS' },
  '59': { name: 'UPS 2nd Day Air AM', deliveryType: 'EXPRESS' },
  '65': { name: 'UPS Saver', deliveryType: 'EXPRESS' }
};

export class UpsRateMapper {
  
  static mapToUpsRequest(request: RateRequest, requestId?: string): UpsRateRequest {
    try {
      const shipment: UpsShipment = {
        Shipper: {
          Name: request.origin.name,
          Address: this.mapToUpsAddress(request.origin)
        },
        ShipTo: {
          Name: request.destination.name,
          Address: this.mapToUpsAddress(request.destination)
        },
        Service: request.serviceLevel ? 
          { Code: this.getUpsServiceCode(request.serviceLevel) } :
          { Code: '03' }, // Default to UPS Ground
        Package: request.packages.map(pkg => this.mapToUpsPackage(pkg))
      };

      // Add rating options for better pricing
      if (!request.serviceLevel) {
        shipment.ShipmentRatingOptions = {
          NegotiatedRatesIndicator: '1'
        };
      }

      return {
        RateRequest: {
          Request: {
            RequestOption: request.serviceLevel ? 'Rate' : 'Shop',
            ...(requestId && { TransactionReference: { CustomerContext: requestId } })
          },
          Shipment: shipment
        }
      };

    } catch (error) {
      throw new CarrierIntegrationError({
        code: ErrorCode.INVALID_REQUEST,
        message: 'Failed to map request to UPS format',
        cause: error,
        retryable: false
      });
    }
  }

  static mapFromUpsResponse(upsResponse: UpsRateResponse, originalRequest: RateRequest): RateResponse {
    try {
      const responseData = upsResponse.RateResponse;
      const requestId = responseData.Response.TransactionReference?.CustomerContext || 'unknown';

      // Handle both single and multiple rated shipments
      const ratedShipments: UpsRatedShipment[] = Array.isArray(responseData.RatedShipment)
        ? responseData.RatedShipment
        : responseData.RatedShipment ? [responseData.RatedShipment] : [];

      const quotes: RateQuote[] = ratedShipments.map(shipment => 
        this.mapToRateQuote(shipment, originalRequest)
      );

      return {
        requestId,
        quotes,
        timestamp: new Date().toISOString(),
        metadata: {
          currency: quotes[0]?.totalCost.currency || 'USD',
          requestedServiceLevel: originalRequest.serviceLevel,
          packageCount: originalRequest.packages.length
        }
      };

    } catch (error) {
      throw new CarrierIntegrationError({
        code: ErrorCode.CARRIER_API_ERROR,
        message: 'Failed to parse UPS response',
        cause: error,
        retryable: false
      });
    }
  }

  private static mapToUpsAddress(address: Address): UpsAddress {
    const addressLines = [address.streetAddress1];
    if (address.streetAddress2) {
      addressLines.push(address.streetAddress2);
    }

    return {
      AddressLine: addressLines,
      City: address.city,
      StateProvinceCode: address.stateProvince,
      PostalCode: address.postalCode,
      CountryCode: address.country
    };
  }

  private static mapToUpsPackage(pkg: Package): UpsPackage {
    // Map weight unit
    const weightUnitCode = pkg.weight.unit === 'KG' ? 'KGS' : 'LBS';
    
    // Map dimension unit  
    const dimensionUnitCode = pkg.dimensions.unit;

    const upsPackage: UpsPackage = {
      PackagingType: {
        Code: '02', // Customer Supplied Package
        Description: 'Package'
      },
      PackageWeight: {
        UnitOfMeasurement: { Code: weightUnitCode },
        Weight: pkg.weight.value.toString()
      }
    };

    // Add dimensions
    upsPackage.Dimensions = {
      UnitOfMeasurement: { Code: dimensionUnitCode },
      Length: pkg.dimensions.length.toString(),
      Width: pkg.dimensions.width.toString(),
      Height: pkg.dimensions.height.toString()
    };

    // Add declared value if specified
    if (pkg.declaredValue) {
      upsPackage.PackageServiceOptions = {
        DeclaredValue: {
          CurrencyCode: pkg.declaredValue.currency,
          MonetaryValue: pkg.declaredValue.amount.toString()
        }
      };
    }

    return upsPackage;
  }

  private static mapToRateQuote(shipment: UpsRatedShipment, originalRequest: RateRequest): RateQuote {
    const serviceCode = shipment.Service.Code;
    const serviceInfo = UPS_SERVICE_CODES[serviceCode];
    
    if (!serviceInfo) {
      throw new CarrierIntegrationError({
        code: ErrorCode.CARRIER_API_ERROR,
        message: `Unknown UPS service code: ${serviceCode}`,
        retryable: false
      });
    }

    const totalCost: Money = {
      amount: parseFloat(shipment.TotalCharges.MonetaryValue),
      currency: shipment.TotalCharges.CurrencyCode
    };

    const baseRate: Money = {
      amount: parseFloat(shipment.TransportationCharges.MonetaryValue),
      currency: shipment.TransportationCharges.CurrencyCode
    };

    const serviceLevel: ServiceLevel = {
      code: serviceCode,
      name: shipment.Service.Description || serviceInfo.name,
      deliveryType: serviceInfo.deliveryType
    };

    // Calculate surcharges
    const surcharges = [];
    if (shipment.ServiceOptionsCharges) {
      const surchargeAmount = parseFloat(shipment.ServiceOptionsCharges.MonetaryValue);
      if (surchargeAmount > 0) {
        surcharges.push({
          name: 'Service Options',
          amount: {
            amount: surchargeAmount,
            currency: shipment.ServiceOptionsCharges.CurrencyCode
          },
          description: 'Additional service charges'
        });
      }
    }

    const quote: RateQuote = {
      carrierId: 'ups',
      carrierName: 'UPS',
      serviceLevel,
      totalCost,
      baseRate,
      surcharges,
      guaranteedDelivery: !!shipment.GuaranteedDelivery
    };

    // Add delivery information if available
    if (shipment.GuaranteedDelivery) {
      const transitDays = parseInt(shipment.GuaranteedDelivery.BusinessDaysInTransit);
      quote.transitTime = {
        days: transitDays,
        description: `${transitDays} business day${transitDays !== 1 ? 's' : ''}`
      };

      // Estimate delivery date (simple calculation)
      if (!isNaN(transitDays)) {
        const estimatedDate = new Date();
        estimatedDate.setDate(estimatedDate.getDate() + transitDays);
        quote.estimatedDeliveryDate = estimatedDate.toISOString();
      }
    }

    return quote;
  }

  private static getUpsServiceCode(serviceLevel: ServiceLevel): string {
    // If the service level already has a UPS code, use it
    if (UPS_SERVICE_CODES[serviceLevel.code]) {
      return serviceLevel.code;
    }

    // Otherwise, map by delivery type
    switch (serviceLevel.deliveryType) {
      case 'OVERNIGHT': return '01'; // Next Day Air
      case 'EXPRESS': return '02';   // 2nd Day Air
      case 'GROUND': return '03';    // Ground
      case 'STANDARD': return '11';  // Standard
      default: return '03';          // Default to Ground
    }
  }
}