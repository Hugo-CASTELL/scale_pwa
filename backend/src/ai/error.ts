/** The provider refused or failed. The message is for the server log, never for the client. */
export class AiError extends Error {
  override name = 'AiError'
}

/** Throws an AiError with the provider's status and body unless the response is a success. */
export async function ensureOk(provider: string, res: Response): Promise<void> {
  if (!res.ok) throw new AiError(`${provider} responded ${res.status}: ${await res.text()}`)
}
