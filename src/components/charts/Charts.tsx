import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

const C = { forest: '#18372b', leaf: '#668a45', amber: '#d99a35', rust: '#b94a3a', earth: '#c9bea8', ink: '#26342b' }
const axis = { stroke: C.ink, fontSize: 12 }

const Frame = ({ title, children, height = 260, note }: { title: string; children: React.ReactElement; height?: number; note?: string }) => (
  <figure className="chart-card" style={{ margin: 0 }}>
    <h3>{title}</h3>
    <div style={{ width: '100%', height }}><ResponsiveContainer>{children}</ResponsiveContainer></div>
    {note && <figcaption className="small muted">{note}</figcaption>}
  </figure>
)
const Empty = () => <p className="muted" style={{ padding: 20 }}>No data yet.</p>

export function CategoryDemandChart({ data }: { data: { name: string; requests: number }[] }) {
  if (!data.length) return <Empty />
  return <Frame title="Machinery demand by category"><BarChart data={data} margin={{ left: -10 }}><CartesianGrid stroke="#e8e2d3" vertical={false} /><XAxis dataKey="name" {...axis} interval={0} angle={-20} textAnchor="end" height={60} /><YAxis allowDecimals={false} {...axis} /><Tooltip /><Bar dataKey="requests" fill={C.forest} radius={[3, 3, 0, 0]} /></BarChart></Frame>
}
export function DemandSupplyChart({ data }: { data: { name: string; demand: number; supply: number }[] }) {
  if (!data.length) return <Empty />
  return <Frame title="Unfulfilled demand vs available equipment" note="Demand = requests without a confirmed provider. Supply = listings marked available by approved providers."><BarChart data={data} margin={{ left: -10 }}><CartesianGrid stroke="#e8e2d3" vertical={false} /><XAxis dataKey="name" {...axis} interval={0} angle={-20} textAnchor="end" height={60} /><YAxis allowDecimals={false} {...axis} /><Tooltip /><Legend verticalAlign="top" /><Bar dataKey="demand" name="Open demand" fill={C.rust} radius={[3, 3, 0, 0]} /><Bar dataKey="supply" name="Available equipment" fill={C.leaf} radius={[3, 3, 0, 0]} /></BarChart></Frame>
}
export function VillageChart({ data }: { data: { village: string; requests: number }[] }) {
  if (!data.length) return <Empty />
  return <Frame title="Requests by village" height={Math.max(220, data.length * 34 + 40)}><BarChart data={data} layout="vertical" margin={{ left: 20 }}><CartesianGrid stroke="#e8e2d3" horizontal={false} /><XAxis type="number" allowDecimals={false} {...axis} /><YAxis type="category" dataKey="village" width={110} {...axis} /><Tooltip /><Bar dataKey="requests" fill={C.amber} radius={[0, 3, 3, 0]} /></BarChart></Frame>
}
export function MonthlyChart({ data }: { data: { month: string; requests: number; completed: number }[] }) {
  return <Frame title="Monthly request activity"><LineChart data={data} margin={{ left: -10, right: 24, top: 6 }}><CartesianGrid stroke="#e8e2d3" vertical={false} /><XAxis dataKey="month" {...axis} /><YAxis allowDecimals={false} {...axis} /><Tooltip /><Legend verticalAlign="top" /><Line type="monotone" dataKey="requests" name="New requests" stroke={C.forest} strokeWidth={3} dot={{ r: 4 }} /><Line type="monotone" dataKey="completed" name="Completed" stroke={C.leaf} strokeWidth={3} strokeDasharray="6 4" dot={{ r: 4 }} /></LineChart></Frame>
}
const UCOL: Record<string, string> = { normal: C.leaf, high: C.amber, emergency: C.rust }
export function UrgencyChart({ data }: { data: { name: string; id: string; value: number }[] }) {
  const d = data.filter((x) => x.value > 0)
  if (!d.length) return <Empty />
  return <Frame title="Urgency distribution"><PieChart><Pie data={d} dataKey="value" nameKey="name" innerRadius={52} outerRadius={88} label={(e: { name?: string; value?: number }) => `${e.name}: ${e.value}`}>{d.map((x) => <Cell key={x.id} fill={UCOL[x.id]} />)}</Pie><Tooltip /></PieChart></Frame>
}
