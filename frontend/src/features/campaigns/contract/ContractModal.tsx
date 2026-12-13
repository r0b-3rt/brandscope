import { useI18n } from "@/shared/i18n/LanguageContext";
import { tr } from "@/shared/i18n/tr";
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import type { CampaignDetail } from "@/features/sponsor/sponsor";
import ContractView from "./ContractView";

// Fereastra în care se citește un contract: foaia în mijloc, bara de acțiuni jos (diferită pentru brand și influencer).
export default function ContractModal({ campaign, viewer, onClose, top, actions }: {
    campaign: CampaignDetail;
    viewer: "BRAND" | "CREATOR";
    onClose: () => void;
    top: ReactNode;
    actions?: ReactNode;
}) {
    useI18n();
    const closeRef = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        closeRef.current?.focus();
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);

    return (
        <div className="fixed inset-0 z-50 flex flex-col bg-midnight/85 backdrop-blur-sm" onMouseDown={e => e.target === e.currentTarget && onClose()}>
            <div className="flex items-center justify-between gap-4 px-4 py-3 text-paper sm:px-6">
                <div className="min-w-0 text-sm text-paper/70">{top}</div>
                <button ref={closeRef} type="button" onClick={onClose} aria-label={tr("Închide", "Close")} className="grid size-9 shrink-0 place-items-center rounded-full text-lg transition-colors hover:bg-paper/10">
                    ✕
                </button>
            </div>
            <div data-lenis-prevent className="flex-1 overflow-y-auto px-3 pb-6 sm:px-6" onMouseDown={e => e.target === e.currentTarget && onClose()}>
                <ContractView campaign={campaign} viewer={viewer} />
            </div>
            {actions && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-paper/10 bg-page px-4 py-4 text-paper sm:px-6">{actions}</div>}
        </div>
    );
}
