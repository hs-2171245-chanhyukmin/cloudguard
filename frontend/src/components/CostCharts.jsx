import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const providerColors = {
  aws: "#f2a45b",
  gcp: "#71a9ff",
  azure: "#64d0e8",
};

const providerNames = { aws: "AWS", gcp: "GCP", azure: "Azure" };
const money = (value) => `$${Number(value || 0).toFixed(2)}`;

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <span>{label || payload[0].name}</span>
      <strong>{money(payload[0].value)}</strong>
    </div>
  );
}

export default function CostCharts({ resources }) {
  const providerData = ["aws", "gcp", "azure"].map((provider) => ({
    name: providerNames[provider],
    provider,
    value: resources
      .filter((resource) => resource.provider === provider)
      .reduce((sum, resource) => sum + resource.monthly_cost, 0),
  }));
  const normalCost = resources
    .filter((resource) => !resource.is_leak)
    .reduce((sum, resource) => sum + resource.monthly_cost, 0);
  const leakCost = resources
    .filter((resource) => resource.is_leak)
    .reduce((sum, resource) => sum + resource.monthly_cost, 0);
  const comparisonData = [
    { name: "정상 리소스", cost: normalCost, fill: "#a8efc5" },
    { name: "누수 경고", cost: leakCost, fill: "#ff7770" },
  ];
  const total = providerData.reduce((sum, entry) => sum + entry.value, 0);

  return (
    <section className="charts-grid" aria-label="비용 시각화">
      <article className="panel chart-panel provider-panel">
        <div className="panel-heading">
          <div>
            <span className="section-kicker">COST BREAKDOWN</span>
            <h2>클라우드별 비용 비중</h2>
          </div>
          <span className="panel-period">월간 예상</span>
        </div>
        <div className="provider-chart-layout">
          <div className="donut-wrap">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={providerData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius="69%"
                  outerRadius="91%"
                  paddingAngle={4}
                  stroke="none"
                  startAngle={90}
                  endAngle={-270}
                >
                  {providerData.map((entry) => (
                    <Cell key={entry.provider} fill={providerColors[entry.provider]} />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="donut-center">
              <span>총 예상액</span>
              <strong>{money(total)}</strong>
              <small>USD / 월</small>
            </div>
          </div>
          <div className="provider-legend">
            {providerData.map((entry) => (
              <div className="legend-row" key={entry.provider}>
                <span className="legend-dot" style={{ backgroundColor: providerColors[entry.provider] }} />
                <span>{entry.name}</span>
                <strong>{money(entry.value)}</strong>
              </div>
            ))}
            {resources.length === 0 && <p className="empty-chart">표시할 리소스가 없습니다.</p>}
          </div>
        </div>
      </article>

      <article className="panel chart-panel compare-panel">
        <div className="panel-heading">
          <div>
            <span className="section-kicker">SAVINGS OPPORTUNITY</span>
            <h2>정상 비용 vs 누수 비용</h2>
          </div>
          <span className="panel-period">USD / 월</span>
        </div>
        <div className="bar-chart-wrap">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={comparisonData} layout="vertical" margin={{ top: 8, right: 24, left: 8, bottom: 4 }}>
              <CartesianGrid stroke="#243137" horizontal={false} />
              <XAxis
                type="number"
                tickFormatter={(value) => `$${value}`}
                tick={{ fill: "#75858b", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={88}
                tick={{ fill: "#bcc7c8", fontSize: 12 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<ChartTooltip />} cursor={{ fill: "#ffffff08" }} />
              <Bar dataKey="cost" name="월 예상 비용" radius={[0, 5, 5, 0]} barSize={24}>
                {comparisonData.map((entry) => <Cell key={entry.name} fill={entry.fill} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="compare-footnote">
          <span><i className="legend-dot dot-mint" /> 정상 {money(normalCost)}</span>
          <span><i className="legend-dot dot-red" /> 누수 {money(leakCost)}</span>
        </div>
      </article>
    </section>
  );
}