import React from 'react';

interface SparklineChartProps {
  values: number[];
  maxValue?: number;
  strokeColor: string;
  fillColor: string;
  label: string;
}

export const SparklineChart: React.FC<SparklineChartProps> = ({
  values,
  maxValue = 100,
  strokeColor,
  fillColor,
  label,
}) => {
  const width = 320;
  const height = 88;
  const padY = 6;
  const usableHeight = height - padY * 2;
  const safeValues = values.length >= 2 ? values : [0, 0];
  const stepX = width / (safeValues.length - 1);

  const points = safeValues.map((v, idx) => {
    const x = Number((idx * stepX).toFixed(1));
    const ratio = Math.min(1, Math.max(0, v / maxValue));
    const y = Number((height - padY - ratio * usableHeight).toFixed(1));
    return { x, y };
  });

  const linePath = points
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
    .join(' ');
  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-22 w-full overflow-visible"
      role="img"
      aria-label={label}
      preserveAspectRatio="none"
    >
      <line x1="0" y1="22" x2={width} y2="22" stroke="#2B2E36" strokeWidth="1" strokeDasharray="3 3" />
      <line x1="0" y1="44" x2={width} y2="44" stroke="#2B2E36" strokeWidth="1" strokeDasharray="3 3" />
      <line x1="0" y1="66" x2={width} y2="66" stroke="#2B2E36" strokeWidth="1" strokeDasharray="3 3" />
      <path d={areaPath} fill={fillColor} />
      <path
        d={linePath}
        fill="none"
        stroke={strokeColor}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};
