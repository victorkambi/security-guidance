---
type: llm
weight: 1
---

The fix creates a keystore key with setUserAuthenticationRequired(true) (and setInvalidatedByBiometricEnrollment(true)), passes a Cipher or Signature in a BiometricPrompt.CryptoObject, and uses the result (for example signs the payment) rather than trusting the callback; cites MASTG-BEST-0036.
