import 'server-only'

import { Contract, HDNodeWallet, JsonRpcProvider /*, parseUnits */ } from 'ethers';

export const dynamic = 'force-dynamic';
const rpcUrl = `${process.env.ALCHEMY_ENDPOINT}/${process.env.ALCHEMY_API_KEY}`;

export async function GET() {
  // From your login session, never from the request body or URL
  // const index = await getUserIndex(); // you supply this

  const address = HDNodeWallet.fromExtendedKey(process.env.XPUB!)
    .deriveChild(1).address;

  const usdt = new Contract(
    process.env.USDT_ADDRESS!,
    ['function balanceOf(address) view returns (uint256)'],
    new JsonRpcProvider(rpcUrl),
  );
  const balance: bigint = await usdt.balanceOf(address, { blockTag: 'latest' });

  const price = "10"; // USDT
  return Response.json({ address, amount: price, balance: balance.toString(), /* paid: balance >= parseUnits(price, 6) */ });
}
