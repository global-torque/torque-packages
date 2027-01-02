# @global-torque/domain-types

Pure investment-domain TypeScript contracts shared by apps and packages.

## Ownership

This package owns DTOs, status constants, request/response shapes, and data-shape contracts that are safe to consume from any TypeScript runtime.

## Allowed Dependencies

- TypeScript standard library types.
- Other pure type packages, after dependency direction is reviewed.

## Forbidden Dependencies

- Vue, Pinia, Vue Router, or browser-only globals.
- `import.meta.env` or application runtime config.
- `@global-torque/ui-kit`, `@global-torque/ui-primitives`, or investment runtime/data packages.
- App route names unless they are explicitly accepted as cross-app contracts.

## Public Exports

- `accreditationTypes`: accreditation status constants and raw accreditation response shapes. `reasonable_belief` is distinct from verified `approved` status.
- `analyticsTypes`: analytics DTOs, log levels, client contracts, frontend
  service labels, and client error context shapes.
- `authConstants`: Ory self-service API endpoint path constants and AAL2 query contract.
- `authTypes`: Ory session, flow, logout, native auth, schema, and error DTOs;
  identity traits allow flat `first_name`/`last_name` and optional nested `name`.
  Ory identity address arrays and state-change metadata are optional, and device
  metadata can be omitted or explicitly null.
- `blogTypes`: public invest content metadata contracts and reviewed content-link slug constants.
- `distributionsTypes`: distribution response and formatted distribution contracts.
- `esignTypes`: e-signature request/response contracts.
- `evmTypes`: EVM wallet, transaction, authorization, withdraw, exchange, Earn-overlay, and normalized realtime operation-progress contracts. Receipt execution status values are `unknown`, `success`, and `reverted`; `success` is the canonical accepted value.
- `filerTypes`: filer item and sign-url response contracts.
- `investmentTypes`: investment status constants, request/response shapes, document contracts, and formatted investment contracts.
- `kycTypes`: KYC status constants and raw KYC response/launch contracts.
- `notificationsTypes`: notification payload, token, data-field, EVM progress evidence, and formatted notification contracts.
- `offerTypes`: offer status constants, offer response/comment payload contracts, and formatted offer contracts. `IOffer.valuation`, `IOffer.amount_raised`, and `IOffer.target_raise` are exact decimal strings. `IOffer.reg_type`, `IOffer.offer_jurisdiction`, and `IOffer.offering_mode` are ordered `string[]` fields under their existing names. Offer comments use the generic `offer.offer` target with a string `object_id` and render the required `author` name.
- `profilesTypes`: profile/user/background-information request and response contracts. Formatted profiles expose `isAccreditationReasonableBelief` separately from `isAccreditationApproved`.
- `profileTypes`: stable investment profile type constants and unions.
- `redemptionDigest`: Global Torque Canonical JSON Grammar v1 encoding, SHA-256 helpers, and
  the typed `CanonicalJsonError` validation contract.
- `redemptionLifecycleTypes`: typed redemption business/protocol statuses,
  vault lifecycle reasons, and exact raw-amount list contracts. The read-only
  lifecycle item intentionally excludes display and operation payloads.
- `settingsTypes`: session activity and formatted session contracts.
- `walletTypes`: custodial wallet status constants, funding-source, wallet, transaction, and Plaid response contracts.
- `vaultTypes`: ERC-7540 deployment, position, redemption, signing, operation,
  and fund-manager fulfillment contracts with exact raw-string amounts.
  Investment deposits require `vault_status` using `InvestmentVaultStatuses`.
  Their `request_effect_id`, `request_effect_state`, and `request_locked_at` fields are removed; redemption and shared lifecycle fields remain unchanged.

## Offer regulatory arrays

`IOffer.reg_type`, `IOffer.offer_jurisdiction`, and `IOffer.offering_mode` keep
their existing field names but are ordered `string[]` values. Array order is
preserved by the package chain. This is a breaking TypeScript shape change for
consumers that read any of these fields as scalars; consumers must select or
iterate values explicitly.

## Example

```ts
import { PROFILE_TYPES, type ProfileType } from '@global-torque/domain-types';
import { AnalyticsLogLevel, type IAnalyticsMessage } from '@global-torque/domain-types/analyticsTypes';
import { InvestKycTypes, type IKycProfile } from '@global-torque/domain-types/kycTypes';

function isEntityProfile(profileType: ProfileType) {
  return profileType === PROFILE_TYPES.ENTITY;
}

const message: Pick<IAnalyticsMessage, 'level' | 'message'> = {
  level: AnalyticsLogLevel.ERROR,
  message: 'Request failed',
};

const kycProfile: Pick<IKycProfile, 'kyc_status'> = {
  kyc_status: InvestKycTypes.pending,
};
```
