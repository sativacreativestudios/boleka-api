# Boleka API v1 — Authentication & Onboarding Documentation

This document describes the request and response JSON payloads for the Authentication and Onboarding endpoints (Phases 1-6).

## Base URL
All API requests are relative to:
```
/api/v1
```

## Authentication Guards

The API utilizes two distinct authentication guards:
1. **Onboarding Token**: A lightweight custom token (`onboarding_tokens` table) that gates in-progress registrations. Passed via `Authorization: Bearer <onboarding_token>`.
2. **Access Token**: A standard stateless auth token (`auth_access_tokens` table) issued via `@adonisjs/auth` once onboarding is complete. Passed via `Authorization: Bearer <access_token>`.

---

## 1. Authentication Endpoints

### 1.1. User Registration
Register a new user with either a `lender` or `borrower` role.

* **Endpoint**: `POST /auth/register`
* **Auth Guard**: None (Public)
* **Headers**:
  * `Content-Type: application/json`

#### Request Body
```json
{
  "role": "lender",
  "first_name": "Sipho",
  "last_name": "Khumalo",
  "email": "sipho.khumalo@example.com",
  "phone": "+27720000001",
  "id_number": "9001015001083",
  "password": "SecurePassword@123",
  "confirm_password": "SecurePassword@123",
  "township": "Soweto",
  "town": "Johannesburg"
}
```

#### Responses
* **`201 Created`**: OTP dispatched.
  ```json
  {
    "userId": "dc40e228-be3d-4b05-ac97-78ca850a0574",
    "message": "Verification code sent"
  }
  ```
* **`409 Conflict`**: Account already exists.
  ```json
  {
    "error": "conflict",
    "message": "Account already exists",
    "fields": {
      "email": "An account with this email already exists",
      "phone": "An account with this phone number already exists"
    }
  }
  ```
* **`422 Unprocessable Entity`**: Validation failed.
  ```json
  {
    "error": "validation_error",
    "message": "Validation failed",
    "fields": {
      "password": "The password field must be defined"
    }
  }
  ```

---

### 1.2. Verify OTP
Submit the 6-digit OTP code to verify the phone number and receive an onboarding token.

* **Endpoint**: `POST /auth/verify-otp`
* **Auth Guard**: None (Public)
* **Headers**:
  * `Content-Type: application/json`

#### Request Body
```json
{
  "user_id": "dc40e228-be3d-4b05-ac97-78ca850a0574",
  "code": "123456"
}
```

#### Responses
* **`200 OK`**: Code verified, onboarding token returned.
  ```json
  {
    "onboardingToken": "7a3b847a52b54684bc2c1afba57f9c10",
    "currentStep": "personal_details_complete"
  }
  ```
* **`400 Bad Request`**: Code invalid or expired.
  ```json
  {
    "error": "error",
    "message": "Invalid verification code"
  }
  ```
* **`429 Too Many Requests`**: Max verification attempts reached.
  ```json
  {
    "error": "error",
    "message": "Too many failed attempts. Request a new OTP."
  }
  ```

---

### 1.3. Resend OTP
Request a new 6-digit verification code. Resets attempt counters.

* **Endpoint**: `POST /auth/resend-otp`
* **Auth Guard**: None (Public)
* **Headers**:
  * `Content-Type: application/json`

#### Request Body
```json
{
  "user_id": "dc40e228-be3d-4b05-ac97-78ca850a0574"
}
```

#### Responses
* **`200 OK`**: OTP dispatched.
  ```json
  {
    "message": "New verification code sent"
  }
  ```
* **`404 Not Found`**: User not found.
  ```json
  {
    "error": "error",
    "message": "User not found"
  }
  ```

---

### 1.4. User Login
Log in to the system once the onboarding registration is complete.

* **Endpoint**: `POST /auth/login`
* **Auth Guard**: None (Public)
* **Headers**:
  * `Content-Type: application/json`

#### Request Body
```json
{
  "uid": "sipho.khumalo@example.com",
  "password": "SecurePassword@123"
}
```

#### Responses
* **`200 OK`**: Login successful.
  ```json
  {
    "accessToken": "oat_MjQ.MXE0dkxX...",
    "user": {
      "id": "dc40e228-be3d-4b05-ac97-78ca850a0574",
      "first_name": "Sipho",
      "last_name": "Khumalo",
      "email": "sipho.khumalo@example.com",
      "phone": "+27720000001",
      "role": "lender",
      "status": "active",
      "kyc_status": "verified"
    }
  }
  ```
* **`401 Unauthorized`**: Bad credentials or user is still onboarding.
  ```json
  {
    "error": "error",
    "message": "Invalid credentials"
  }
  ```

---

### 1.5. Profile Fetch
Fetch the authenticated user profile joined with their lender/borrower role profile details.

* **Endpoint**: `GET /auth/me`
* **Auth Guard**: Access Token
* **Headers**:
  * `Authorization: Bearer <access_token>`

#### Responses
* **`200 OK` (Lender)**:
  ```json
  {
    "id": "dc40e228-be3d-4b05-ac97-78ca850a0574",
    "firstName": "Sipho",
    "lastName": "Khumalo",
    "email": "sipho.khumalo@example.com",
    "phone": "+27720000001",
    "idNumber": "9001015001083",
    "role": "lender",
    "status": "active",
    "kycStatus": "verified",
    "township": "Soweto",
    "town": "Johannesburg",
    "phoneVerifiedAt": "2026-07-12T15:30:00.000Z",
    "createdAt": "2026-07-12T15:20:00.000Z",
    "updatedAt": "2026-07-12T15:35:00.000Z",
    "lenderProfile": {
      "id": "c1def02c-ba2f-41fa-9361-5ac7b2b23bc6",
      "userId": "dc40e228-be3d-4b05-ac97-78ca850a0574",
      "operatesAs": "individual",
      "businessName": null,
      "ncrNumber": null,
      "kybStatus": "not_applicable",
      "minInterestRate": "5.00",
      "maxInterestRate": "15.00",
      "bio": "Top rate lender",
      "createdAt": "2026-07-12T15:32:00.000Z",
      "updatedAt": "2026-07-12T15:33:00.000Z"
    }
  }
  ```
* **`200 OK` (Borrower)**:
  ```json
  {
    "id": "743b847a-52b5-4684-bc2c-1afba57f9c10",
    "firstName": "Thabo",
    "lastName": "Mokoena",
    "email": "thabo.mokoena@example.com",
    "phone": "+27831230005",
    "idNumber": "9501015001089",
    "role": "borrower",
    "status": "active",
    "kycStatus": "verified",
    "township": null,
    "town": null,
    "phoneVerifiedAt": "2026-07-12T15:45:00.000Z",
    "createdAt": "2026-07-12T15:40:00.000Z",
    "updatedAt": "2026-07-12T15:50:00.000Z",
    "borrowerProfile": {
      "id": "b9d2c0dc-1dd4-4fce-bcb1-116ff55918b3",
      "userId": "743b847a-52b5-4684-bc2c-1afba57f9c10",
      "employmentStatus": "employed",
      "monthlyIncomeEst": "25000.00",
      "createdAt": "2026-07-12T15:47:00.000Z",
      "updatedAt": "2026-07-12T15:47:00.000Z"
    }
  }
  ```

---

## 2. Onboarding Endpoints

### 2.1. Submit KYC Verification
Submit national identity number to initiate background KYC lookup.

* **Endpoint**: `POST /onboarding/kyc`
* **Auth Guard**: Onboarding Token
* **Headers**:
  * `Authorization: Bearer <onboarding_token>`
  * `Content-Type: application/json`

#### Request Body
```json
{
  "id_number": "9001015001083"
}
```

#### Responses
* **`202 Accepted`**: KYC verification initiated.
  ```json
  {
    "status": "pending",
    "message": "KYC check has been submitted and is processing"
  }
  ```
* **`400 Bad Request`**: Active KYC check already exists.
  ```json
  {
    "error": "error",
    "message": "KYC check is already pending or verified"
  }
  ```

---

### 2.2. Poll KYC Status
Check the status of the background KYC identity check.

* **Endpoint**: `GET /onboarding/kyc/status`
* **Auth Guard**: Onboarding Token
* **Headers**:
  * `Authorization: Bearer <onboarding_token>`

#### Responses
* **`200 OK`**: Check status returned.
  ```json
  {
    "status": "verified"
  }
  ```
  *(Status values: `pending`, `verified`, `rejected`)*

---

### 2.3. Resubmit KYC
Resubmit identity details if the previous KYC verification was rejected.

* **Endpoint**: `POST /onboarding/kyc/resubmit`
* **Auth Guard**: Onboarding Token
* **Headers**:
  * `Authorization: Bearer <onboarding_token>`
  * `Content-Type: application/json`

#### Request Body
```json
{
  "id_number": "9001015001085"
}
```

#### Responses
* **`202 Accepted`**: Re-check initiated.
  ```json
  {
    "status": "pending",
    "message": "KYC check has been resubmitted and is processing"
  }
  ```
* **`400 Bad Request`**: Previous check is not in rejected state.
  ```json
  {
    "error": "error",
    "message": "Cannot resubmit unless the current status is rejected"
  }
  ```

---

### 2.4. Fetch Resume Step
Helper hinting the mobile app on which onboarding screen to resume on.

* **Endpoint**: `GET /onboarding/status`
* **Auth Guard**: Onboarding Token
* **Headers**:
  * `Authorization: Bearer <onboarding_token>`

#### Responses
* **`200 OK`**:
  ```json
  {
    "userId": "dc40e228-be3d-4b05-ac97-78ca850a0574",
    "role": "lender",
    "currentStep": "personal_details_complete",
    "kycStatus": "verified"
  }
  ```

---

## 3. Lender Onboarding Continuation

### 3.1. Submit Lender Business Info
Select operating model: individual or NCR business.

* **Endpoint**: `POST /onboarding/lender/business-info`
* **Auth Guard**: Onboarding Token + requireRole('lender')
* **Headers**:
  * `Authorization: Bearer <onboarding_token>`
  * `Content-Type: application/json`

#### Request Body (Individual Path)
```json
{
  "operates_as": "individual"
}
```

#### Request Body (Business Path)
```json
{
  "operates_as": "business",
  "business_name": "Khumalo MicroLending Enterprise",
  "ncr_number": "NCRCP12345"
}
```

#### Responses
* **`201 Created` (Individual)**:
  ```json
  {
    "id": "c1def02c-ba2f-41fa-9361-5ac7b2b23bc6",
    "userId": "dc40e228-be3d-4b05-ac97-78ca850a0574",
    "operatesAs": "individual",
    "businessName": null,
    "ncrNumber": null,
    "kybStatus": "not_applicable"
  }
  ```
* **`201 Created` (Business)**:
  ```json
  {
    "id": "c1def02c-ba2f-41fa-9361-5ac7b2b23bc6",
    "userId": "dc40e228-be3d-4b05-ac97-78ca850a0574",
    "operatesAs": "business",
    "businessName": "Khumalo MicroLending Enterprise",
    "ncrNumber": "NCRCP12345",
    "kybStatus": "pending"
  }
  ```

---

### 3.2. Poll KYB Status
Check background business NCR verification.

* **Endpoint**: `GET /onboarding/lender/kyb/status`
* **Auth Guard**: Onboarding Token + requireRole('lender')
* **Headers**:
  * `Authorization: Bearer <onboarding_token>`

#### Responses
* **`200 OK`**: Status returned.
  ```json
  {
    "status": "verified"
  }
  ```
  *(Status values: `not_applicable`, `pending`, `verified`, `rejected`)*

---

### 3.3. Submit Lender Preferences
Save interest rate rules and service parameters.

* **Endpoint**: `POST /onboarding/lender/preferences`
* **Auth Guard**: Onboarding Token + requireRole('lender')
* **Headers**:
  * `Authorization: Bearer <onboarding_token>`
  * `Content-Type: application/json`

#### Request Body
```json
{
  "min_interest_rate": 5.0,
  "max_interest_rate": 15.0,
  "bio": "Experienced community micro-lender",
  "township": "Soweto",
  "town": "Johannesburg"
}
```

#### Responses
* **`200 OK`**: Preferences updated.
  ```json
  {
    "id": "c1def02c-ba2f-41fa-9361-5ac7b2b23bc6",
    "userId": "dc40e228-be3d-4b05-ac97-78ca850a0574",
    "minInterestRate": "5.00",
    "maxInterestRate": "15.00",
    "bio": "Experienced community micro-lender"
  }
  ```
* **`422 Unprocessable Entity`**: Cost logic check failed (`min > max`).
  ```json
  {
    "error": "validation_error",
    "message": "Validation failed",
    "fields": {
      "min_interest_rate": "min_interest_rate must be less than or equal to max_interest_rate"
    }
  }
  ```

---

### 3.4. Complete Lender Onboarding
Conclude registration gates, delete token, and activate user account.

* **Endpoint**: `POST /onboarding/lender/complete`
* **Auth Guard**: Onboarding Token + requireRole('lender')
* **Headers**:
  * `Authorization: Bearer <onboarding_token>`

#### Responses
* **`200 OK`**: Account activated, access token issued.
  ```json
  {
    "accessToken": "oat_MjQ.MXE0dkxX...",
    "user": {
      "id": "dc40e228-be3d-4b05-ac97-78ca850a0574",
      "first_name": "Sipho",
      "last_name": "Khumalo",
      "email": "sipho.khumalo@example.com",
      "phone": "+27720000001",
      "role": "lender",
      "status": "active",
      "kyc_status": "verified"
    }
  }
  ```
* **`400 Bad Request`**: Identity checks are incomplete.
  ```json
  {
    "error": "error",
    "message": "KYB verification must be verified or not_applicable. Current status: pending"
  }
  ```

---

## 4. Borrower Onboarding Continuation

### 4.1. Submit Borrower Profile
Provide optional demographic data to complete profile.

* **Endpoint**: `POST /onboarding/borrower/profile`
* **Auth Guard**: Onboarding Token + requireRole('borrower')
* **Headers**:
  * `Authorization: Bearer <onboarding_token>`
  * `Content-Type: application/json`

#### Request Body
```json
{
  "employment_status": "employed",
  "monthly_income_est": 15000.5
}
```

#### Responses
* **`201 Created`**:
  ```json
  {
    "id": "b9d2c0dc-1dd4-4fce-bcb1-116ff55918b3",
    "userId": "743b847a-52b5-4684-bc2c-1afba57f9c10",
    "employmentStatus": "employed",
    "monthlyIncomeEst": 15000.5
  }
  ```

---

### 4.2. Complete Borrower Onboarding
Conclude borrower registration gates, activate user account, and issue token.

* **Endpoint**: `POST /onboarding/borrower/complete`
* **Auth Guard**: Onboarding Token + requireRole('borrower')
* **Headers**:
  * `Authorization: Bearer <onboarding_token>`

#### Responses
* **`200 OK`**: Account activated, access token issued.
  ```json
  {
    "accessToken": "oat_MTI.SjF2OExw...",
    "user": {
      "id": "743b847a-52b5-4684-bc2c-1afba57f9c10",
      "first_name": "Thabo",
      "last_name": "Mokoena",
      "email": "thabo.mokoena@example.com",
      "phone": "+27831230005",
      "role": "borrower",
      "status": "active",
      "kyc_status": "verified"
    }
  }
  ```
* **`400 Bad Request`**: Identity checks are incomplete.
  ```json
  {
    "error": "error",
    "message": "KYC verification must be verified. Current status: pending"
  }
  ```
