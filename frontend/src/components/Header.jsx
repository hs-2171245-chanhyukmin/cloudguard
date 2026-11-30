import { Activity, Cloud, Database, RefreshCw, ShieldCheck } from "lucide-react";

export default function Header({ onLoadDemo, onOpenAccounts, loading, providerCount }) {
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <a className="brand" href="#top" aria-label="CloudGuard 홈">
          <span className="brand-mark"><Cloud size={21} strokeWidth={2.2} /></span>
          <span className="brand-copy">
            <strong>CloudGuard</strong>
            <small>Multi-Cloud Cost &amp; Leak Monitor</small>
          </span>
        </a>
        <div className="header-meta">
          <span className="environment-pill"><Activity size={13} /> LIVE MONITOR</span>
          <span className="header-divider" />
          <span className="provider-mini"><Database size={14} /> {providerCount} providers</span>
        </div>
        <div className="header-actions">
          <button className="button button-quiet" onClick={onLoadDemo} disabled={loading}>
            <RefreshCw size={15} className={loading ? "spin" : ""} />
            데모 데이터 불러오기
          </button>
          <button className="button button-primary" onClick={onOpenAccounts}>
            <ShieldCheck size={16} />
            클라우드 계정 연동
          </button>
        </div>
      </div>
    </header>
  );
}