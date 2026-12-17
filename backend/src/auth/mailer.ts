const RESEND_API_KEY = process.env['RESEND_API_KEY']
const MAIL_FROM = process.env['MAIL_FROM']

/** Sends the sign-in code through Resend. Without RESEND_API_KEY (dev), logs it instead. */
export async function sendLoginCode(email: string, code: string): Promise<void> {
  if (!RESEND_API_KEY) {
    if (process.env['NODE_ENV'] === 'production') {
      throw new Error('RESEND_API_KEY is not set')
    }
    console.log(`[auth] dev mailer: sign-in code for ${email} is ${code}`)
    return
  }
  if (!MAIL_FROM) throw new Error('MAIL_FROM is not set')

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: MAIL_FROM,
      to: [email],
      subject: `Your sign-in code: ${code}`,
      text: `Your sign-in code is ${code}\n\nIt expires in 15 minutes. If you didn't ask for it, ignore this email.`,
      html: `<p>Your sign-in code is</p><p style="font-size:28px;font-weight:bold;letter-spacing:4px">${code}</p><p>It expires in 15 minutes. If you didn't ask for it, ignore this email.</p>`,
    }),
  })
  if (!res.ok) {
    throw new Error(`Resend responded ${res.status}: ${await res.text()}`)
  }
}
