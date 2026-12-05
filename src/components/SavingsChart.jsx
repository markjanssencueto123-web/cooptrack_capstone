import { Line } from 'react-chartjs-2';
import {
  Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement,
  Filler, Tooltip, Legend,
} from 'chart.js';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

export default function SavingsChart({ history = [] }) {
  const labels = history.map((point) => point.month);
  const data = {
    labels,
    datasets: [
      {
        label: 'Savings',
        data: history.map((point) => point.savings),
        borderColor: '#16a34a',
        backgroundColor: 'rgba(22, 163, 74, 0.12)',
        fill: true,
        tension: 0.35,
      },
      {
        label: 'Share capital',
        data: history.map((point) => point.capital),
        borderColor: '#166534',
        backgroundColor: 'rgba(22, 101, 52, 0.05)',
        fill: false,
        tension: 0.35,
      },
    ],
  };
  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 7, font: { family: 'Inter', size: 11 } } },
      tooltip: { callbacks: { label: (context) => `${context.dataset.label}: ₱${Number(context.parsed.y).toLocaleString('en-PH', { minimumFractionDigits: 2 })}` } },
    },
    scales: {
      y: { beginAtZero: true, ticks: { callback: (value) => `₱${Number(value).toLocaleString('en-PH')}` }, grid: { color: '#f1f5f9' } },
      x: { grid: { display: false } },
    },
  };
  return <div className="relative h-64 w-full"><Line data={data} options={options} /></div>;
}
