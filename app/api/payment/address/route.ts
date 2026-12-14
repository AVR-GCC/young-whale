import 'server-only'

import { HDNodeWallet } from 'ethers'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const indexParam = new URL(request.url).searchParams.get('index')
  const index = Number(indexParam)

  if (!indexParam || !Number.isSafeInteger(index) || index < 0 || index >= 0x80000000) {
    return Response.json({ error: 'Invalid derivation index' }, { status: 400 })
  }

  const xpub = process.env.XPUB
  if (!xpub) {
    return Response.json({ error: 'Payment address is not configured' }, { status: 500 })
  }

  try {
    const address = HDNodeWallet.fromExtendedKey(xpub).deriveChild(index).address
    return Response.json({ address })
  } catch {
    return Response.json({ error: 'Failed to derive payment address' }, { status: 500 })
  }
}
