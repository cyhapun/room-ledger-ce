/** A request that breaks a business rule. The message is shown to the user. */
export class BillingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BillingError";
  }
}
