export default function SummaryCard({ icon: Icon, label, value, detail, tone = "mint", prefix = "" }) {
  return (
    <article className={`summary-card summary-${tone}`}>
      <div className="summary-topline">
        <span className="summary-label">{label}</span>
        <span className="summary-icon"><Icon size={17} strokeWidth={1.8} /></span>
      </div>
      <div className="summary-value">{prefix}{value}</div>
      <div className="summary-detail">{detail}</div>
    </article>
  );
}