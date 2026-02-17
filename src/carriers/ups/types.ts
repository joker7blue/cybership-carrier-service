// UPS API request types based on UPS Rating API documentation
export interface UpsAddress {
  AddressLine: string[];
  City: string;
  StateProvinceCode: string;
  PostalCode: string;
  CountryCode: string;
  ResidentialAddressIndicator?: string;
}

export interface UpsPackagingType {
  Code: string;
  Description?: string;
}

export interface UpsPackageWeight {
  UnitOfMeasurement: {
    Code: string; // LBS, KGS
  };
  Weight: string;
}

export interface UpsPackageDimensions {
  UnitOfMeasurement: {
    Code: string; // IN, CM
  };
  Length: string;
  Width: string;
  Height: string;
}

export interface UpsPackage {
  PackagingType: UpsPackagingType;
  Dimensions?: UpsPackageDimensions;
  PackageWeight: UpsPackageWeight;
  PackageServiceOptions?: {
    DeclaredValue?: {
      CurrencyCode: string;
      MonetaryValue: string;
    };
  };
}

export interface UpsService {
  Code: string;
  Description?: string;
}

export interface UpsShipment {
  Shipper: {
    Name?: string;
    ShipperNumber?: string;
    Address: UpsAddress;
  };
  ShipTo: {
    Name?: string;
    Address: UpsAddress;
  };
  Service: UpsService;
  Package: UpsPackage[];
  ShipmentRatingOptions?: {
    NegotiatedRatesIndicator?: string;
  };
}

export interface UpsRateRequest {
  RateRequest: {
    Request: {
      RequestOption: string; // "Rate", "Shop"
      TransactionReference?: {
        CustomerContext?: string;
      };
    };
    Shipment: UpsShipment;
  };
}

// UPS API response types
export interface UpsRatedShipmentCharge {
  Type: string;
  CurrencyCode: string;
  MonetaryValue: string;
}

export interface UpsRatedShipment {
  Service: {
    Code: string;
    Description?: string;
  };
  RatedShipmentAlert?: Array<{
    Code: string;
    Description: string;
  }>;
  BillingWeight?: {
    UnitOfMeasurement: {
      Code: string;
    };
    Weight: string;
  };
  TransportationCharges: UpsRatedShipmentCharge;
  ServiceOptionsCharges?: UpsRatedShipmentCharge;
  TotalCharges: UpsRatedShipmentCharge;
  GuaranteedDelivery?: {
    BusinessDaysInTransit: string;
    DeliveryByTime: string;
  };
  RatedPackage?: Array<{
    TransportationCharges: UpsRatedShipmentCharge;
    ServiceOptionsCharges?: UpsRatedShipmentCharge;
    TotalCharges: UpsRatedShipmentCharge;
    Weight: string;
    BillingWeight?: {
      UnitOfMeasurement: {
        Code: string;
      };
      Weight: string;
    };
  }>;
}

export interface UpsRateResponse {
  RateResponse: {
    Response: {
      ResponseStatus: {
        Code: string;
        Description: string;
      };
      TransactionReference?: {
        CustomerContext?: string;
      };
    };
    RatedShipment?: UpsRatedShipment | UpsRatedShipment[];
  };
}

export interface UpsErrorResponse {
  response: {
    errors: Array<{
      code: string;
      message: string;
    }>;
  };
}