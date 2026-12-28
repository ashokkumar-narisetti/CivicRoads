import { BarChart, Bar, ResponsiveContainer, CartesianGrid, XAxis, YAxis, Tooltip, Legend } from 'recharts';
export default function ChartPlot({ rows, keys }: { rows: object[]; keys: string[] }) {
  return (
    <ResponsiveContainer width="100%" height={230}>
      <BarChart data={rows}>
        <CartesianGrid strokeDasharray="4 4" vertical={false} />
        <XAxis dataKey="name" fontSize={11} />
        <YAxis width={60} fontSize={11} allowDecimals={keys.includes('confidence')} />
        <Tooltip />
        {keys.length > 1 && <Legend />}
        {keys.map((key, i) => (
          <Bar
            isAnimationActive={false}
            key={key}
            dataKey={key}
            fill={['#2463eb', '#059669', '#f59e0b'][i]}
            radius={[4, 4, 0, 0]}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}
