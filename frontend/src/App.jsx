import { lazy, Suspense, useEffect, useState } from "react";
import { Activity, AlertTriangle, ArrowDownRight, CircleDollarSign, CloudCog, RefreshCw, Server, ShieldCheck } from "lucide-react";
import { getDemoScan, postLiveScan } from "./api.js";
import AccountModal from "./components/AccountModal.jsx";
import Header from "./components/Header.jsx";
import ResourceTable from "./components/ResourceTable.jsx";
import SummaryCard from "./components/SummaryCard.jsx";

const CostCharts = lazy(() => import("./components/CostCharts.jsx"));

const money = (value) => Number(value || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const activeStatuses = new Set(["running", "RUNNING", "available", "RUNNABLE", "IN_USE"]);

function combineLiveScans(previousScan, newScan, scannedProviders) {
  const resources = [
    ...(previousScan?.resources || []).filter(
      (resource) => !scannedProviders.includes(resource.provider),
    ),
    ...newScan.resources,
  ];
  const leaks = resources.filter((resource) => resource.is_leak);

  return {
    scanned_at: newScan.scanned_at,
    resources,
    total_monthly_cost: Number(
      resources.reduce((sum, resource) => sum + resource.monthly_cost, 0).toFixed(2),
    ),
    total_resources: resources.length,
    leak_count: leaks.length,
    potential_savings: Number(
      leaks.reduce((sum, resource) => sum + resource.monthly_cost, 0).toFixed(2),
    ),
  };
}

function readableError(error) {
  return error.response?.data?.detail || error.message || "요청을 처리하지 못했습니다.";
}

export default function App() {
  const [scan, setScan] = useState(null);
  const [scanMode, setScanMode] = useState("demo");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [notice, setNotice] = useState("");

  async function loadDemo() {
    setLoading(true);
    setError("");
    try {
      setScan(await getDemoScan());
      setScanMode("demo");
      setNotice("데모 리소스 데이터로 갱신했습니다.");
    } catch (requestError) {
      setError(readableError(requestError));
    } finally {
      setLoading(false);
    }
  }

  async function connectAccount(payload) {
    setLoading(true);
    setError("");
    try {
      const newScan = await postLiveScan(payload);
      const scannedProviders = [];
      if (payload.aws_region && (payload.aws_use_instance_role || payload.aws_access_key_id)) {
        scannedProviders.push("aws");
      }
      if (payload.gcp_service_account_json) scannedProviders.push("gcp");
      if (payload.azure_subscription_id) scannedProviders.push("azure");

      setScan((previousScan) => combineLiveScans(
        scanMode === "live" ? previousScan : null,
        newScan,
        scannedProviders,
      ));
      setScanMode("live");
      setModalOpen(false);
      setNotice("클라우드 리소스 조회를 완료했습니다.");
    } catch (requestError) {
      const message = readableError(requestError);
      setError(message);
      throw new Error(message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDemo();
  }, []);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(""), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const resources = scan?.resources || [];
  const total = scan?.total_monthly_cost || 0;
  const activeCount = resources.filter((resource) => activeStatuses.has(resource.status)).length;
  const providerCount = new Set(resources.map((resource) => resource.provider)).size;

  return (
    <div className="app-shell" id="top">
      <Header onLoadDemo={loadDemo} onOpenAccounts={() => setModalOpen(true)} loading={loading} providerCount={providerCount} />
      <main className="dashboard-main">
        <div className="page-intro">
          <div>
            <div className="breadcrumb"><span>WORKSPACE</span><span className="breadcrumb-slash">/</span><strong>Overview</strong></div>
            <h1>클라우드 비용 현황</h1>
            <p>멀티 클라우드 리소스와 과금 누수를 한눈에 관리하세요.</p>
          </div>
          <div className="scan-meta">
            <span className="scan-pulse"><i /> {scan ? "모니터링 활성" : "연결 대기"}</span>
            <span className="last-scan">{scan?.scanned_at ? `마지막 조회 ${new Date(scan.scanned_at).toLocaleString("ko-KR", { hour: "2-digit", minute: "2-digit" })}` : "API 연결 확인 중"}</span>
          </div>
        </div>

        {error && (
          <div className="error-banner" role="alert"><AlertTriangle size={17} /><span>{error}</span><button onClick={() => setError("")} aria-label="오류 메시지 닫기">×</button></div>
        )}

        <section className="summary-grid" aria-label="월간 비용 요약">
          <SummaryCard icon={CircleDollarSign} label="이번 달 예상 총 청구액" value={`$${money(total)}`} detail="모든 연결 클라우드 기준" tone="mint" />
          <SummaryCard icon={Server} label="활성 리소스" value={activeCount.toLocaleString("ko-KR")} detail={`${resources.length}개 전체 리소스 중`} tone="blue" />
          <SummaryCard icon={AlertTriangle} label="과금 누수 경고" value={String(scan?.leak_count || 0).padStart(2, "0")} detail="정리 후보 리소스" tone="red" />
          <SummaryCard icon={ArrowDownRight} label="월 절감 가능액" value={`$${money(scan?.potential_savings)}`} detail="경고 리소스 예상 비용 합계" tone="amber" />
        </section>

        <div className="section-title-row">
          <div className="section-title"><span className="section-title-mark"><Activity size={15} /></span><h2>비용 분석</h2></div>
          <span className="period-select">이번 달 <span>·</span> 730시간 환산</span>
        </div>
        {loading && !scan ? (
          <div className="loading-panels"><div className="panel loading-panel" /><div className="panel loading-panel" /></div>
        ) : (
          <Suspense fallback={<div className="panel chart-loading-placeholder" />}>
            <CostCharts resources={resources} />
          </Suspense>
        )}

        <div className="section-title-row inventory-title-row">
          <div className="section-title"><span className="section-title-mark title-mark-warm"><CloudCog size={16} /></span><h2>리소스 인벤토리</h2></div>
          <span className="inventory-count"><ShieldCheck size={14} /> 읽기 전용 모니터링</span>
        </div>
        <ResourceTable resources={resources} />
        <footer className="dashboard-footer"><span>CloudGuard <b>·</b> Multi-Cloud Cost &amp; Leak Monitor</span><span>가격은 지역 및 구성에 따라 달라질 수 있습니다.</span></footer>
      </main>
      {modalOpen && <AccountModal onClose={() => setModalOpen(false)} onConnect={connectAccount} />}
      {notice && <div className="toast-message"><span className="toast-check">✓</span>{notice}</div>}
      {loading && scan && <div className="loading-indicator"><RefreshCw size={13} className="spin" /> 조회 중</div>}
    </div>
  );
}