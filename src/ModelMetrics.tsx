import { useEffect, useState } from 'react'
import { apiUrl } from './api'

interface Metrics {
  classes: string[]
  accuracy: number
  mean_iou: number
  precision: number[]
  recall: number[]
  f1: number[]
  iou: number[]
}

export default function ModelMetrics() {
  const [metrics, setMetrics] = useState<Metrics | null>(null)
  useEffect(() => {
    fetch(apiUrl('/api/floorplan/metrics')).then(response => response.json()).then(data => {
      if (data.status === 'evaluated') setMetrics(data.metrics)
    }).catch(() => {})
  }, [])
  const percent = (value: number) => `${(value * 100).toFixed(1)}%`
  return <section className="interior-metrics"><div className="interior-metrics-inner">
    <div><p className="eyebrow">CUBICASA5K MODEL EVALUATION</p><h2>Measured segmentation results</h2>
      {!metrics ? <p>Not yet evaluated. Results appear after training and evaluation on 130 reserved test plans.</p> : <>
        <p>Pixel accuracy: {percent(metrics.accuracy)} · Mean IoU: {percent(metrics.mean_iou)}</p>
        <p>Five-class segmentation at 256×256. These scores measure mask overlap, not architectural reconstruction accuracy.</p>
        <table><thead><tr><th>Class</th><th>Precision</th><th>Recall</th><th>F1 / Dice</th><th>IoU</th></tr></thead>
          <tbody>{metrics.classes.map((name, i) => <tr key={name}><th>{name}</th>
            <td>{percent(metrics.precision[i])}</td><td>{percent(metrics.recall[i])}</td>
            <td>{percent(metrics.f1[i])}</td><td>{percent(metrics.iou[i])}</td></tr>)}</tbody>
        </table>
      </>}
    </div>
  </div></section>
}
