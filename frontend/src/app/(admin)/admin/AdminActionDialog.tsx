'use client';

import { useState } from 'react';

type AdminAction = {
  label: string;
  description: string;
  icon: string;
  tone?: 'default' | 'danger' | 'success';
  disabled?: boolean;
  confirmLabel?: string;
  onClick: () => void;
};

type AdminActionDialogProps = {
  title: string;
  description: string;
  actions: AdminAction[];
  error?: string;
  notice?: string;
  processingLabel?: string;
  onClose: () => void;
};

export default function AdminActionDialog({
  title,
  description,
  actions,
  error,
  notice,
  processingLabel,
  onClose,
}: AdminActionDialogProps) {
  const [pendingConfirmation, setPendingConfirmation] = useState<string | null>(null);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-md" role="dialog" aria-modal="true">
      <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#222225] p-lg shadow-[0_12px_32px_rgba(0,0,0,0.32)]">
        <div className="flex items-start justify-between gap-md">
          <div>
            <h3 className="font-headline-sm text-headline-sm text-white">{title}</h3>
            <p className="mt-xs font-body-sm text-body-sm text-[#8e8e93]">{description}</p>
          </div>
          <button
            type="button"
            className="rounded-lg p-xs text-[#8e8e93] transition-colors hover:bg-white/5 hover:text-white"
            onClick={onClose}
            aria-label="Close action dialog"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {error ? (
          <div className="mt-md rounded-xl border border-error/30 bg-error/10 p-md text-[#ffb4ab] font-body-sm text-body-sm" role="alert">
            {error}
          </div>
        ) : null}

        {notice ? (
          <div className="mt-md rounded-xl border border-[#00ac9f]/30 bg-[#00ac9f]/10 p-md text-[#70f8e8] font-body-sm text-body-sm" role="status">
            {notice}
          </div>
        ) : null}

        <div className="mt-lg flex flex-col gap-sm">
          {actions.map((action) => {
            const toneClasses =
              action.tone === 'danger'
                ? 'border-error/30 bg-error/10 text-[#ffb4ab] hover:bg-error/20'
                : action.tone === 'success'
                  ? 'border-[#00ac9f]/30 bg-[#00ac9f]/10 text-[#70f8e8] hover:bg-[#00ac9f]/20'
                  : 'border-white/10 bg-white/5 text-white hover:bg-white/10';

            return (
              <button
                key={action.label}
                type="button"
                className={`flex w-full items-start gap-md rounded-xl border p-md text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${toneClasses}`}
                disabled={action.disabled}
                onClick={() => {
                  if (!action.confirmLabel) {
                    action.onClick();
                    return;
                  }
                  if (pendingConfirmation === action.label) {
                    action.onClick();
                    return;
                  }
                  setPendingConfirmation(action.label);
                }}
              >
                <span className="material-symbols-outlined text-[22px]">{action.icon}</span>
                <span>
                  <span className="block font-body-md text-body-md font-semibold">{action.label}</span>
                  <span className="mt-1 block font-body-sm text-body-sm opacity-80">{action.description}</span>
                  {action.confirmLabel ? (
                    <span className="mt-2 inline-flex rounded-md bg-black/20 px-sm py-xs font-label-caps text-label-caps uppercase tracking-wide opacity-90">
                      {pendingConfirmation === action.label ? action.confirmLabel : 'Click to review'}
                    </span>
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>

        {processingLabel ? (
          <div className="mt-md flex items-center gap-sm text-[#8e8e93] font-body-sm text-body-sm">
            <span className="material-symbols-outlined text-[18px] animate-spin">progress_activity</span>
            {processingLabel}
          </div>
        ) : null}
      </div>
    </div>
  );
}
