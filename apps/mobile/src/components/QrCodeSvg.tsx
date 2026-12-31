import { useMemo } from 'react'
import Svg, { Path, Rect } from 'react-native-svg'
import { toQR } from 'toqr'

type QrCodeSvgProps = {
  value: string
  size?: number
  quietZone?: number
  color?: string
  backgroundColor?: string
}

export function QrCodeSvg({
  value,
  size = 200,
  quietZone = 2,
  color = '#0F172A',
  backgroundColor = '#FFFFFF',
}: QrCodeSvgProps) {
  const { viewBoxSize, pathData } = useMemo(() => {
    const matrix = toQR(value || ' ')
    const modules = Math.round(Math.sqrt(matrix.length))
    const total = modules + quietZone * 2
    const segments: string[] = []
    for (let y = 0; y < modules; y++) {
      for (let x = 0; x < modules; x++) {
        if (matrix[y * modules + x]) {
          segments.push(`M${x + quietZone},${y + quietZone}h1v1h-1z`)
        }
      }
    }
    return { viewBoxSize: total, pathData: segments.join('') }
  }, [value, quietZone])

  return (
    <Svg width={size} height={size} viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}>
      <Rect width={viewBoxSize} height={viewBoxSize} fill={backgroundColor} />
      <Path d={pathData} fill={color} />
    </Svg>
  )
}
