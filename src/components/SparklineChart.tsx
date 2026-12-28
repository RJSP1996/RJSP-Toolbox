import React, { useId } from 'react';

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
  const gradId = useId();
  const width = 260;
  const height = 72;
  const safeValues = values.length > 1 ? values : [0, 0];
  const safeMax = Math.max(1, maxValue);

  const points = safeValues.map((v, idx) => {
    const x = (idx / (safeValues.length - 1)) * width;
    const clamped = Math.max(0, Math.min(safeMax, v));
    const y = height - (clamped / safeMax) * (height - 8) - 4;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const polyline = points.join(' ');
  const area = `0,${height} ${polyline} ${width},${height}`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-18 w-full overflow-visible"
      role="img"
      aria-label={label}
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={fillColor} stopOpacity="1" />
          <stop offset="100%" stopColor={fillColor} stopOpacity="0" />
        </linearGradient>
      </defs>
      <line x1="0" y1={height * 0.25} x2={width} y2={height * 0.25} stroke="#282B33" strokeWidth="1" />
      <line x1="0" y1={height * 0.5} x2={width} y2={height * 0.5} stroke="#282B33" strokeWidth="1" />
      <line x1="0" y1={height * 0.75} x2={width} y2={height * 0.75} stroke="#282B33" strokeWidth="1" />
      <polygon points={area} fill={`url(#${gradId})`} />
      <polyline
        fill="none"
        stroke={strokeColor}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={polyline}
      />
    </svg>
  );
};
