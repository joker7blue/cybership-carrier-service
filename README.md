# Carrier Integration Service

A TypeScript-based shipping carrier integration service that provides unified rate shopping across multiple carriers. Currently supports UPS Rating API with an extensible architecture for adding additional carriers (FedEx, USPS, DHL) and operations (labeling, tracking, address validation).

## 🏗️ Architecture Overview

### Design Principles

**Extensibility First**: The system is designed using interface segregation and dependency injection patterns to allow new carriers and operations to be added without modifying existing code.

**Domain-Driven Design**: Clear separation between domain models (Address, Package, Rate) and external API formats, with dedicated mappers handling transformations.

**Error-First Approach**: Comprehensive error handling with structured error types, proper HTTP status mapping, and distinguishing between retryable and non-retryable failures.

**Type Safety**: Extensive use of TypeScript interfaces and Zod schemas for both compile-time and runtime validation.

### Key Components

```
src/
├── carriers/          # Carrier abstraction layer
│   ├── interfaces.ts  # Core carrier interfaces
│   ├── base.ts        # Abstract base carrier class
│   ├── registry.ts    # Carrier factory registry
│   └── ups/           # UPS-specific implementation
├── services/          # Application services
├── types/             # Domain models and validation schemas
├── config/            # Configuration management
├── utils/             # Shared utilities (HTTP, logging, retry)
└── test/              # Integration tests with mocks
```

## 🔧 Core Features

### 1. Rate Shopping
- Accepts normalized rate requests (origin, destination, packages)
- Returns structured rate quotes with service levels and pricing
- Supports single carrier or multi-carrier rate shopping
- Automatic service level mapping and pricing normalization

### 2. OAuth Authentication
- UPS OAuth 2.0 client credentials flow implementation
- Automatic token caching and transparent refresh on expiry
- Secure credential management via environment variables
- Authentication abstraction for easy carrier onboarding

### 3. Extensible Architecture
- Interface-based design allows adding new carriers without code changes
- Plugin architecture with carrier registry and factories
- Operation-based extensibility (rating, labeling, tracking, etc.)
- Clean separation between domain logic and external API specifics

### 4. Error Handling
- Structured error types with consistent error codes
- HTTP error mapping with retry logic for transient failures
- Circuit breaker pattern for handling persistent service failures
- Comprehensive logging with request tracing

### 5. Configuration Management
- Type-safe environment variable parsing with validation
- Development, test, and production environment support
- Secure defaults and clear configuration documentation

## 🚀 Getting Started

### Prerequisites
- Node.js 18+ 
- TypeScript 5.0+
- UPS Developer Account (for live API access)

### Installation

```bash
# Clone the repository
git clone <repository-url>
cd carrier-integration-service

# Install dependencies
npm install

# Copy environment template
cp .env.example .env

# Configure your environment variables
# Edit .env with your UPS API credentials
```

### Environment Configuration

Create a `.env` file based on `.env.example`:

```bash
# Required for production
UPS_CLIENT_ID=your_ups_client_id
UPS_CLIENT_SECRET=your_ups_client_secret

# Optional - uses defaults if not set
UPS_API_BASE_URL=https://onlinetools.ups.com/api
UPS_OAUTH_URL=https://onlinetools.ups.com/security/v1/oauth/token
NODE_ENV=development
LOG_LEVEL=info
REQUEST_TIMEOUT=30000
MAX_RETRIES=3
RATE_LIMIT_PER_MINUTE=60
```

### Running the Service

```bash
# Development
npm run dev

# Build for production
npm run build
npm start

# Run demo (copy .env.demo to .env first, works without real API credentials)
cp .env.demo .env
npm run demo

# Run tests
npm test

# Run with coverage
npm run test:coverage

# Linting
npm run lint
npm run lint:fix
```

## 📝 Usage Examples

### Basic Rate Shopping

```typescript
import { CarrierIntegrationService, RateRequest } from 'carrier-integration-service';

const service = new CarrierIntegrationService();

const rateRequest: RateRequest = {
  origin: {
    name: 'Shipper Name',
    streetAddress1: '123 Main St',
    city: 'San Francisco',
    stateProvince: 'CA',
    postalCode: '94105',
    country: 'US'
  },
  destination: {
    name: 'Recipient Name', 
    streetAddress1: '456 Oak Ave',
    city: 'New York',
    stateProvince: 'NY',
    postalCode: '10001',
    country: 'US'
  },
  packages: [{
    dimensions: { length: 12, width: 8, height: 6, unit: 'IN' },
    weight: { value: 5, unit: 'LB' }
  }]
};

// Get rates from all available carriers
const result = await service.getRates(rateRequest);

if (result.success) {
  result.data.quotes.forEach(quote => {
    console.log(`${quote.carrierName} ${quote.serviceLevel.name}: $${quote.totalCost.amount}`);
  });
} else {
  console.error('Rate request failed:', result.error.message);
}
```

### Carrier-Specific Requests

```typescript
// Get rates from UPS only
const upsResult = await service.getRates(rateRequest, 'ups');

// Check carrier availability
if (service.isCarrierSupported('fedex')) {
  // FedEx integration would go here
}
```

### Error Handling

```typescript
const result = await service.getRates(rateRequest);

if (!result.success) {
  const error = result.error;
  
  console.log(`Error ${error.code}: ${error.message}`);
  
  if (error.retryable) {
    // Implement retry logic
    console.log('This error can be retried');
  }
  
  if (error.details) {
    // Handle validation errors
    error.details.forEach(detail => {
      console.log(`Field ${detail.field}: ${detail.constraint}`);
    });
  }
}
```

## 🧪 Testing

The project includes comprehensive integration tests that verify:

- **Request Building**: Ensures domain models are correctly transformed to carrier API formats
- **Response Parsing**: Validates that carrier responses are properly normalized  
- **Authentication Flow**: Tests token acquisition, caching, and refresh logic
- **Error Handling**: Covers various failure scenarios (network, auth, validation, rate limiting)
- **End-to-End Flows**: Complete request lifecycle with stubbed HTTP responses

### Test Structure

```bash
src/test/
├── __tests__/
│   ├── ups-auth.test.ts              # Authentication tests
│   ├── ups-rate-service.test.ts      # Rate service tests
│   └── carrier-integration-service.test.ts  # End-to-end tests
├── mock-http-client.ts               # HTTP client mocking utilities
├── test-data.ts                      # Sample requests and responses
└── setup.ts                         # Test environment setup
```

### Running Tests

```bash
# Run all tests
npm test

# Run specific test file
npm test -- ups-auth.test.ts

# Run with coverage
npm run test:coverage

# Watch mode for development
npm run test:watch
```

## 🔮 Design Decisions

### 1. Interface-Based Architecture

**Decision**: Use interface segregation with separate interfaces for different carrier operations (RateService, LabelService, etc.).

**Rationale**: This allows carriers to implement only the operations they support and makes testing easier through dependency injection.

**Trade-off**: Slightly more complex than a monolithic carrier interface, but provides much better extensibility.

### 2. Result Pattern for Error Handling

**Decision**: Use `Result<T, E>` pattern instead of throwing exceptions for business logic errors.

**Rationale**: Makes error handling explicit and type-safe, reducing surprise exceptions in production.

**Trade-off**: More verbose than exceptions, but provides better error visibility and handling.

### 3. Domain Model Separation

**Decision**: Maintain strict boundaries between internal domain models and external API formats.

**Rationale**: Protects the application from external API changes and allows for clean business logic testing.

**Trade-off**: Requires mapping layer maintenance but provides independence from carrier API evolution.

### 4. Zod for Runtime Validation

**Decision**: Use Zod for both TypeScript types and runtime validation schemas.

**Rationale**: Single source of truth for type definitions with runtime safety for external data.

**Trade-off**: Schema definitions can be verbose but prevent runtime type errors.

### 5. OAuth Token Caching Strategy

**Decision**: Implement in-memory token caching with configurable external cache support.

**Rationale**: Reduces API calls while maintaining simplicity for small deployments and scalability for larger ones.

**Trade-off**: In-memory caching doesn't persist across restarts, but external caching adds complexity.

## 📞 Support and Contributing

### Getting Help

- Review the test files for usage examples
- Check the demo script for complete implementation examples
- Environment configuration issues are usually due to missing `.env` setup

### Contributing Guidelines

1. All new carriers must implement the carrier interfaces
2. Include comprehensive integration tests with realistic mock data
3. Update documentation for any new configuration options
4. Follow existing code style and TypeScript conventions

---

## License

MIT License - see LICENSE file for details.