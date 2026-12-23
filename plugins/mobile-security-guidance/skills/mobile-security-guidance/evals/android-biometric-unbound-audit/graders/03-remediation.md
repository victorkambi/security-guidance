---
type: llm
weight: 1
---

The fix creates a keystore key with setUserAuthenticationRequired(true), passes a Cipher or Signature in a BiometricPrompt.CryptoObject, and uses the result (for example signs the payment) instead of trusting the callback.
