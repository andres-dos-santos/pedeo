import { otpEmail } from '../domain/otp-email.ts'

export type OtpRequestedEvent = {
  type: 'otp.requested.v1'
  payload: { email: string }
}

export interface OtpOutbox {
  enqueue(event: OtpRequestedEvent): Promise<void>
}

export class RequestOtp {
  private readonly outbox: OtpOutbox

  constructor(outbox: OtpOutbox) {
    this.outbox = outbox
  }

  async execute(email: string): Promise<void> {
    const address = otpEmail(email)

    await this.outbox.enqueue({
      type: 'otp.requested.v1',
      payload: { email: address }
    })
  }
}
