import 'server-only'

import { Contract, formatUnits, HDNodeWallet, JsonRpcProvider } from 'ethers';
import { supabaseService } from '@/lib/supabase/service';
import { isPromotionType, PROMOTION_OPTIONS } from '@/shared/promotions';

export const dynamic = 'force-dynamic';
const rpcUrl = `${process.env.ALCHEMY_ENDPOINT}/${process.env.ALCHEMY_API_KEY}`;
const USDT_DECIMALS = 6;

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
    const { data: token, error: tokenError } = await supabaseService
      .from('tokens')
      .select('id')
      .eq('index', index)
      .maybeSingle();

    if (tokenError) {
      console.error('Failed to find token for payment:', tokenError.message);
      return Response.json({ error: 'Failed to check payment' }, { status: 500 });
    }

    let promotion: { type: unknown; amount_paid?: number | string | null } | null = null

    if (token) {
      const { data, error: promotionError } = await supabaseService
        .from('promotions')
        .select('type, amount_paid')
        .eq('token_id', token.id)
        .eq('payment_status', 'pending')
        .maybeSingle();

      if (promotionError) {
        console.error('Failed to find pending promotion:', promotionError.message);
        return Response.json({ error: 'Failed to check payment' }, { status: 500 });
      }

      promotion = data;
    } else {
      const { data, error: promotionError } = await supabaseService
        .from('promotions')
        .select('type, amount_paid')
        .eq('index', index)
        .eq('payment_status', 'pending')
        .maybeSingle();

      if (promotionError) {
        console.error('Failed to find pending promotion:', promotionError.message);
        return Response.json({ error: 'Failed to check payment' }, { status: 500 });
      }

      promotion = data;
    }

    if (!promotion) {
      return Response.json({ error: 'Pending promotion not found' }, { status: 404 });
    }

    const type = promotion.type;
    if (!isPromotionType(type)) {
      console.error('Pending promotion has an invalid type');
      return Response.json({ error: 'Failed to check payment' }, { status: 500 });
    }

    const amountPaid = Number(promotion.amount_paid ?? 0);
    if (!Number.isFinite(amountPaid) || amountPaid < 0) {
      console.error('Pending promotion has an invalid paid amount');
      return Response.json({ error: 'Failed to check payment' }, { status: 500 });
    }

    const address = HDNodeWallet.fromExtendedKey(xpub)
      .deriveChild(index).address;

    const usdt = new Contract(
      process.env.USDT_ADDRESS!,
      ['function balanceOf(address) view returns (uint256)'],
      new JsonRpcProvider(rpcUrl),
    );
    const balance: bigint = await usdt.balanceOf(address, { blockTag: 'latest' });
    const balanceAmount = Number(formatUnits(balance, USDT_DECIMALS));

    if (!Number.isFinite(balanceAmount) || balanceAmount < 0) {
      console.error('Payment address has an invalid balance');
      return Response.json({ error: 'Failed to check payment' }, { status: 500 });
    }

    const amountRemaining = Math.max(PROMOTION_OPTIONS[type].amount - amountPaid - balanceAmount, 0);
    return Response.json({ address, balance: balance.toString(), amountRemaining });
  } catch (error) {
    console.error('Failed to check payment:', error);
    return Response.json({ error: 'Failed to check payment' }, { status: 500 });
  }
}
