import 'server-only'

import { Contract, HDNodeWallet, JsonRpcProvider /*, parseUnits */ } from 'ethers';

export const dynamic = 'force-dynamic';
const rpcUrl = `${process.env.ALCHEMY_ENDPOINT}/${process.env.ALCHEMY_API_KEY}`;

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

  const address = HDNodeWallet.fromExtendedKey(xpub)
    .deriveChild(index).address;

  const usdt = new Contract(
    process.env.USDT_ADDRESS!,
    ['function balanceOf(address) view returns (uint256)'],
    new JsonRpcProvider(rpcUrl),
  );
  const balance: bigint = await usdt.balanceOf(address, { blockTag: 'latest' });

  const price = "10"; // USDT
  return Response.json({ address, amount: price, balance: balance.toString(), /* paid: balance >= parseUnits(price, 6) */ });
}
