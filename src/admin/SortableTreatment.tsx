import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { Treatment } from '../types'
export default function SortableTreatment({ item, index, total, move, exclude, upload }: { item: Treatment; index: number; total: number; move: (delta: -1 | 1) => void; exclude: () => void; upload: (file: File) => void }) {
  const sortable = useSortable({ id: item.id })
  const style = { transform: CSS.Transform.toString(sortable.transform), transition: sortable.transition }
  return <article ref={sortable.setNodeRef} style={style} className="admin-treatment" data-testid="ranked-treatment">
    <button className="drag-handle" aria-label={`${item.name.ko} 드래그`} {...sortable.attributes} {...sortable.listeners}>⠿</button>
    <span className="rank">{String(index + 1).padStart(2, '0')}</span>
    <img src={item.image} alt=""/><div><strong>{item.name.ko}</strong><small>{item.category}</small><label className="image-upload">이미지 변경<input aria-label={`${item.name.ko} 이미지 변경`} type="file" accept="image/jpeg,image/png,image/webp" onChange={event => { const file = event.target.files?.[0]; if (file) upload(file) }}/></label></div>
    <div className="rank-actions"><button aria-label="위로 이동" disabled={index === 0} onClick={() => move(-1)}>↑</button><button aria-label="아래로 이동" disabled={index === total - 1} onClick={() => move(1)}>↓</button><button aria-label="추천에서 제외" onClick={exclude}>×</button></div>
  </article>
}

