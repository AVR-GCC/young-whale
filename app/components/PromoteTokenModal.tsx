'use client'

import React, { useEffect, useState } from 'react';
import { ArrowLeft, Pin, Heart, X } from 'lucide-react';
import { SubmitButton } from './SubmitButton';
import { PROMOTION_OPTIONS, type PromotionType } from '@/shared/promotions';

const PAYMENT_POLL_INTERVAL_MS = 5000;

interface PromoteTokenModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectUrl?: string | null;
  tokenIndex?: number | null;
  promotionType?: string | null;
}

export const PromoteTokenContent = ({ projectUrl, tokenIndex, promotionType }: { projectUrl?: string | null; tokenIndex?: number | null; promotionType?: string | null }) => {
  const isPinUpgrade = promotionType === 'pin';
  const [step, setStep] = useState(isPinUpgrade ? 2 : 1);
  const [url, setUrl] = useState('');
  const [email, setEmail] = useState('');
  const [type, setType] = useState<PromotionType | null>(null);
  const [amountRemaining, setAmountRemaining] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [receivingAddress, setReceivingAddress] = useState('');
  const [addressError, setAddressError] = useState(false);

  useEffect(() => {
    if (step !== 3 || type == null) return;

    let active = true;
    let pollTimeout: ReturnType<typeof setTimeout> | undefined;

    const loadAddress = async () => {
      try {
        const params = new URLSearchParams({
          index: String(tokenIndex),
          type,
          email,
          url: projectUrl || url,
        });
        const response = await fetch(`/api/payment/address?${params}`);
        if (!response.ok) throw new Error(`Address request failed with status ${response.status}`);

        const data = await response.json() as {
          address?: string;
          amountRemaining?: unknown;
          index?: unknown;
        };
        if (
          !data.address ||
          typeof data.amountRemaining !== 'number' ||
          !Number.isFinite(data.amountRemaining) ||
          data.amountRemaining < 0 ||
          typeof data.index !== 'number' ||
          !Number.isSafeInteger(data.index) ||
          data.index < 0 ||
          data.index >= 0x80000000
        ) {
          throw new Error('Address response did not include valid promotion details');
        }
        if (active) {
          setReceivingAddress(data.address);
          setAmountRemaining(data.amountRemaining);
          setAddressError(false);
          if (data.amountRemaining === 0) setStep(4);
        }
        return data.index;
      } catch (error) {
        if (active) {
          setAddressError(true);
          console.error('Failed to load payment address:', error);
        }
        return null;
      }
    };

    const pollPayment = async (paymentIndex: number) => {
      try {
        const response = await fetch(`/api/payment?index=${paymentIndex}`);
        if (!response.ok) throw new Error(`Payment request failed with status ${response.status}`);

        const result = await response.json() as { amountRemaining?: unknown };
        if (typeof result.amountRemaining !== 'number' || !Number.isFinite(result.amountRemaining) || result.amountRemaining < 0) {
          throw new Error('Payment response did not include a valid remaining amount');
        }
        if (active) {
          setAmountRemaining(result.amountRemaining);
          if (result.amountRemaining === 0) {
            setStep(4);
            return;
          }
        }
      } catch (error) {
        if (active) console.error('Payment polling failed:', error);
      }

      if (active) {
        pollTimeout = setTimeout(() => {
          void pollPayment(paymentIndex);
        }, PAYMENT_POLL_INTERVAL_MS);
      }
    };

    const initializePayment = async () => {
      const paymentIndex = await loadAddress();
      if (active && paymentIndex !== null) await pollPayment(paymentIndex);
    };

    void initializePayment();

    return () => {
      active = false;
      if (pollTimeout) clearTimeout(pollTimeout);
    };
  }, [step, tokenIndex, type, email, projectUrl, url]);

  const handleNext = (e: React.FormEvent) => {
    e.preventDefault();
    if (email && (projectUrl || url)) {
      setStep(2);
    }
  };

  const handleSelectType = (selectedType: PromotionType) => {
    setReceivingAddress('');
    setAmountRemaining(null);
    setAddressError(false);
    setCopied(false);
    setType(selectedType);
    setStep(3);
  };

  const copyToClipboard = () => {
    if (!receivingAddress) return;
    navigator.clipboard.writeText(receivingAddress);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const goBack = () => {
    if (step > 1) {
      setStep(step - 1);
      setCopied(false);
    }
  };

  const upgradePrice = PROMOTION_OPTIONS['pin-highlight'].amount - PROMOTION_OPTIONS.pin.amount;
  const promotion = type
    ? isPinUpgrade
      ? {
          ...PROMOTION_OPTIONS['pin-highlight'],
          message: 'Upgrade to Homepage Featured + Highlighted',
          amount: upgradePrice,
        }
      : PROMOTION_OPTIONS[type]
    : null;
  const displayedAmount = amountRemaining ?? promotion?.amount;
  const amountAlreadyPaid = promotion && amountRemaining !== null && amountRemaining < promotion.amount
    ? promotion.amount - amountRemaining
    : null;

  switch (step) {
    case 1:
      return (
        <div className="space-y-6 relative">
          <h2 className="text-xl text-white font-oxanium font-extrabold tracking-[2px] uppercase mb-8 text-center text-shadow-sm">
            [PROMOTE TOKEN]
          </h2>
          <form onSubmit={handleNext} className="space-y-4">
            <input
              type="text"
              required
              value={projectUrl || url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="Project URL [ newtoken.com ]"
              className="w-full bg-black text-slate-400 placeholder-slate-600 border border-slate-700 p-3 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-all font-mono text-sm"
            />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Your email [ operator@... ]"
              className="w-full bg-black text-slate-400 placeholder-slate-600 border border-slate-700 p-3 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-all font-mono text-sm"
            />
            <SubmitButton>
              [ NEXT ]
            </SubmitButton>
          </form>
        </div>
      );
    case 2:
      return (
        <div className="space-y-6 relative">
          {!isPinUpgrade && (
            <button
              onClick={goBack}
              className="absolute -top-[1.25rem] left-0 text-[#00AACC] hover:text-cyan-300 transition-colors"
            >
              <ArrowLeft className="w-8 h-8" strokeWidth={1.5} />
            </button>
          )}
          <h2 className="text-xl text-white font-oxanium font-extrabold tracking-[2px] uppercase mb-8 text-center text-shadow-sm pt-2">
            [ SELECT PROMOTION ]
          </h2>
          <div className="space-y-4">
            {isPinUpgrade ? (
              <button
                onClick={() => handleSelectType('pin-highlight')}
                className={`w-full text-left p-4 border border-white hover:border-cyan-400/50 hover:bg-cyan-900/20 transition-all font-mono flex justify-between items-center group ${PROMOTION_OPTIONS['pin-highlight'].textClassName}`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-6 h-6 flex items-center justify-center rounded-full bg-[#1E293B] transition-colors ${PROMOTION_OPTIONS['pin-highlight'].iconClassName}`}>
                    <Pin className="w-3.5 h-3.5" />
                  </div>
                  <span className="uppercase">Upgrade to Homepage Featured + Highlighted</span>
                </div>
                <span>${upgradePrice.toLocaleString()}</span>
              </button>
            ) : (
              (Object.values(PROMOTION_OPTIONS) as (typeof PROMOTION_OPTIONS)[PromotionType][]).map((option) => (
                <button
                  key={option.type}
                  onClick={() => handleSelectType(option.type)}
                  className={`w-full text-left p-4 border border-white hover:border-cyan-400/50 hover:bg-cyan-900/20 transition-all font-mono flex justify-between items-center group ${option.textClassName}`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-6 h-6 flex items-center justify-center rounded-full bg-[#1E293B] transition-colors ${option.iconClassName}`}>
                      {option.type.includes('pin') ? <Pin className="w-3.5 h-3.5" /> : <Heart className="w-3.5 h-3.5" />}
                    </div>
                    <span className="uppercase">{option.message}</span>
                  </div>
                  <span>${option.amount.toLocaleString()}</span>
                </button>
              ))
            )}
          </div>
        </div>
      );
    case 3:
      return (
        <div className="space-y-6 relative">
          <button
            onClick={goBack}
            className="absolute -top-[1.25rem] left-0 text-[#00AACC] hover:text-cyan-300 transition-colors"
          >
            <ArrowLeft className="w-8 h-8" strokeWidth={1.5} />
          </button>
          <h2 className="text-xl text-cyan-400 animate-pulse font-oxanium font-extrabold tracking-[2px] uppercase mb-8 text-center text-shadow-sm pt-2">
            [ AWAITING TRANSACTION ]
          </h2>
          <div className="space-y-4 font-mono text-sm">
            <div className="flex justify-between border-b border-slate-800 pb-2">
              <span className="text-slate-400">TOKEN:</span>
              <span className="text-white truncate max-w-[200px]" title={projectUrl || url}>{projectUrl || url}</span>
            </div>
            <div className="flex justify-between border-b border-slate-800 pb-2">
              <span className="text-slate-400">PACKAGE:</span>
              <span className="text-white text-right whitespace-nowrap">{promotion?.message}</span>
            </div>
            {amountAlreadyPaid !== null && (
              <div className="flex justify-between border-b border-slate-800 pb-2">
                <span className="text-slate-400">AMOUNT ALREADY PAID:</span>
                <span className="text-white">${amountAlreadyPaid.toLocaleString()}</span>
              </div>
            )}
            <div className="flex justify-between border-b border-slate-800 pb-2">
              <span className="text-slate-400">AMOUNT REMAINING:</span>
              <span className="text-white">${displayedAmount?.toLocaleString()}</span>
            </div>
            <div className="flex justify-between border-b border-slate-800 pb-2">
              <span className="text-slate-400">NETWORK:</span>
              <span className="text-white">ERC-20</span>
            </div>
            
            <div className="mt-6 pt-4">
              <div className="text-slate-400 mb-2 uppercase tracking-wider text-xs">Receiving Wallet Address:</div>
              <div className="bg-black border border-slate-700 p-4 break-all text-cyan-300 text-center selection:bg-cyan-900">
                {addressError ? 'Unable to load address' : receivingAddress || 'Loading address...'}
              </div>
              <button
                type="button"
                disabled={!receivingAddress}
                onClick={copyToClipboard}
                className="w-full py-3 mt-4 text-slate-300 border border-slate-600 hover:bg-slate-800 hover:border-slate-500 hover:text-white transition-all font-bold tracking-widest uppercase flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {copied ? '[ COPIED ]' : '[ COPY ADDRESS ]'}
              </button>
            </div>
            <div className="text-slate-500 text-xs text-center mt-6 leading-relaxed px-4">
              System will automatically verify transaction via block explorer. Token will be promoted within 24 hours.
            </div>
            <div className="flex items-center justify-center space-x-3 text-cyan-400 mt-6 pt-2 text-xs tracking-[2px] font-mono font-bold animate-pulse">
              <div className="w-3.5 h-3.5 border border-cyan-400/20 border-t-cyan-400 rounded-full animate-spin shrink-0"></div>
              <span>TRANSACTION PENDING ON ERC-20</span>
            </div>
          </div>
        </div>
      );
    case 4:
      return (
        <div className="space-y-6 relative text-center">
          <h2 className="text-xl text-cyan-400 font-oxanium font-extrabold tracking-[2px] uppercase mb-8 text-shadow-sm pt-2">
            [ TOKEN PROMOTED ]
          </h2>
          <div role="status" className="border border-cyan-400/20 bg-cyan-900/10 p-6 space-y-3 font-mono">
            <p className="text-white text-sm">Your token will be promoted by tomorrow.</p>
            <p className="text-slate-400 text-xs break-all">{projectUrl || url}</p>
          </div>
        </div>
      );
    default:
      return null;
  }
};

export const PromoteTokenModal: React.FC<PromoteTokenModalProps> = ({ isOpen, onClose, projectUrl, tokenIndex, promotionType }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Promote token"
        className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto bg-deep border border-cyan-400/20 shadow-[inset_0_0_20px_rgba(34,211,238,0.05)] rounded p-8 font-mono custom-scrollbar"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 p-2 text-slate-400 hover:text-white transition-colors rounded hover:bg-white/10"
          aria-label="Close modal"
        >
          <X className="w-5 h-5" />
        </button>
        <PromoteTokenContent projectUrl={projectUrl} tokenIndex={tokenIndex} promotionType={promotionType} />
      </div>
    </div>
  );
};
