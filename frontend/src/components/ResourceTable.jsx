import { useState } from "react";
import { Check, ChevronDown, Clipboard, Search, Server, TriangleAlert } from "lucide-react";

const providerLabel = { aws: "AWS", gcp: "GCP", azure: "AZURE" };
const statusLabel = {
  running: "실행 중",
  RUNNING: "실행 중",
  available: "사용 가능",
  RUNNABLE: "실행 가능",
  unassociated: "미연결",
  RESERVED: "예약됨",
};
const money = (value) => `$${Number(value || 0).toFixed(2)}`;

function shortId(value) {
  if (!value) return "-";
  return value.length > 39 ? `${value.slice(0, 19)}...${value.slice(-12)}` : value;
}

export default function ResourceTable({ resources }) {
  const [provider, setProvider] = useState("all");
  const [leaksOnly, setLeaksOnly] = useState(false);
  const [copiedId, setCopiedId] = useState("");
  const [copyFailedId, setCopyFailedId] = useState("");
  const filtered = resources.filter((resource) => {
    return (provider === "all" || resource.provider === provider) && (!leaksOnly || resource.is_leak);
  });

  function copyText(text) {
    if (window.isSecureContext && navigator.clipboard?.writeText) {
      return navigator.clipboard.writeText(text);
    }

    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand("copy");
    textarea.remove();
    if (!copied) throw new Error("Clipboard copy failed");
  }

  async function copyCommand(resource) {
    if (!resource.cli_cleanup_cmd) return;
    try {
      await copyText(resource.cli_cleanup_cmd);
      setCopiedId(resource.resource_id);
      setCopyFailedId("");
      window.setTimeout(() => setCopiedId(""), 1800);
    } catch {
      setCopyFailedId(resource.resource_id);
      window.setTimeout(() => setCopyFailedId(""), 1800);
    }
  }

  return (
    <section className="panel resource-panel" id="resources">
      <div className="resource-heading">
        <div>
          <span className="section-kicker">RESOURCE INVENTORY</span>
          <h2>리소스 상세</h2>
        </div>
        <div className="table-controls">
          <button className={leaksOnly ? "filter-toggle active" : "filter-toggle"} onClick={() => setLeaksOnly((value) => !value)} aria-pressed={leaksOnly}>
            <TriangleAlert size={15} /> 누수 경고만 보기
          </button>
          <label className="select-wrap">
            <span className="sr-only">클라우드 제공사 필터</span>
            <select value={provider} onChange={(event) => setProvider(event.target.value)}>
              <option value="all">전체 클라우드</option>
              <option value="aws">AWS</option>
              <option value="gcp">GCP</option>
              <option value="azure">Azure</option>
            </select>
            <ChevronDown size={14} />
          </label>
        </div>
      </div>

      <div className="table-summary">
        <span><Search size={14} /> {filtered.length}개 리소스</span>
        <span>예상 비용은 월 730시간 기준</span>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>제공사 / 서비스</th>
              <th>리소스</th>
              <th>스펙 / 리전</th>
              <th>상태</th>
              <th className="numeric">월 예상 비용</th>
              <th>누수 경고</th>
              <th className="action-column">정리 명령</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((resource) => (
              <tr key={`${resource.provider}-${resource.resource_id}`} className={resource.is_leak ? "leak-row" : ""}>
                <td>
                  <div className="provider-cell">
                    <span className={`provider-badge badge-${resource.provider}`}>{providerLabel[resource.provider] || resource.provider}</span>
                    <span className="service-name">{resource.service}</span>
                  </div>
                </td>
                <td>
                  <div className="resource-name"><Server size={14} /> {resource.name}</div>
                  <span className="resource-id" title={resource.resource_id}>{shortId(resource.resource_id)}</span>
                </td>
                <td>
                  <div className="spec-name">{resource.instance_type || "—"}</div>
                  <span className="region-name">{resource.region}</span>
                </td>
                <td><span className={`status-pill ${resource.is_leak ? "status-warning" : "status-good"}`}><i />{statusLabel[resource.status] || resource.status}</span></td>
                <td className="numeric cost-cell">{money(resource.monthly_cost)}</td>
                <td>
                  {resource.is_leak ? (
                    <span className="leak-reason" title={resource.leak_reason || "누수 경고"}><TriangleAlert size={13} />{resource.leak_reason || "확인 필요"}</span>
                  ) : <span className="no-leak">정상</span>}
                </td>
                <td className="action-column">
                  <button className="copy-command" onClick={() => copyCommand(resource)} disabled={!resource.cli_cleanup_cmd} title={resource.cli_cleanup_cmd || "명령어 없음"}>
                    {copiedId === resource.resource_id ? <Check size={14} /> : <Clipboard size={14} />}
                    {copiedId === resource.resource_id ? "복사됨" : copyFailedId === resource.resource_id ? "복사 실패" : "CLI 복사"}
                  </button>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td className="empty-table" colSpan="7">조건에 맞는 리소스가 없습니다.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="table-footer"><span><i className="legend-dot dot-red" /> 경고는 정리 후보이며, 명령은 직접 검토 후 실행하세요.</span></div>
    </section>
  );
}